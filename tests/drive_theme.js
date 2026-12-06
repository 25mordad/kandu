// Opens Classic new in a real headless browser in each language asked for, and says what the active theme put on the
// page: the overview's drawing, its legend, the Wake button's icon, a colour and the page's icon.
// Usage: node drive_theme.js <browser> <dashboard url> <empty profile folder> <languages as JSON>
// It talks to the browser over the DevTools protocol, with no library.
const {spawn} = require("child_process");
const [browserPath, base, profile, languagesJson] = process.argv.slice(2);
const languages = JSON.parse(languagesJson);
const browser = spawn(browserPath, ["--headless", "--no-sandbox", "--disable-gpu", "--no-first-run", "--password-store=basic", "--remote-debugging-port=0",
                                    `--user-data-dir=${profile}`, "about:blank"], {stdio: ["ignore", "ignore", "pipe"]});
const fail = message => { console.error(message); browser.kill(); process.exit(1); };
setTimeout(() => fail("the browser took too long"), 120000);
const endpoint = new Promise((resolve, reject) => {
  let said = "";
  browser.stderr.on("data", chunk => { said += chunk; const found = said.match(/DevTools listening on (ws:\/\/\S+)/); if (found) resolve(found[1]); });
  browser.on("exit", () => reject(new Error(`the browser stopped: ${said}`)));
});
let socket, next = 0, session = null;
const waiting = new Map(), errors = [];
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++next; waiting.set(id, {resolve, reject});
  socket.send(JSON.stringify({id, method, params, ...(session ? {sessionId: session} : {})}));
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function evaluate(expression) {
  const answer = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
  if (answer.exceptionDetails) throw new Error(`${expression}: ${answer.exceptionDetails.exception?.description || answer.exceptionDetails.text}`);
  return answer.result.value;
}
const READ = `(() => { const html = document.documentElement, scene = document.getElementById("scene");
  return {lang: html.lang, dir: html.dir, scene: scene ? scene.innerHTML : "", legend: document.getElementById("legend").innerHTML,
          wake: document.getElementById("wake").innerHTML, bg: getComputedStyle(html).getPropertyValue("--bg").trim(),
          icon: document.querySelector('link[rel="icon"]').getAttribute("href"), tab: document.querySelector('[data-tab="meadow"]').textContent}; })()`;
(async () => {
  socket = new WebSocket(await endpoint);
  socket.onmessage = ({data}) => {
    const message = JSON.parse(data);
    if (message.id && waiting.has(message.id)) { const {resolve, reject} = waiting.get(message.id); waiting.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result); }
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
  };
  await new Promise(resolve => { socket.onopen = resolve; });
  const {targetId} = await send("Target.createTarget", {url: "about:blank"});
  session = (await send("Target.attachToTarget", {targetId, flatten: true})).sessionId;
  await send("Runtime.enable"); await send("Page.enable");
  const results = [];
  for (const lang of languages) {
    await send("Page.navigate", {url: base + "/"}); await sleep(600);
    await evaluate(`localStorage.setItem("kandu-language", "${lang}")`);
    await send("Page.navigate", {url: base + "/"});
    let seen = null;
    for (let i = 0; i < 40; i++) {  // until the overview is drawn
      await sleep(250);
      seen = await evaluate(READ).catch(() => null);
      if (seen && seen.scene.includes("<svg") && seen.legend) break;
    }
    results.push({asked: lang, seen});
  }
  console.log(JSON.stringify({errors, results}));
  browser.kill(); process.exit(0);
})().catch(error => fail(error.stack || String(error)));
