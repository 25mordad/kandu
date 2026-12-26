// Opens Classic new in a real headless browser in each language asked for, and says what the active theme put on the
// page: the overview's drawing, its legend, the Wake button's icon, a colour and the page's icon; then, tab by tab,
// every word the page shows, in its text and in its hints and labels, and how much of the overview moves.
// Usage: node drive_theme.js <browser> <dashboard url> <empty profile folder> <languages as JSON>
// A language may name its colour scheme, "fa/dark"; without one the page is light. It may then name a screen width in
// CSS pixels, "fa/light/390", read as a phone below 600; without one the browser's own window is used. A fourth part
// names the overview's field to open, "en/light//all"; without one the page opens its own.
// It talks to the browser over the DevTools protocol, with no library.
const [browserPath, base, profile, languagesJson] = process.argv.slice(2);
const languages = JSON.parse(languagesJson);
const browser = require("./browser_start")(browserPath, profile);
const {stop, fail} = require("./browser_stop")(browser);
setTimeout(() => fail("the browser took too long"), 120000);
const endpoint = new Promise((resolve, reject) => {
  let said = "";
  browser.stderr.on("data", chunk => { said += chunk; const found = said.match(/DevTools listening on (ws:\/\/\S+)/); if (found) resolve(found[1]); });
  browser.on("exit", () => reject(new Error(`the browser stopped: ${said}`)));
});
let socket, next = 0, session = null;
const waiting = new Map(), errors = [], boardRead = new Set();
let boardDrawn = false;
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++next; waiting.set(id, {resolve, reject});
  socket.send(JSON.stringify({id, method, params, ...(session ? {sessionId: session} : {})}));
});
const DRAWN_WITHIN = 20000;  // how long the overview may take to draw with the board
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function evaluate(expression) {
  const answer = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
  if (answer.exceptionDetails) throw new Error(`${expression}: ${answer.exceptionDetails.exception?.description || answer.exceptionDetails.text}`);
  return answer.result.value;
}
const READ = `(() => { const html = document.documentElement, scene = document.getElementById("scene");
  return {lang: html.lang, dir: html.dir, scene: scene ? scene.innerHTML : "", legend: document.getElementById("legend").innerHTML,
          wake: document.getElementById("wake").innerHTML, bg: getComputedStyle(html).getPropertyValue("--bg").trim(),
          icon: document.querySelector('link[rel="icon"]').getAttribute("href"), tab: document.querySelector('[data-tab="meadow"]').textContent,
          ink: getComputedStyle(html).getPropertyValue("--ink").trim(),
          cell: getComputedStyle(document.querySelector(".cell") || html).clipPath,
          brand: getComputedStyle(document.querySelector(".brand") || html, "::before").clipPath,
          tasks: scene ? scene.querySelectorAll("[data-review]").length : 0,
          legendEntries: document.querySelectorAll("#legend span").length,
          sideways: html.scrollWidth - html.clientWidth,
          sceneWidth: scene && scene.firstElementChild ? Math.round(scene.firstElementChild.getBoundingClientRect().width) : 0,
          sceneOut: scene && scene.firstElementChild ? Math.round(Math.max(0, scene.firstElementChild.getBoundingClientRect().right - html.clientWidth,
                                                                          -scene.firstElementChild.getBoundingClientRect().left)) : 0,
          moving: (scene ? scene.querySelectorAll("animate, animateMotion, animateTransform").length : 0)
                  + document.getAnimations().filter(a => a.playState === "running").length}; })()`;
// Every word a user can see on the open tab: its text, and the hints, labels and SVG titles shown on hover.
// The theme picker names every other theme the install has, by its own name: those are choices, not this theme's words.
// The upgrade notice's entries are the changelog as written, which may name any theme: release notes, not this theme's
// words. They are left out here and read on their own, as "notice"; the notice's title and button are still read.
const WORDS = `(() => { const picker = document.querySelector('select[data-install="dashboard.theme"]');
  const all = picker ? [...picker.options] : [];
  all.filter(o => !o.selected).forEach(o => o.remove());
  const entries = document.getElementById("upgradeentries"), notes = entries ? [...entries.childNodes] : [];
  if (entries) entries.replaceChildren();
  const read = [document.body.innerText,
  ...[...document.querySelectorAll("[title], [aria-label], [placeholder], [alt]")].filter(el => el.getClientRects().length)
     .flatMap(el => ["title", "aria-label", "placeholder", "alt"].map(name => el.getAttribute(name) || "")),
  ...[...document.querySelectorAll("svg title")].filter(el => el.parentElement.getClientRects().length).map(el => el.textContent),
  document.title].join("\\n");
  if (picker) picker.replaceChildren(...all);
  if (entries) entries.replaceChildren(...notes);
  return read; })()`;
const NOTICE = `(() => { const box = document.getElementById("upgrade"); return box && !box.hidden ? document.getElementById("upgradeentries").innerText : ""; })()`;
// A theme with its own sheets: the top bar with a session open, then the first task's sheet and its project's settings,
// each with what it says, how far it runs past its own side, and whether a fold stays open when the sheet draws again.
const SHEETS = `(async () => { const $ = id => document.getElementById(id), past = el => el.scrollWidth - el.clientWidth;
  const session = {key: "zanbourdar", kind: "zanbourdar", status: "open", url: "https://example.com/"};
  flights.open.push(session); renderFlights();
  const bar = document.querySelector(".top .bar"), top = {height: bar.offsetHeight, past: past(bar), sessions: bar.querySelectorAll(".session.open").length};
  const button = bar.querySelector(".session-button"), shut = bar.querySelector(".session-close");
  if (button.getClientRects().length) {  // a phone: one button, whose box opens the one and closes the other
    button.click();
    const presses = name => [...$("pop").querySelectorAll("[data-" + name + "]")].filter(el => el.getClientRects().length).map(el => el.dataset[name]);
    top.ways = {opens: presses("fly"), closes: presses("land")};
    $("pop").querySelector('[data-fly="didban"]').click();  // asks for the control token over the box, which stays
    top.asks = [$("tokenbox").open, $("keeptoken").checked, $("pop").checkVisibility()];
    $("tokenbox").close("no"); await new Promise(done => setTimeout(done, 50));
    button.click();
  } else top.ways = {opens: [...bar.querySelectorAll("[data-fly]")].map(el => el.dataset.fly), closes: shut.getClientRects().length ? [shut.dataset.land] : []};
  flights.open.splice(flights.open.indexOf(session), 1); renderFlights();
  const first = fields(lastState, lastQueue).flatMap(p => p.tasks)[0];
  await showTask(first.task);
  const task = {title: $("sheetbody").querySelector("h2").textContent, now: $("sheetbody").querySelector(".now strong").textContent,
                past: past($("sheetbody")), flight: !!$("sheet").querySelector("#taskflight"), close: !!$("sheet").querySelector("[data-close-sheet]")};
  $("sheet").close();
  openSettings(lastState.project_settings[0].name);
  const fold = $("setbody").querySelector(".fold"), run = () => $("setbody").querySelector('[data-draft="paused"]').getAttribute("aria-checked");
  fold.open = true; await new Promise(done => setTimeout(done, 50));
  const before = run(); $("setbody").querySelector('[data-draft="paused"]').click();
  const settings = {past: past($("setbody")), drafts: [...new Set([...$("setbody").querySelectorAll("[data-draft]")].map(el => el.dataset.draft))],
                    kept: $("setbody").querySelector(".fold").open, flipped: before !== run(), save: !!$("setfoot").querySelector("[data-set-save]")};
  $("setsheet").close();
  const portraits = ["didban", "zanbourdar"].map(kind => !!bar.querySelector("i.kind." + kind + " img")?.naturalWidth);
  return {top, task, settings, portraits}; })()`;
// The same theme's own layout: how much of the page's width and window the overview fills, then, while the page is being
// edited, a part dragged to the other column, a page dragged to the rail's end and the columns' line pulled inward, each
// with the pointer events a mouse sends; and the layout the browser kept.
const LAYOUT = `(async () => { const $ = id => document.getElementById(id), wait = ms => new Promise(done => setTimeout(done, ms)), find = name => document.querySelector(name);
  const main = find("main"), side = parseFloat(getComputedStyle(main).paddingLeft) + parseFloat(getComputedStyle(main).paddingRight), scene = $("scene").getBoundingClientRect();
  const wideAs = name => Math.round(find('[data-block="' + name + '"]').getBoundingClientRect().width);
  const start = {order: [...document.querySelectorAll(".zone [data-block]")].map(el => el.dataset.block), narrower: wideAs("field") - wideAs("comb"), legends: find('[data-block="legend"] details').open};
  const fills = {width: Math.round(scene.width - (main.clientWidth - side)), mainEnds: Math.round(innerWidth - main.getBoundingClientRect().width - (find(".rail").getClientRects().length ? find(".rail").offsetWidth : 0) - (innerWidth - document.documentElement.clientWidth)),
                 below: Math.round(innerHeight - scene.bottom - scrollY)};
  // Seven projects in a laptop's short window (1024 px wide or more): how far the meadow's end stays inside it.
  const queue = {projects: Object.fromEntries([4, 2, 2, 1, 1, 1, 1].map((count, p) => ["project-" + p, {"In progress": Array.from({length: count}, (_, i) => ({task: "a/project-" + p + "#" + (i + 1), title: "A task", url: "#"}))}]))};
  const news = $("upgrade"), high = innerHeight; if (news) news.style.display = "none";  // no notice above it
  Object.defineProperty(window, "innerHeight", {value: 623, configurable: true, writable: true});
  renderScene({...lastState, workers: [], waiting_for_machine: []}, queue);
  const seven = {names: [0, 1, 2, 3, 4, 5, 6].filter(p => $("scene").textContent.includes("project-" + p)).length, spare: Math.round(623 - $("scene").getBoundingClientRect().bottom - scrollY)};
  if (news) news.style.display = ""; window.innerHeight = high; sceneKey = null; renderScene(lastState, lastQueue);
  // Finished tasks: just now, 30 hours ago and 3 days ago; what each cell says and which are dimmed.
  const ago = hours => new Date(Date.now() - hours * 36e5).toISOString(), was = [lastState, lastQueue];
  renderComb([0, 30, 73].map((hours, i) => ({task: "a/shop#" + (i + 7), project: "shop", title: "A task", closed_at: ago(hours)})), 5);
  const comb = [...document.querySelectorAll("#comb .cell")].map(cell => [cell.querySelector("b").textContent, cell.querySelector(".ago").textContent, cell.classList.contains("old")]);
  // A stuck task with a question and a request with an open question: the bell counts both and tells the question itself.
  lastQueue = {projects: {shop: {"Technical debt": [], Blocked: [{task: "a/shop#9", title: "Sell gifts", url: "#"}]}}};
  lastState = {...was[0], show_requests: true, workers: [], flowers: {"a/shop#9": {status: {state: "stuck", why: "blocked"}}}, queen: {brief: "", ts: ago(1), tokens: 0, today: 0, limit: 1, drops: [], ...was[0].queen, questions: [{task: "a/shop#9", question: "Which colour?"}]},
               waiting: [{kind: "request", project: "shop", note: "shop: Wrap the gifts"}]};
  renderStats(lastState); find('[data-open="bell"]').click(); await wait(60);
  const bell = {count: find(".bell b").textContent, question: $("pop").textContent.includes("Which colour?"), request: $("pop").contains($("requestsbox")),
    project: find(".wait header strong").textContent, number: [find(".wait-number").tagName, find(".wait-number").textContent.replace(/[\\u2066\\u2069]/g, "")]};
  // An open request is a card like a waiting task's: its project, how many questions are open, and the way to answer.
  renderRequests([{project: "shop", requests: [{id: "a", text: "shop: later", map: null}, {id: "b", text: "shop: wrap the gifts", map: {decided: ["Gifts › Paper"], asked: ["Gifts › Which colour?"], later: [], out: []}}]}]);
  const first = find("#requests .wait"), request = {cards: document.querySelectorAll("#requests .wait").length, project: first.querySelector("strong").textContent, text: first.querySelector("p").textContent, ask: first.querySelector(".asks li").lastChild.textContent, way: [first.querySelector(".btn").dataset.fly, first.querySelector(".btn").dataset.focus], silent: [...document.querySelectorAll(".pop-bell .row-actions .btn, #requests .btn")].filter(b => !b.title && !b.dataset.tip).length};
  // The queen sends her pulse only while she is awake.
  const pulse = ["awake", "asleep"].map(supervisor => { renderStats({...lastState, supervisor, stop_requested: false}); const now = [...document.querySelectorAll(".queen-home")].find(el => el.getClientRects().length); return getComputedStyle(now, "::before").animationName; });
  renderStats(lastState);
  // The queen's pop-up: what each button does, her report cut to its first part, and her budget one press away.
  find('.rail [data-open="queen"]').click(); lastState.queen.brief = "Nothing new.\\n\\nWaiting: a lot"; lastState.queen.limit = 2e6; renderStats(lastState);
  const sent = [], save = changeInstall; changeInstall = async (_, key, values) => { sent.push(key, ...values); };
  $("pop").querySelectorAll("[data-budget]")[1].click(); changeInstall = save;
  const queen = {hints: [...$("pop").querySelectorAll("[data-press]")].every(b => (b.title || b.dataset.tip) && b.closest(".queen-row").querySelector("small").textContent), presses: $("pop").querySelectorAll("[data-press]").length, whole: $("pop").scrollHeight <= $("pop").clientHeight + 1, first: find("#pop .decided > p").textContent, folded: !find("#pop .decided details").open, sent};
  document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape"}));
  // The note under the pointer: a task's title in its own direction inside a page of the other, its signs in words, and
  // a plain hint with both scripts, each part in its own direction.
  lastState.flowers["a/shop#9"] = {door: "one-way", slice: true, size: "Small", status: {state: "stuck", why: "blocked"}}; sceneKey = null; renderScene(lastState, lastQueue);
  const over = el => { el.dispatchEvent(new MouseEvent("mouseover", {bubbles: true})); return find(".tip"); }, runs = el => getComputedStyle(el).direction;
  const task = over(find('#scene [data-review="a/shop#9"]')), note = {hidden: task.hidden, title: [task.querySelector(":scope > b").textContent, runs(task.querySelector(":scope > b"))], why: runs(task.querySelector("p")), signs: task.querySelectorAll(":scope > span").length};
  const hint = Object.assign(document.createElement("i"), {title: "Bread two \u00b7 \u0646\u0627\u0646"}); document.body.append(hint);
  note.hint = [...over(hint).querySelectorAll("bdi")].map(runs); hint.remove(); find(".tip").hidden = true;
  [lastState, lastQueue] = was; sceneKey = null; renderScene(lastState, lastQueue); renderStats(lastState);
  const at = el => { const box = el.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
  const drag = async (el, to) => { const [x, y] = at(el), send = (type, [clientX, clientY]) => (type === "pointerdown" ? el : document).dispatchEvent(new PointerEvent(type, {bubbles: true, cancelable: true, pointerId: 7, pointerType: "mouse", clientX, clientY}));
    send("pointerdown", [x, y]); send("pointermove", [x + 9, y + 9]); send("pointermove", to()); send("pointermove", to()); await wait(60); send("pointerup", to()); await wait(120); };
  const kept = () => JSON.parse(localStorage.getItem("kandu-garden-layout")), hasRail = !!find(".rail").getClientRects().length;
  find(".edit-button").click(); await wait(100);
  find('[data-block="flights"]').scrollIntoView({block: "center"});
  await drag(find('[data-grip="flights"]'), () => at(find(".side-zone")));
  const part = kept().side.includes("flights") && !kept().main.includes("flights");
  if (hasRail) await drag(find('.rail [data-tab="meadow"]'), () => { const box = [...document.querySelectorAll(".rail .tabs .tab")].at(-1).getBoundingClientRect(); return [box.left + 9, box.bottom + 5]; });
  const page = hasRail ? kept().nav.at(-1) === "meadow" && tab === "meadow" : true;
  find('.edit-bar [data-edit]').click(); await wait(100);
  const hasLine = !!find(".column-line").getClientRects().length;
  if (hasLine) { const box = find(".columns").getBoundingClientRect(), rtl = document.documentElement.dir === "rtl"; await drag(find(".column-line"), () => [rtl ? box.left + 410 : box.right - 410, 300]); }
  const line = hasLine ? kept().width : 400, left = document.querySelectorAll(".in-hand, .drag-ghost, .handles, .editing, .dragging, .lining").length;
  localStorage.removeItem("kandu-garden-layout");
  const h1 = find("header.top h1"), title = h1.clientWidth > 20 && h1.scrollWidth <= h1.clientWidth + 1 && h1.textContent === find('.rail [data-tab="meadow"] span').textContent;
  return {start, fills, seven, title, comb, bell, request, pulse, queen, note, part, page, line, left}; })()`;
// The same theme's lists, used as a hand uses them: the task search and a filter, another day on Usage, a day the chart
// cannot read, and a request that is only its project's name. The days and their answers are made here.
const USE = `(async () => { const $ = id => document.getElementById(id), wait = ms => new Promise(done => setTimeout(done, ms)), fetched = window.fetch;
  const press = name => { document.querySelector('button.tab[data-tab="' + name + '"]').click(); return wait(150); };
  const list = () => ({rows: [...document.querySelectorAll("#projects .task-group .task-row")].map(row => row.dataset.review.split("#")[1]), old: document.querySelectorAll("#projects details.project").length});
  const type = async words => { $("search").value = words; $("search").dispatchEvent(new Event("input", {bubbles: true})); await wait(50); return list(); };
  await press("work");
  const board = fields(lastState, lastQueue).flatMap(p => p.tasks).filter(item => item.column !== "Done").map(item => item.task.split("#")[1]);
  const all = list(), found = await type("task 3"); await type("");
  document.querySelector('#taskfilter [data-filter="stopped"]').click(); await wait(50);
  const stopped = list(), both = await type("task 1"); await type("");
  document.querySelector('#taskfilter [data-filter="all"]').click(); await wait(50);
  const used = total => ({input: total, output: 0, cache_read: 900, cache_creation: 0, total: total + 900});
  const day = (name, total) => ({day: name, total: used(total), tasks: {["a/shop#" + total]: used(total)}, no_task: used(0), models: {}, roles: {worker: used(total)}, finished: []});
  const answers = {"/api/v1/days": {days: ["2026-01-01", "2026-01-02", "2026-01-03"]}, "/api/v1/days/2026-01-01": day("2026-01-01", 11), "/api/v1/days/2026-01-03": day("2026-01-03", 33)};
  window.fetch = (url, ...rest) => { const path = String(url); return !path.startsWith("/api/v1/days") ? fetched(url, ...rest) : Promise.resolve(answers[path] ? new Response(JSON.stringify(answers[path])) : new Response("{}", {status: 500})); };
  await press("days"); await wait(300);
  const shown = () => ({days: [...document.querySelectorAll("#byday .day-row")].map(row => row.dataset.review), tables: document.querySelectorAll("#byday table").length, tokens: document.querySelector("#byday .day-row b").textContent});
  const latest = shown(); $("day").value = "2026-01-01"; $("day").dispatchEvent(new Event("change", {bubbles: true})); await wait(300);
  const chosen = shown(), bars = [...document.querySelectorAll(".chart-day")].map(el => el.querySelectorAll(".bars i").length);
  const unread = [...document.querySelectorAll(".chart-day")].map(el => (el.title || el.dataset.tip || "").includes(t("lay_day_unread")));
  // A new day begins: the day read while it ran is read once more, and then no more.
  const reads = [], answered = window.fetch; answers["/api/v1/days/2026-01-04"] = day("2026-01-04", 44);
  window.fetch = (url, ...rest) => { if (/days.2026-01-0[2-9]/.test(url)) reads.push(String(url).slice(-2)); return answered(url, ...rest); };
  answers["/api/v1/days"] = {days: ["2026-01-01", "2026-01-03", "2026-01-04"]};
  for (const _ of [1, 2]) { await refreshDays(); await wait(100); }
  window.fetch = fetched;
  renderRequests([{project: "shop", requests: [{id: "a", text: "shop:", map: null}, {id: "b", text: "shop: wrap the gifts", map: null}]}]);
  const requests = [...document.querySelectorAll("#requests .wait p")].map(p => p.textContent);
  renderRequests([]); await press("meadow");
  return {board, all, found, stopped, both, latest, chosen, bars, unread, reads, requests}; })()`;
// What the header says while GitHub refuses calls, two quick presses on the two limits, the way to the version on every
// width, and what the layout shows during the first-run setup and before the page has its words.
const FRAME = `(async () => { const find = name => document.querySelector(name), wait = ms => new Promise(done => setTimeout(done, ms)), fetched = window.fetch;
  const seen = el => !!el && el.getClientRects().length > 0, was = lastState, own = token;
  const limited = {github_refused: {at: new Date(Date.now() + 6e5).toISOString()}};  // read once: a minute may end between two reads
  renderStats({...was, ...limited});
  const bar = find(".refused-bar"), refused = {shown: seen(bar) && !!bar.closest("header.top"), said: bar.textContent === githubRefused(limited) && !!bar.textContent, past: bar.scrollWidth - bar.clientWidth};
  renderStats(was); refused.gone = !seen(bar);
  const sent = []; token = "x"; lastState = {...was, limits: {...was.limits, session: 50, week: 80}};
  window.fetch = (url, how) => { if (how?.method !== "POST") return new Promise(() => {}); const asked = new URL(url, location.href).searchParams; sent.push(asked.get("session") + "/" + asked.get("week"));
    return new Promise(done => setTimeout(() => done(new Response(JSON.stringify({limits: {session: +asked.get("session"), week: +asked.get("week")}}))), 200)); };
  find('[data-open="claude"]').click(); find('[data-limit-step="session:5"]').click(); find('[data-limit-step="week:5"]').click(); await wait(700);
  window.fetch = fetched; token = own; limitsNow = null; lastState = was; document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape"}));
  if (seen(find(".version-button"))) find(".version-button").click(); else { find('.tools-bar [data-open="menu"]').click(); find('#pop [data-open="version"]').click(); }
  const box = $("pop").getBoundingClientRect(), version = seen(find("#pop [data-release]")) && box.left >= 0 && box.right <= innerWidth && box.top > 20;
  document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape"}));
  const parts = () => [".rail", ".dock", "header.top", "main"].filter(name => seen(find(name)));
  document.body.classList.add("first-run"); const setup = parts(); document.body.classList.remove("first-run");
  document.body.classList.remove("worded"); const wordless = parts(); document.body.classList.add("worded");
  return {refused, sent, version, setup, wordless}; })()`;
// A layout this browser kept: the page opens with it, and leaves out a part it does not know.
const KEPT = {nav: ["work", "meadow", "projects", "days", "sessions", "bazras", "activity"], top: ["field"], main: ["legend", "comb", "gone"], side: ["flights"], hidden: [], width: 0};
const ORDER = `({rail: [...document.querySelectorAll(".rail .tabs [data-tab]")].map(el => el.dataset.tab), blocks: [...document.querySelectorAll(".zone [data-block]")].map(el => el.dataset.block)})`;
const TABS = `[...document.querySelectorAll("button.tab[data-tab]")].map(el => el.dataset.tab)`;
(async () => {
  socket = new WebSocket(await endpoint);
  socket.onmessage = ({data}) => {
    const message = JSON.parse(data);
    if (message.id && waiting.has(message.id)) { const {resolve, reject} = waiting.get(message.id); waiting.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result); }
    // The overview is first drawn from the state alone, then again with the board: count its tasks only once the
    // board's answer has come since the last navigation.
    if (message.method === "Network.responseReceived" && new URL(message.params.response.url).pathname === "/api/v1/queue") boardRead.add(message.params.requestId);
    if (message.method === "Network.loadingFinished" && boardRead.has(message.params.requestId)) boardDrawn = true;
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
  };
  await new Promise(resolve => { socket.onopen = resolve; });
  const {targetId} = await send("Target.createTarget", {url: "about:blank"});
  session = (await send("Target.attachToTarget", {targetId, flatten: true})).sessionId;
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");
  const results = [];
  for (const asked of languages) {
    const [lang, scheme = "light", wide, field] = asked.split("/");
    if (wide) await send("Emulation.setDeviceMetricsOverride", {width: +wide, height: 900, deviceScaleFactor: 1, mobile: +wide < 600});
    else await send("Emulation.clearDeviceMetricsOverride");
    await send("Emulation.setEmulatedMedia", {features: [{name: "prefers-color-scheme", value: scheme}]});
    await send("Page.navigate", {url: base + "/"}); await sleep(600);
    await evaluate(`localStorage.setItem("kandu-language", "${lang}")`);
    if (field) await evaluate(`localStorage.setItem("kandu-field", "${field}")`);
    boardDrawn = false;
    await send("Page.navigate", {url: base + "/"});
    // Until the overview is drawn with the board, and two readings in a row show the same drawing.
    let seen = null, before = null;
    for (let waited = 0; ; waited += 250) {
      if (waited >= DRAWN_WITHIN) fail(`${asked}: the overview was not drawn with the board within ${DRAWN_WITHIN / 1000} s`
                                       + ` (board read: ${boardDrawn}, last reading: ${seen ? `${seen.tasks} tasks, ${seen.scene.length} characters of drawing` : "none"})`);
      await sleep(250);
      seen = await evaluate(READ).catch(() => null);
      const drawn = boardDrawn && seen && seen.scene.includes("<svg") && seen.legend;
      if (drawn && before && before.scene === seen.scene && before.legend === seen.legend) break;
      before = drawn ? seen : null;
    }
    if (seen) {
      seen.words = [];
      seen.notice = await evaluate(NOTICE);
      for (const tab of await evaluate(TABS)) {
        await evaluate(`document.querySelector('button.tab[data-tab="${tab}"]').click()`); await sleep(700);
        seen.words.push(await evaluate(WORDS));
      }
      // A theme with a heading over each page: the heading follows a change of language on the open page.
      if (await evaluate(`!!document.querySelector(".rail")`)) {
        const press = async () => { await evaluate(`document.getElementById("lang").click()`); await sleep(300);
          return evaluate(`[document.querySelector("header.top h1").textContent, document.querySelector('.rail [data-tab="' + document.body.dataset.page + '"] span').textContent]`); };
        seen.headings = [await press(), await press()];
        seen.sheets = await evaluate(SHEETS);
      }
      // The page keeps the open tab for the next visit: leave it on the overview.
      await evaluate(`document.querySelector('button.tab[data-tab="meadow"]').click()`); await sleep(300);
      if (seen.sheets) {
        seen.layout = await evaluate(LAYOUT);
        seen.use = await evaluate(USE);
        seen.frame = await evaluate(FRAME);
        await evaluate(`localStorage.setItem("kandu-garden-layout", ${JSON.stringify(JSON.stringify(KEPT))})`);
        await send("Page.navigate", {url: base + "/"}); await sleep(1200);
        seen.reopened = await evaluate(ORDER);
        await evaluate(`localStorage.removeItem("kandu-garden-layout")`);
      }
    }
    results.push({asked, seen});
  }
  // Exit only once the whole report is written: a pipe takes 64 KB at a time.
  process.stdout.write(JSON.stringify({errors, results}) + "\n", () => { stop(0); });
})().catch(error => fail((error.stack || String(error)) + (errors.length ? "\nThe page's own errors:\n" + errors.join("\n") : "")));
