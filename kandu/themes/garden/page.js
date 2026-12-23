// The Garden theme's own layout (ADR 0004): a side rail with the queen on top, one quiet top bar, and calm pages.
// It runs after the page's script. It moves the page's own parts, with their ids and `data-*` actions, and draws a few
// of them its own way by replacing the page's drawing functions. Every action, number and word still comes from the page,
// so nothing here talks to Kandu in a way the page does not.
(() => {
const root = document.documentElement;
const make = html => { const box = document.createElement("template"); box.innerHTML = html.trim(); return box.content.firstElementChild; };
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const read = key => { try { return localStorage.getItem(key); } catch { return null; } };

const ICONS = {
  meadow: '<circle cx="12" cy="8.500" r="2.200"/><path d="M12 6.300c-1.800-3.600 1.800-3.600 0 0M14.200 8.500c3.600-1.800 3.600 1.800 0 0M9.800 8.500c-3.600-1.800-3.600 1.800 0 0M12 10.700V21M12 17c-1-3-4-4-6-3.500 .5 2.500 3 4 6 3.500zM12 19c1-3 4-4 6-3.500-.5 2.500-3 4-6 3.500z"/>',
  projects: '<rect x="4" y="4" width="7" height="7" rx="1.500"/><rect x="13" y="4" width="7" height="7" rx="1.500"/><rect x="4" y="13" width="7" height="7" rx="1.500"/><rect x="13" y="13" width="7" height="7" rx="1.500"/>',
  work: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 1.5-2M4 12l1 1 1.5-2M4 18l1 1 1.5-2"/>',
  days: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V5M17 16v-8"/>',
  sessions: '<path d="M4 5h16v11H9l-5 4z"/>',
  bazras: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  activity: '<circle cx="12" cy="12" r="2"/><path d="M8 16a5.700 5.700 0 0 1 0-8M16 8a5.700 5.700 0 0 1 0 8M5.500 18.500a9.200 9.200 0 0 1 0-13M18.500 5.500a9.200 9.200 0 0 1 0 13"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  edit: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z"/>',
  chat: '<path d="M5 5h14v11H11l-4 3.500V16H5z"/><path d="M9 9h6M9 12h4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.500 10.500z"/>',
  crown: '<path d="M4 18h16M4.500 14.500L4 7l4.500 3.500L12 5l3.500 5.500L20 7l-.5 7.500z"/>',
  board: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9.500 4v16M14.500 4v10"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.400-5.700"/><path d="M4 4v4h4"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  telegram: '<path d="M20 5L3.500 11.500l5 2L18 7l-7 8v4l2.800-3 3.700 2.500z"/>',
  calm: '<path d="M5 8c3-3 5 3 8 0s4 0 6 0M5 14c3-3 5 3 8 0s4 0 6 0"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  ask: '<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.700a2.300 2.300 0 1 1 3.300 2.100c-.7.4-1 .8-1 1.700M12 16.300v.2"/>',
  out: '<path d="M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V5H5v11h3"/>',
  eye: '<path d="M2.500 12c2.500-4.700 5.700-7 9.500-7s7 2.300 9.500 7c-2.500 4.700-5.700 7-9.500 7s-7-2.300-9.500-7z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.500 2"/>',
  gauge: '<path d="M4 17a8.500 8.500 0 1 1 16 0"/><path d="M12 14l4-5"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.500"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  pc: '<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M9 20h6M12 16v4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  down: '<path d="M6 9l6 6 6-6"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', dn: '<path d="M12 5v14M6 13l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  hive: '<path d="M3.500 10.500h17M7 10.500C7 6.500 9 4.500 12 4.500s5 2 5 6"/><path d="M6.500 10.500v6.500c0 1.900 2.400 3.300 5.500 3.300s5.500-1.400 5.500-3.300v-6.500M9.700 10.800v9M14.300 10.800v9M6.600 15.400h10.800"/>',
  keeper: '<path d="M3.500 9.500h17M7 9.500C7 5.500 9 3.500 12 3.500s5 2 5 6"/><path d="M7.700 9.500v3a4.300 4.300 0 0 0 8.600 0v-3M10.300 12v.2M13.700 12v.2M10.400 14.200c1 .9 2.200.9 3.200 0M4.500 21c.7-2.800 3.500-3.700 7.500-3.700s6.800.9 7.500 3.700"/>',
  wide: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M7 12h10M9.300 9.700L7 12l2.300 2.300M14.700 9.700L17 12l-2.300 2.300"/>',
  beside: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M9.500 5v14"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  hand: '<path d="M8 12V6.500a1.500 1.500 0 0 1 3 0V11V5a1.500 1.500 0 0 1 3 0v6V7a1.500 1.500 0 0 1 3 0v7a6 6 0 0 1-6 6c-3 0-4-1.500-6.500-6 1-1.200 2.300-.8 3.500 1z"/>',
  home: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M9 20v-5a3 3 0 0 1 6 0v5"/>',
  merge: '<circle cx="6" cy="6" r="2.200"/><circle cx="6" cy="18" r="2.200"/><circle cx="18" cy="14" r="2.200"/><path d="M6 8.200v7.600M6 9c1 4 5 5 9.800 5"/>',
  ruler: '<path d="M3.500 9h17v6h-17zM7.500 9v3M12 9v3M16.500 9v3"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3 8.500-7 10-4-1.500-7-5-7-10V6z"/>',
  tests: '<path d="M9.500 4h5M10.500 4v6L5.500 18.500A1.500 1.500 0 0 0 6.800 20.500h10.400a1.500 1.500 0 0 0 1.300-2L13.500 10V4M8 15h8"/>',
};
const icon = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
// Didban is the hive's watchtower, Zanbourdar its keeper in a veil, Kanduban a keeper with a spanner and a free flight a
// bee on the wing. Each is an image of its own,
// so its gradients never meet those of another copy on the page.
const PORTRAITS = Object.fromEntries(Object.entries({
  didban: '<defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe693"/><stop offset="1" stop-color="#ffc933"/></linearGradient><linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffcf45"/><stop offset="1" stop-color="#d99e00"/></linearGradient></defs><path d="M16 30L11.5 46M32 30l4.5 16M14 38.5h20M13.6 39l19.4 6M34.4 39L15 45" stroke="#a8742a" stroke-width="2.4" stroke-linecap="round"/><path d="M24 2.5L38 13H10z" fill="url(#h2)" stroke="url(#h2)" stroke-width="2" stroke-linejoin="round"/><rect x="12" y="12.5" width="24" height="8" rx="3.5" fill="url(#h)"/><rect x="10" y="17.5" width="28" height="8" rx="3.5" fill="url(#h)"/><rect x="8" y="23" width="32" height="8.5" rx="3.5" fill="url(#h)"/><path d="M12 18.7h24M10 24.7h28" stroke="#c98f00" stroke-width="1.2" stroke-linecap="round"/><circle cx="24" cy="21.5" r="6.3" fill="#1d1206"/><circle cx="24" cy="21.5" r="3.3" fill="#ffd95e"/><circle cx="24" cy="21.5" r="1.5" fill="#1d1206"/>',
  zanbourdar: '<defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe693"/><stop offset="1" stop-color="#ffc933"/></linearGradient><linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffcf45"/><stop offset="1" stop-color="#d99e00"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fffaf0"/><stop offset="1" stop-color="#ecdcb8"/></linearGradient></defs><g transform="translate(-4 2)"><clipPath id="v3"><path d="M12 18h24c.6 8 1 12 2.6 17-7.5 4.3-21.7 4.3-29.2 0C11 30 11.4 26 12 18z"/></clipPath><path d="M12 18h24c.6 8 1 12 2.6 17-7.5 4.3-21.7 4.3-29.2 0C11 30 11.4 26 12 18z" fill="url(#c)"/><path d="M16.5 20h15v6.5c0 5-3.4 8-7.5 8s-7.5-3-7.5-8z" fill="#3a2610"/><circle cx="20.3" cy="26.5" r="1.9" fill="#ffd95e"/><circle cx="27.7" cy="26.5" r="1.9" fill="#ffd95e"/><g clip-path="url(#v3)" stroke="#5b3c1a" stroke-opacity=".3" stroke-width=".7" fill="none"><path d="M-6 18l22 26M54 18l-22 26"/><path d="M-1 18l22 26M49 18l-22 26"/><path d="M4 18l22 26M44 18l-22 26"/><path d="M9 18l22 26M39 18l-22 26"/><path d="M14 18l22 26M34 18l-22 26"/><path d="M19 18l22 26M29 18l-22 26"/><path d="M24 18l22 26M24 18l-22 26"/><path d="M29 18l22 26M19 18l-22 26"/><path d="M34 18l22 26M14 18l-22 26"/><path d="M39 18l22 26M9 18l-22 26"/><path d="M44 18l22 26M4 18l-22 26"/><path d="M49 18l22 26M-1 18l-22 26"/><path d="M54 18l22 26M-6 18l-22 26"/></g><path d="M9 45c.6-6 5-8.6 15-8.6S38.4 39 39 45v11H9z" fill="url(#c)"/><g transform="translate(0 0)"><path d="M14.5 15.5C15 8.5 19 5.5 24 5.5S33 8.5 33.5 15.5z" fill="url(#h)"/><path d="M14.3 13.2C20 15.6 28 15.6 33.7 13.2L34 16.5C28 18.8 20 18.8 14 16.5z" fill="#b06f12"/><path d="M4.5 17.8C4.5 14.9 13 15.3 24 15.3S43.5 14.9 43.5 17.8 35 21.3 24 21.3 4.5 20.7 4.5 17.8z" fill="url(#h2)"/></g></g><g transform="translate(39 34) scale(0.92)"><ellipse cx="-2.5" cy="-5" rx="3" ry="4.6" transform="rotate(-24 -2.5 -5)" fill="#eef4f8"/><ellipse cx="3" cy="-5" rx="3" ry="4.6" transform="rotate(18 3 -5)" fill="#cfdde6"/><ellipse rx="7.5" ry="5.4" fill="url(#h)"/><path d="M-2.8-5V5M1.2-5.3V5.3" stroke="#1d1206" stroke-width="2.2"/><circle cx="4.8" cy="-1" r="1" fill="#1d1206"/></g>',
  kanduban: '<defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe693"/><stop offset="1" stop-color="#ffc933"/></linearGradient><linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffcf45"/><stop offset="1" stop-color="#d99e00"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fffaf0"/><stop offset="1" stop-color="#ecdcb8"/></linearGradient><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e9b987"/><stop offset="1" stop-color="#cf955e"/></linearGradient></defs><path d="M8 47c0-8.5 6-12 16-12s16 3.5 16 12v9H8z" fill="url(#c)"/><path d="M15.5 16h17v7.5c0 5.5-3.8 9-8.5 9s-8.5-3.5-8.5-9z" fill="url(#s)"/><circle cx="19.6" cy="23.5" r="1.8" fill="#1d1206"/><circle cx="28.4" cy="23.5" r="1.8" fill="#1d1206"/><circle cx="20.200000000000003" cy="22.9" r=".6" fill="#fff"/><circle cx="29" cy="22.9" r=".6" fill="#fff"/><path d="M21 28c1.8 1.7 4.2 1.7 6 0" stroke="#1d1206" stroke-width="1.5" stroke-linecap="round" fill="none"/><g transform="translate(0 -1)"><g transform="translate(0 0)"><path d="M14.5 15.5C15 8.5 19 5.5 24 5.5S33 8.5 33.5 15.5z" fill="url(#h)"/><path d="M14.3 13.2C20 15.6 28 15.6 33.7 13.2L34 16.5C28 18.8 20 18.8 14 16.5z" fill="#b06f12"/><path d="M4.5 17.8C4.5 14.9 13 15.3 24 15.3S43.5 14.9 43.5 17.8 35 21.3 24 21.3 4.5 20.7 4.5 17.8z" fill="url(#h2)"/></g></g><g transform="translate(-1.5 1) rotate(34 38 36)"><rect x="36.3" y="30" width="3.4" height="19" rx="1.7" fill="#a8742a"/><path d="M34 19.5v6.5a4 4 0 0 0 8 0v-6.5l-2.3 1.6v4.4h-3.4v-4.4z" fill="url(#h2)"/></g>',
  flight: '<defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe693"/><stop offset="1" stop-color="#ffc933"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fffaf0"/><stop offset="1" stop-color="#ecdcb8"/></linearGradient></defs><path d="M3.5 43.5c5.5 1 9.5-1.5 12-6.5" stroke="#ffcf45" stroke-width="1.9" stroke-linecap="round" stroke-dasharray=".1 4" fill="none"/><g transform="rotate(-24 28 24)"><ellipse cx="24" cy="12.5" rx="6" ry="10.5" transform="rotate(-26 24 12.5)" fill="url(#c)"/><ellipse cx="33" cy="12.5" rx="6" ry="10.5" transform="rotate(16 33 12.5)" fill="url(#c)"/><ellipse cx="28" cy="24" rx="14" ry="9.8" fill="url(#h)"/><path d="M22 15.2v17.6M29.5 14.6v18.8" stroke="#1d1206" stroke-width="4"/><circle cx="37" cy="22" r="1.8" fill="#1d1206"/><path d="M14.5 24l-4-1" stroke="#1d1206" stroke-width="1.8" stroke-linecap="round"/></g>',
}).map(([kind, drawing]) => [kind, `<img src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${drawing}</svg>`)}" alt="">`]));
const kindMark = kind => `<i class="kind ${kind}">${PORTRAITS[kind]}</i>`;

// The pages, in the order the rail shows them. Two are this layout's own: projects as rows, and the sessions.
const PAGES = {
  meadow: () => t("lay_meadow"), projects: () => t("lay_projects"), work: () => t("lay_tasks"), days: () => t("lay_usage"),
  sessions: () => t("lay_sessions"), bazras: () => t("lay_health"), activity: () => t("lay_activity"), settings: () => t("lay_settings"),
};

// ---- What each person changed on the page: the order of the rail and of the first page, and what is hidden.
const LAYOUT_KEY = "kandu-garden-layout";
const START = {nav: ["meadow", "projects", "work", "days", "sessions", "bazras", "activity"], top: ["field"], main: ["comb", "flights", "legend"], side: [], hidden: [], width: 0};
const SIDE = 312; // how wide the side column comes back, when it starts below the page
let layout = structuredClone(START), editing = false;
try {
  const own = JSON.parse(read(LAYOUT_KEY));
  if (own) for (const place of ["nav", "top", "main", "side"]) {
    const known = ["nav"].includes(place) ? START.nav : [...START.top, ...START.main, ...START.side];
    layout[place] = (own[place] || []).filter(name => known.includes(name));
  }
  if (own) layout.hidden = (own.hidden || []).filter(name => [...START.nav, ...START.top, ...START.main, ...START.side].includes(name));
  if (own && Number.isFinite(own.width)) layout.width = own.width && Math.min(640, Math.max(230, own.width));
  // A part this layout gained since then goes where it starts, so nothing is ever lost.
  for (const place of ["nav", "top", "main", "side"]) for (const name of START[place])
    if (![...layout.nav, ...layout.top, ...layout.main, ...layout.side].includes(name)) layout[place].splice(START[place].indexOf(name), 0, name);
} catch { layout = structuredClone(START); }
const BLOCKS = {field: () => PAGES.meadow(), comb: () => t("hive"), legend: () => t("lay_legends"), flights: () => t("lay_open_sessions")};

// ---- The frame: the page's own parts, moved.
document.body.classList.add("garden");
const header = document.querySelector("header.top"), main = document.querySelector("main"), bar = header.querySelector(".bar"), tabs = header.querySelector(".tabs");
const newTab = name => make(`<button class="tab" role="tab" data-tab="${name}"></button>`);
for (const name of ["projects", "sessions"]) tabs.append(newTab(name));
for (const button of tabs.querySelectorAll(".tab")) {
  button.removeAttribute("data-t");
  button.innerHTML = `${icon(button.dataset.tab)}<span></span><b hidden></b>`;
}
const rail = make(`<aside class="rail"><button class="queen-button" data-open="queen" aria-expanded="false"></button><div class="rail-end"><button class="edit-button" data-edit>${icon("edit")}<span></span></button></div></aside>`);
rail.querySelector(".queen-button").after(tabs);
rail.querySelector(".rail-end").prepend(tabs.querySelector('[data-tab="settings"]'));
document.body.prepend(rail);
const dock = make(`<nav class="dock">${["meadow", "projects", "work", "days", "settings"].map(name => `<button data-tab="${name}">${icon(name)}<span></span></button>`).join("")}</nav>`);
document.body.append(dock);

const held = make(`<div hidden></div>`);  // the page's own buttons that the menu and the pop-ups press
for (const id of ["stop", "reload", "wake", "restart", "telegram", "calm", "pulse"]) held.append($(id));
document.body.append(held);
const sessionsBar = make(`<span class="session-bar"></span>`);
sessionsBar.append($("didbanbox"), $("zanbourdarbox"), make(`<button class="session-button" data-open="sessions" aria-expanded="false"></button>`));  // the button stands for both on a phone
const tools = make(`<span class="tools-bar"><span class="versions"><button class="version-button" data-open="version" aria-expanded="false"></button><button class="gap-button" data-open="version" hidden></button></span>
  <button class="claude-button" data-open="claude" aria-expanded="false"></button>
  <span class="tool-group"><button class="tool" data-mode-switch></button><button class="tool" data-open="menu" aria-expanded="false">${icon("more")}</button><button class="tool bell" data-open="bell" aria-expanded="false">${icon("bell")}<b hidden></b></button></span></span>`);
$("lang").className = "tool words";
tools.querySelector("[data-mode-switch]").after($("lang"));
held.append($("version"));
bar.append(make(`<button class="queen-button small" data-open="queen" aria-expanded="false"></button>`), sessionsBar, make("<h1></h1>"), tools);
header.querySelector(".spacer").remove();

const stopped = make(`<div class="stopped-bar" hidden><strong></strong></div>`), resume = $("resume");
resume.innerHTML = `${icon("play")}<span data-t="resume"></span>`;
resume.removeAttribute("data-t"); resume.removeAttribute("data-t-attr");
stopped.append(resume, $("keepstopped"));
main.prepend(stopped);
// While GitHub refuses calls the header says so, and when Kandu tries again (DESIGN §7).
const refused = make(`<div class="refused-bar" role="status" hidden></div>`);
bar.after(refused);

const meadow = main.querySelector('[data-panel="meadow"]'), work = main.querySelector('[data-panel="work"]'), days = main.querySelector('[data-panel="days"]');
meadow.className = "home";
$("requestsbox").className = "";  // the open requests stand under the bell
held.append($("requestsbox"));
const block = (name, ...parts) => { const box = make(`<section class="block block-${name}" data-block="${name}"></section>`); box.append(...parts); return box; };
const blocks = {
  field: block("field", make(`<div class="block-head"><button class="total" data-tab="days"></button><button class="tool wide-switch" data-wide></button></div>`), $("scene")),
  comb: block("comb", $("comb")),
  legend: block("legend", make(`<details><summary>${icon("down")}<span></span></summary></details>`)),
  flights: block("flights", make("<h2></h2>"), make("<div></div>")),
};
blocks.field.querySelector(".block-head").prepend($("fieldtabs"));
blocks.legend.querySelector("details").append($("legend"));
blocks.legend.querySelector("details").open = read("kandu-garden-legend") !== "shut";
blocks.legend.querySelector("details").addEventListener("toggle", e => keep("kandu-garden-legend", e.target.open ? "open" : "shut"));
const zones = {top: make('<div class="zone top-zone"></div>'), main: make('<div class="zone"></div>'), side: make('<div class="zone side-zone"></div>')};
const columns = make('<div class="columns"></div>');
// The line between the two columns: drag it to share the width; at the page's edge the side column goes below.
const line = make('<div class="column-line" role="separator" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="640" tabindex="0"><i></i></div>');
columns.append(zones.main, line, zones.side);
meadow.replaceChildren(zones.top, columns);

const projectsPanel = make('<section data-panel="projects" hidden></section>'), sessionsPanel = make('<section data-panel="sessions" class="list" hidden></section>');
days.after(projectsPanel, sessionsPanel);
work.querySelector(".tools").prepend(make('<div class="segments" id="taskfilter"></div>'));
document.body.append(make('<div class="pop" id="pop" role="dialog" hidden></div>'));

// A hidden part stays in the document, out of sight: the page goes on filling it.
function placeBlocks() {
  if (!editing) held.append(...layout.hidden.filter(name => blocks[name]).map(name => blocks[name]));
  for (const zone of ["top", "main", "side"]) zones[zone].replaceChildren(...layout[zone].filter(name => editing || !layout.hidden.includes(name)).map(name => blocks[name]));
  columns.classList.toggle("alone", !editing && (!zones.main.children.length || !zones.side.children.length));
  shareWidth(layout.width);
  for (const name of [...layout.nav].reverse()) tabs.prepend(tabs.querySelector(`[data-tab="${name}"]`));
  for (const name of START.nav) tabs.querySelector(`[data-tab="${name}"]`).hidden = !editing && layout.hidden.includes(name);
  nameBlocks();
}
// The words on the parts. The parts are placed as this script loads, before the language files are read: `applyLanguage` names them then.
function nameBlocks() {
  if (!TEXT[lang]) return;
  const beside = layout.top.includes("field") && Boolean(zones.side.children.length), button = blocks.field.querySelector(".wide-switch");
  button.innerHTML = icon(beside ? "beside" : "wide"); button.title = t(beside ? "lay_beside" : "lay_full_width"); button.setAttribute("aria-label", button.title);
  for (const zone of Object.values(zones)) zone.dataset.hint = t("lay_drop_here");
  nameLine(layout.width);
}
function nameLine(width) {
  line.setAttribute("aria-label", t("lay_line"));
  line.title = t(width ? "lay_line_hint" : "lay_line_back");
}
function shareWidth(width) {
  columns.classList.toggle("below", !width);
  if (width) columns.style.setProperty("--side", `${width}px`);
  line.setAttribute("aria-valuenow", width);
  if (TEXT[lang]) nameLine(width);
}

placeBlocks();

// ---- Numbers the frame shows.
const asleep = s => s.stop_requested || s.supervisor !== "awake";
const queenSays = s => s.stop_requested ? stopWord(s) : asleep(s) ? t("lay_queen_asleep") : t("lay_queen_awake");
const dash = value => value === undefined || value === null;
const windows = s => [["session", s.usage?.session, s.limits.session, t("s_session"), t("session")], ["week", s.usage?.week, weekLimit(s), t("s_week"), t("week")]];
function ring(value, limit, size, text = "") {
  const around = 2 * Math.PI * 15, angle = (limit / 100 * 360 - 90) * Math.PI / 180, at = r => `${(18 + r * Math.cos(angle)).toFixed(1)} ${(18 + r * Math.sin(angle)).toFixed(1)}`;
  const tone = dash(value) ? " none" : value >= limit ? " over" : value >= limit - 15 ? " hot" : "";
  return `<svg class="ring${tone}" width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true"><circle class="ring-back" cx="18" cy="18" r="15"/>${dash(value) ? "" : `<circle class="ring-use" cx="18" cy="18" r="15" stroke-dasharray="${around * Math.min(100, value) / 100} ${around}" transform="rotate(-90 18 18)"/>`}${limit < 100 ? `<path class="ring-limit" d="M${at(11.5)}L${at(18)}"/>` : ""}${text ? `<text x="18" y="21.500">${text}</text>` : ""}</svg>`;
}
// A stuck task whose worker asked something: the question itself, not only that it stopped.
const waits = s => { const asked = new Map((s.queen?.questions || []).map(q => [q.task, q.question]));
  return waitItems(s, lastQueue).map(item => item.stuck && asked.has(item.task) ? {...item, stuck: false, kind: t("kind_queen"), line: asked.get(item.task)} : item).sort((a, b) => a.stuck - b.stuck || asked.has(b.task) - asked.has(a.task)); };
// The requests whose decision map still has open questions: they wait for the user too, but have no task yet.
const openAsks = s => s.show_requests === false ? [] : (s.waiting || []).filter(item => item.kind === "request");

function drawFrame(s) {
  const bees = s.workers || [], most = s.parallel?.total;
  const count = most ? `<strong>${num(bees.length)}</strong> / ${num(most)}` : `<strong>${num(bees.length)}</strong>`;
  const label = `${queenSays(s)} · ${t("active_workers")}: ${num(bees.length)}${most ? ` / ${num(most)}` : ""}`;
  const flyers = bees.slice(0, 3).map((_, i) => `<i class="flyer flyer-${i}">${OVERVIEW.picture("b_worker")}</i>`).join("");
  for (const button of document.querySelectorAll(".queen-button")) {
    const html = `<i class="queen-home"><svg viewBox="${OVERVIEW.homeBox}" aria-hidden="true">${OVERVIEW.home(asleep(s), Boolean(s.queen_run))}</svg>${flyers}</i><b>${OVERVIEW.picture("b_worker")}<bdi dir="ltr">${count}</bdi></b>`;
    if (button.drawn !== html + root.dataset.mode) { button.drawn = html + root.dataset.mode; button.innerHTML = html; }
    button.classList.toggle("asleep", Boolean(asleep(s)));
    button.title = label; button.setAttribute("aria-label", label);
  }
  stopped.hidden = !s.stop_requested;
  stopped.querySelector("strong").textContent = `${stopWord(s)}. ${t("lay_nothing_new")}`;
  const refusal = githubRefused(s);
  refused.hidden = !refusal;
  if (refused.said !== refusal) { refused.said = refusal; refused.innerHTML = `${icon("warn")}<span>${esc(refusal)}</span>`; }
  // Claude's use: each window as a ring that fills, its limit marked on it.
  const shown = windows(s).filter(([, value]) => !dash(value)), top = shown.reduce((a, b) => !a || b[1] / b[2] > a[1] / a[2] ? b : a, null);
  const claude = tools.querySelector(".claude-button");
  claude.innerHTML = (shown.length ? shown : windows(s).slice(1)).map(w => `<span class="window${w === top || !top ? "" : " lesser"}${w[1] >= w[2] ? " over" : ""}">${ring(w[1], w[2], 26)}<b>${dash(w[1]) ? "—" : pct(w[1])}</b><small>${w[3]}</small></span>`).join("");
  claude.title = `${t("lay_claude_change")}`;
  claude.setAttribute("aria-label", `${t("lay_claude_usage")}: ${shown.map(w => `${w[4]} ${pct(w[1])}`).join(", ")}`);
  // The version: green on the newest one, red when a new release is out. Beside it, how far this copy is from upstream.
  const v = s.version_badge, newer = v?.up_to_date === false, version = tools.querySelector(".version-button"), gap = tools.querySelector(".gap-button"), u = s.upstream;
  version.className = `version-button${newer ? " newer" : v?.up_to_date ? " latest" : ""}`;
  version.innerHTML = `${icon(newer ? "out" : v?.up_to_date ? "check" : "ask")}<bdi dir="ltr">${esc(digits(newer ? v.latest : v?.installed || s.version || "—"))}</bdi>`;
  version.title = $("version").title || t("release_version");
  gap.hidden = !u;
  if (u) {
    gap.innerHTML = u.failed ? `<bdi>!</bdi>` : `<bdi dir="ltr">↑${num(u.ahead || 0)}</bdi><bdi dir="ltr">↓${num(u.behind || 0)}</bdi>`;
    gap.classList.toggle("behind", Boolean(u.behind)); gap.classList.toggle("failed", Boolean(u.failed));
    gap.title = u.failed ? t("upstream_failed") : `${t("upstream")}: ${t("upstream_ahead").replace("{n}", num(u.ahead || 0))}, ${t("upstream_behind").replace("{n}", num(u.behind || 0))}`;
  }
  const items = waits(s), bell = tools.querySelector(".bell"), badgeBox = bell.querySelector("b");
  const waiting = items.length + openAsks(s).length;
  badgeBox.hidden = !waiting;
  badgeBox.textContent = num(waiting);
  bell.title = `${t("waits_for_you_count")}: ${num(waiting)}`;
  bell.setAttribute("aria-label", bell.title);
  const all = fields(s, lastQueue), on = all.filter(p => !p.paused);
  const counts = {projects: on.length, work: all.flatMap(p => p.tasks).filter(item => item.column !== "Done").length, bazras: Object.values(s.bazras?.last || {}).filter(look => look && !look.all_well).length};
  for (const [name, value] of Object.entries(counts)) { const b = rail.querySelector(`[data-tab="${name}"] b`); b.hidden = !value; b.textContent = num(value); }
  drawOpenSessions();
  if (open) drawPop();
}

// ---- Who is at work now, in the queen's pop-up; on the meadow each bee stands on its task.
function atWork(s) {
  const titles = Object.fromEntries(fields(s, lastQueue).flatMap(p => p.tasks).map(item => [item.task, item.title])), looking = s.bazras?.running;
  return (s.workers || []).map(w => `<div class="at-work"><button data-review="${esc(w.task)}">${OVERVIEW.picture(/^review/.test(w.phase) ? "b_reviewer" : /^sizing/.test(w.phase) ? "b_splitter" : w.phase === "live check" ? "b_scout" : "b_worker")}<span><strong dir="auto">${esc(titles[w.task] || w.task)}</strong>
    <small>${bdi(repoOf(w.task))} ${numberOf(w.task)} · ${esc(tr(w.phase))} · ${esc(clock(w.started))}</small></span></button>${w.run_id ? `<span class="row-actions"><button class="tool" data-run="${esc(w.run_id)}" title="${esc(t("watch"))}" aria-label="${esc(t("watch"))}">${icon("eye")}</button><button class="tool danger" data-stop="${esc(w.run_id)}" title="${esc(t("stop_bee"))}" aria-label="${esc(t("stop_bee"))}">${icon("stop")}</button></span>` : ""}</div>`).join("")
    + (looking ? `<div class="at-work"><button ${looking.judging ? `data-run="${esc(looking.run_id)}"` : 'data-tab="bazras"'}>${OVERVIEW.picture("b_inspector")}<span><strong>${bdi(looking.project)}</strong><small>${t(looking.judging ? "bazras_judging" : "bazras_looking")}</small></span></button></div>` : "");
}
// The sessions open now, each with the way in and the way to close it.
const sessionRow = (f, fresh = f.key) => { const kind = kindOfSession(f), about = f.task ? `${bdi(repoOf(f.task))} ${numberOf(f.task)}` : f.project ? bdi(f.project) : "";
    return `<div class="open-session">${kindMark(kind)}<span><strong>${esc(sessionName[kind]())}${about ? ` <span>${about}</span>` : ""}</strong>${f.started ? `<small>${t("lay_open_since")} ${esc(when(f.started))}</small>` : ""}</span><span class="row-actions">${flightControls(f, fresh, t("lay_open"), t("lay_enter"), t("close"))}</span></div>`; };
function drawOpenSessions() {
  const up = ["didban", "zanbourdar"].filter(kind => flights.open.some(f => f.kind === kind && f.status === "open")), button = sessionsBar.querySelector(".session-button");
  const sign = (up.length ? up : ["didban"]).map(kindMark).join("");
  if (button.drawn !== sign + root.dataset.mode) { button.drawn = sign + root.dataset.mode; button.innerHTML = sign; }
  button.classList.toggle("open", up.length > 0);
  button.title = [t("lay_sessions"), ...up.map(kind => sessionName[kind]())].join(" · "); button.setAttribute("aria-label", button.title);
  fill(blocks.flights, BLOCKS.flights(), flights.open.filter(f => f.status !== "failed").map(f => sessionRow(f)).join("") || `<p class="muted">${t("lay_no_session")}</p>`);
}
function fill(box, title, html) {
  box.querySelector("h2").textContent = title;
  const place = box.querySelector("h2 + div");
  if (place.drawn !== html + root.dataset.mode) { place.drawn = html + root.dataset.mode; place.innerHTML = html; }
}

// ---- The pop-ups: one box, drawn for the button that opened it.
let open = null, opener = null;
const item = (press, name, label, hint, kind = "") => `<button class="menu-item ${kind}" ${press}>${icon(name)}<span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ""}</span></button>`;
// The queen's daily budget moves by half a million tokens, and by a whole one from five million on.
const budgetStep = limit => limit < 5e6 ? 5e5 : 1e6;
const POPS = {
  queen(s) {
    const q = s.queen, workers = s.workers || [], works = $("wake").dataset.mode !== "wake", waiting = waits(s).length + openAsks(s).length, step = budgetStep(q?.limit || 0);
    const [first, ...rest] = (q?.brief || "").trim().split(/\n\s*\n/);
    const hint = key => esc(t(key).replace(/^[^:]*: *(.)/, (_, letter) => letter.toUpperCase()));  // the button says its name itself
    // One row a control: what it is and does now, and the one thing to press. The whole story shows on hover.
    const row = (picture, name, says, control) => `<div class="queen-row">${picture}<span><strong>${name}</strong><small>${says}</small></span>${control}</div>`;
    const press = (attrs, label, title, kind = "") => `<button class="btn small ${kind}" ${attrs} title="${title}">${esc(label)}</button>`, off = s.stop_requested;
    const fact = (label, value) => `<div><dd>${value}</dd><dt>${esc(label)}</dt></div>`;
    return `<h2><span>${esc(queenSays(s))}</span>${q && !off ? `<small>${t("next_wake")} ${wakeText(s)}</small>` : ""}</h2>
      ${s.queen_run ? row(icon("eye"), t("queen_deciding"), t("lay_watch_why"), press(`data-run="${esc(s.queen_run)}"`, t("watch"), t("lay_watch_hint"))) : ""}
      ${works ? row(icon("moon"), t("lay_sleep_now"), t("lay_sleep_why"), press('data-press="wake"', t("lay_sleep"), hint("hint_stop_queen")))
        : row(icon("sun"), t("lay_wake_now"), t("lay_wake_why"), press('data-press="wake"', t("lay_wake"), hint("hint_wake"), "primary"))}
      ${row(icon("play"), off ? t("lay_kandu_off") : t("lay_kandu_on"), off ? t("lay_off_why") : t("lay_on_why"),
        `<button class="switch-button" role="switch" aria-checked="${!off}" aria-label="${esc(t("lay_kandu"))}" data-press="${off ? "resume" : "stop"}" title="${hint(off ? "hint_resume" : "hint_stop")}"><i></i></button>`)}
      ${q ? row(icon("days"), t("lay_queen_tokens"), fillIn("lay_budget_of", {used: `<b>${esc(tokenLong(q.today))}</b>`, limit: esc(tokenLong(q.limit))}), `<span class="stepper"><button data-budget="${q.limit - budgetStep(q.limit - 1)}" title="${esc(t("lay_budget_less"))}" aria-label="${esc(t("less"))}"${q.limit <= step ? " disabled" : ""}>−</button><button data-budget="${q.limit + step}" title="${esc(t("lay_budget_more"))}" aria-label="${esc(t("more"))}">+</button></span>`)
        + `<i class="line"><i class="${q.today >= q.limit ? "over" : ""}" style="width:${Math.min(100, 100 * q.today / q.limit).toFixed(0)}%"></i></i>` : ""}
      <dl class="queen-facts">${fact(t("lay_waiting_for_you"), waiting ? `<button class="textlink link" data-open="bell">${num(waiting)}</button>` : num(0))}${fact(t("active_workers"), s.parallel ? `<button class="textlink link" data-parallel>${num(workers.length)} / ${num(s.parallel.total)}</button>` : num(workers.length))}${fact(t("debt"), lastQueue ? num(debtCount()) : "—")}</dl>
      ${atWork(s)}
      ${q ? `<div class="decided"><small title="${esc($("state").textContent)}">${t("lay_last_decision")} · ${esc(when(q.ts))}</small>${first ? `<p dir="auto">${esc(first)}</p>` : ""}${rest.length ? `<details><summary>${icon("down")}${t("lay_whole_report")}</summary><p class="brief" dir="auto">${esc(rest.join("\n\n"))}</p></details>` : ""}</div>` : ""}`;
  },
  claude(s) {
    const resets = {session: s.usage?.session_resets, week: s.usage?.week_resets};
    return `<h2>${t("lay_claude_usage")}</h2>${windows(s).reverse().map(([key, value, limit, , name]) => `<div class="limit-row">${ring(value, limit, 58, dash(value) ? "—" : pct(value))}<div><strong>${esc(name)}</strong><small>${dash(value) ? t("lay_no_such_limit") : resets[key] ? fillIn("lay_resets", {at: when(resets[key])}) : ""}</small>
      <span>${t("limit")}<span class="stepper"><button data-limit-step="${key}:-5" aria-label="${esc(`${t("less")}: ${name}`)}"${s.limits[key] <= 5 ? " disabled" : ""}>−</button><output>${pct(s.limits[key])}</output><button data-limit-step="${key}:5" aria-label="${esc(`${t("more")}: ${name}`)}"${s.limits[key] >= 100 ? " disabled" : ""}>+</button></span></span></div></div>`).join("")}
      <p class="muted small">${t("limits_why")}</p><div class="pair"><button class="btn" data-tab="days">${t("lay_usage_detail")}</button><button class="btn" data-limits>${t("limits_title")}</button></div>`;
  },
  // On a phone: Didban and Zanbourdar to open and to close, and every other session that is open.
  sessions() {
    const live = flights.open.filter(f => f.status !== "failed"), fixed = ["didban", "zanbourdar"];
    return `<h2>${t("lay_sessions")}</h2>${fixed.map(kind => sessionRow(live.find(f => f.kind === kind) || {kind}, kind)).join("")}${live.filter(f => !fixed.includes(f.kind)).map(f => sessionRow(f)).join("")}`;
  },
  version(s) {
    const v = s.version_badge, u = s.upstream;
    return `<h2>${t("release_version")}</h2><p>${esc($("version").title || s.version || "—")}</p>${v?.url ? `<a class="btn wide${v.up_to_date === false ? " primary" : ""}" href="${esc(v.url)}" target="_blank" rel="noopener">${t("lay_see_release")} ↗</a>` : ""}<button class="btn wide" data-release>${t("release_cut")}</button>
      ${u ? `<h2 class="second">${t("upstream")}</h2><p><bdi dir="ltr">${esc(`${u.remote}/${u.branch}`)}</bdi></p><dl><div><dt>${t("lay_ahead")}</dt><dd>${num(u.ahead || 0)}</dd></div><div><dt>${t("lay_behind")}</dt><dd>${u.behind === null ? "—" : num(u.behind)}</dd></div>${u.checked_at ? `<div><dt>${t("lay_last_look")}</dt><dd>${esc(when(u.checked_at))}</dd></div>` : ""}</dl>
      ${u.failed ? `<p class="problem">${t("upstream_failed")}</p>` : ""}<div class="pair"><button class="btn" data-upstream-check>${t("upstream_check_now")}</button>${u.task ? `<a class="btn" href="${esc(u.task.url)}" target="_blank" rel="noopener">${t("upstream_task_open")} ↗</a>` : u.behind && !u.failed ? `<button class="btn primary" data-upstream-bring>${t("upstream_bring_in")}</button>` : ""}</div>` : ""}`;
  },
  menu(s) {
    const pages = Object.keys(PAGES).filter(name => name !== "settings"), onDock = ["meadow", "projects", "work", "days"], working = $("wake").dataset.mode === "stop";
    const page = name => item(`data-tab="${name}"`, name, PAGES[name](), "", onDock.includes(name) ? "never" : layout.hidden.includes(name) ? "" : "phone");
    const b = s.backup, saved = b && (b.enabled ? t("backup_daily_at").replace("{at}", num(b.at)) : t("backup_off")) + (b.last?.type === "backup_failed" ? ` · ${t("backup_last_failed")}` : "");
    return `${pages.map(page).join("")}${item("data-edit", "edit", t("lay_edit_page"), "", "phone")}${item('data-open="version"', "out", t("release_version"), $("version").title, "narrow")}
      ${item('data-press="wake"', "crown", $("wakelabel").textContent, t(working ? "hint_stop_queen" : "hint_wake"))}${item('data-press="reload"', "board", t("read_board"), t("hint_reload"))}
      ${s.notify ? item('data-press="telegram"', "telegram", t("telegram"), t("lay_telegram_why")) : ""}${item('data-press="calm"', "calm", t("calm"), t("lay_calm_why"), calm ? "on" : "")}
      ${b ? item("data-backup", "copy", t("backup"), saved, b.last?.type === "backup_failed" ? "danger" : "") : ""}
      ${s.show_requests !== undefined ? item(`data-requests="${!s.show_requests}"`, "ask", t("open_requests"), t(s.show_requests ? "requests_shown" : "drop_off"), s.show_requests ? "on" : "") : ""}
      ${s.drop_blockers !== undefined ? item(`data-drops="${!s.drop_blockers}"`, "link", t("drop_blockers"), t(s.drop_blockers ? "drop_on" : "drop_off"), s.drop_blockers ? "on" : "") : ""}
      ${tokenKept() ? item("data-forget-token", "out", t("token_forget"), t("token_forget_why")) : ""}<hr>
      ${item('data-press="restart"', "restart", t("restart_kandu"), t("hint_restart"))}${s.stop_requested ? item('data-press="resume"', "play", t("resume"), t("hint_resume")) : item('data-press="stop"', "stop", t("lay_stop_kandu"), t("hint_stop"), "danger")}`;
  },
  bell(s) {
    const list = waits(s), tasks = new Map(fields(s, lastQueue).flatMap(p => p.tasks).map(item => [item.task, item]));
    const card = entry => {
      const item = tasks.get(entry.task), number = numberOf(entry.task), onGitHub = t("lay_on_github");
      return `<article class="wait${entry.stuck ? " bad" : ""}">
        <header>${item ? `<i>${OVERVIEW.picture(OVERVIEW.shapeOf(item))}</i>` : icon(entry.stuck ? "warn" : "ask")}<strong>${bdi(entry.project)}</strong>${item?.url ? `<a class="wait-number" href="${esc(item.url)}" target="_blank" rel="noopener" title="${onGitHub}" aria-label="${onGitHub} ${number}">${number}${icon("out")}</a>` : `<button class="wait-number" data-review="${esc(entry.task)}">${number}</button>`}<span class="pill ${entry.stuck ? "bad" : "warn"}">${esc(entry.kind)}</span></header>
        <button class="textlink" data-review="${esc(entry.task)}" dir="${writes(entry.title || entry.task)}">${esc(entry.title || entry.task)}</button>
        ${cardText(entry.line || "", entry.task)}
        <span class="row-actions">${entry.actions.map(a => `<button class="btn small${a.primary ? " primary" : ""}" ${a.attrs} title="${does(a.attrs, item?.column === "Needs split")}" data-does="${does(a.attrs, item?.column === "Needs split")}">${a.attrs.startsWith("data-review=") ? t("lay_see_task") : esc(a.label)}</button>`).join("")}</span></article>`;
    };
    const mine = list.filter(entry => !entry.stuck), problems = list.filter(entry => entry.stuck);
    return `<header class="pop-head"><h2>${t("lay_waiting_for_you")}</h2><button class="tool" data-open="" aria-label="${t("close")}">${icon("x")}</button></header>
      ${mine.length ? `<h3>${t("lay_needs_you")} <span>${num(mine.length)}</span></h3>${mine.map(card).join("")}` : ""}${problems.length ? `<h3>${t("lay_stopped")} <span>${num(problems.length)}</span></h3>${problems.map(card).join("")}` : ""}
      ${list.length + openAsks(s).length ? "" : `<p class="muted">${t("lay_nothing_waits")}</p>`}`;
  },
};
const wholeWaits = new Set();  // the waiting tasks and requests whose long text is shown whole
// A text of a card: cut to three lines when it is long, with the rest one press away.
function cardText(line, id) {
  const long = line.length > 170, whole = !long || wholeWaits.has(id);
  return line && `<p dir="${writes(line)}"${whole ? "" : ' class="cut"'}>${esc(line).replace(/`([^`]+)`/g, '<code dir="ltr">$1</code>')}</p>${long ? `<button class="textlink more" data-whole-wait="${esc(id)}" aria-expanded="${whole}">${icon("down")}${whole ? t("lay_show_less") : t("lay_read_all")}</button>` : ""}`;
}
// What a card's button does, shown while the pointer rests on it.
const DOES = [
  ["data-review=", () => t("lay_does_review")],
  ['data-fly="didban"', () => t("lay_does_didban")],
  ["data-fly=", () => t("lay_does_fly")],
  ["data-back-open=", () => t("lay_does_back")],
  ["data-approve-open=", split => split ? t("lay_does_split") : t("lay_does_approve")],
  ["data-drop=", () => t("lay_does_drop")],
];
const does = (attrs, split) => esc(DOES.find(([mark]) => attrs.includes(mark))?.[1](split) || "");
// The open requests, as cards like the waiting tasks: what the user asked for that is not a task yet, the questions still
// open first, and the way to answer them.
let askedFor = [];
renderRequests = function (projects) {
  askedFor = projects;
  const all = projects.flatMap(p => p.requests.map(request => ({...request, project: p.project, asked: request.map?.asked || []}))).sort((a, b) => Boolean(b.asked.length) - Boolean(a.asked.length));
  const card = item => {
    const own = item.project && item.text.toLowerCase().startsWith(`${item.project}:`) ? item.text.slice(item.project.length + 1).trim() : item.text, text = own.charAt(0).toUpperCase() + own.slice(1) || item.text;
    const count = item.asked.length, state = count ? count === 1 ? t("lay_question_one") : fillIn("lay_questions", {n: num(count)}) : item.map ? t("lay_request_unfinished") : t("lay_request_unread");
    const settled = MAP_MARKS.filter(([name]) => name !== "asked" && item.map?.[name].length);
    const step = entry => { const at = entry.lastIndexOf(" › ") + 1, words = at ? entry.slice(at + 2) : entry; return `<li dir="${writes(words)}">${at ? `<small>${esc(entry.slice(0, at - 1))}</small>` : ""}${esc(words)}</li>`; };
    return `<article class="wait">
      <header>${icon("chat")}<strong>${item.project ? bdi(item.project) : t("no_project_yet")}</strong><span class="pill${count ? " warn" : ""}">${state}</span></header>
      ${cardText(text, `request:${item.id}`)}${count ? `<ul class="asks">${item.asked.map(step).join("")}</ul>` : ""}
      ${settled.length ? `<details data-request="${esc(item.id)}"${openRequests.has(item.id) ? " open" : ""}><summary>${settled.map(([name]) => `${num(item.map[name].length)} ${t("map_" + name)}`).join(" · ")}</summary>${settled.map(([name]) => `<h4>${t("map_" + name)}</h4><ul class="asks">${item.map[name].map(step).join("")}</ul>`).join("")}</details>` : ""}
      <span class="row-actions"><button class="btn small${count ? " primary" : ""}" data-fly="didban" title="${count ? t("lay_request_answer_hint") : t("lay_request_go_on_hint")}" data-does="${count ? t("lay_request_answer_hint") : t("lay_request_go_on_hint")}"${item.project ? ` data-focus="${esc(item.project)}"` : ""}>${count ? t("lay_request_answer") : t("lay_request_go_on")}</button></span></article>`;
  };
  $("requests").innerHTML = `<h3>${t("open_requests")} <span>${num(all.length)}</span></h3>${all.length ? `<p class="about">${t("lay_requests_about")}</p>${all.map(card).join("")}` : `<p class="muted">${t("no_requests")}</p>`}`;
};
function drawPop() {
  const box = $("pop");
  if (!open || !lastState) { box.hidden = true; return; }
  const html = POPS[open](lastState);
  if (box.hidden || box.drawn !== open + html) {
    if (open === "bell" && box.hidden) refreshRequests().catch(() => {});
    held.append($("requestsbox"));
    box.drawn = open + html; box.innerHTML = html;
    if (open === "bell") box.append($("requestsbox"));
  }
  box.hidden = false;
  box.className = `pop pop-${open}`;
  if (open === "bell") { box.removeAttribute("style"); return; }
  const at = opener.getBoundingClientRect(), wide = box.offsetWidth, room = root.clientWidth, left = Math.min(Math.max(12, rtl() === (open !== "queen") ? at.left : at.right - wide), room - wide - 12);
  const top = Math.min(at.bottom + 8, Math.max(12, innerHeight - box.offsetHeight - 12));
  box.style.cssText = `left:${left}px;top:${top}px`;
}
function setOpen(name, button = null) {
  open = name && name !== open ? name : null;
  opener = button;
  for (const b of document.querySelectorAll("[data-open][aria-expanded]")) b.setAttribute("aria-expanded", Boolean(open) && b.dataset.open === open);
  document.body.classList.toggle("bell-open", open === "bell");
  drawPop();
}

document.addEventListener("click", e => {
  const near = name => e.target.closest?.(`[data-${name}]`), opens = near("open"), press = near("press"), step = near("limit-step");
  if (near("edit")) { setOpen(null); editing = !editing; drawEdit(); return; }
  if (near("move")) { moveBlock(near("move").dataset.move); return; }
  if (opens) { setOpen(opens.dataset.open || null, opens.closest("#pop") ? opener : opens); return; }  // a pop-up opened from another stands where that one did
  if (near("mode-switch")) { switchMode(); return; }
  if (near("wide")) { widenField(); return; }
  if (near("whole-wait")) { const task = near("whole-wait").dataset.wholeWait; if (!wholeWaits.delete(task)) wholeWaits.add(task); const at = $("pop").scrollTop; if (task.startsWith("request:")) renderRequests(askedFor); else drawPop(); $("pop").scrollTop = at; return; }
  if (near("comb-all")) { combAll = !combAll; drawComb(); return; }
  if (near("filter")) { filter = near("filter").dataset.filter; keep("kandu-garden-filter", filter); listKey = null; renderProjects(); return; }
  if (near("project-filter")) { projectFilter = near("project-filter").dataset.projectFilter; drawProjects(); return; }
  if (near("add")) { $("addopen").click(); return; }
  if (near("forget-token")) { dropToken(); setOpen(null); toast(t("token_forgotten")); return; }
  if (step) {
    const [key, by] = step.dataset.limitStep.split(":");
    saveLimits(step, ({session, week}) => { const limits = {session, week}; limits[key] = Math.min(100, Math.max(1, limits[key] + Number(by))); return limits; });
    return;
  }
  if (near("budget")) {
    const limit = Number(near("budget").dataset.budget);
    changeInstall(near("budget"), "supervisor.queen_daily_token_limit", [String(limit)]).then(drawPop);
    return;
  }
  if (press) $(press.dataset.press).click();
  if (open === "sessions" && e.target.closest?.("[data-fly], [data-land], #tokenbox")) return;  // its box stays, and shows the session open or close
  if (open && (press || !e.target.closest?.("#pop") || near("review") || near("tab") || near("run") || near("limits") || near("parallel") || near("backup") || near("release") || near("fly"))) setOpen(null);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && open) { const back = opener; setOpen(null); back?.focus?.(); }
  // What the meadow draws as a button works from the keyboard too.
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("svg [tabindex]")) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", {bubbles: true})); }
});
addEventListener("resize", () => { if (open) setOpen(null); if (lastState && tab === "meadow") renderScene(lastState, lastQueue); });
// The meadow and the hive are drawn for their width, so a scroll bar or a moved part draws them again.
const drawnAt = new Map(), wider = new ResizeObserver(entries => {
  for (const {target, contentRect} of entries) {
    const width = Math.round(contentRect.width);
    if (!width || drawnAt.get(target) === width) continue;
    drawnAt.set(target, width);
    if (lastState && tab === "meadow") requestAnimationFrame(() => { if (target.id === "comb") drawComb(); else renderScene(lastState, lastQueue); });
  }
});
for (const id of ["comb", "scene"]) wider.observe($(id));

function drawMode() {
  const dark = root.dataset.mode !== "light", button = tools.querySelector("[data-mode-switch]");
  button.innerHTML = icon(dark ? "sun" : "moon");
  button.title = dark ? t("lay_day_mode") : t("lay_night_mode");
  button.setAttribute("aria-label", button.title);
}
function switchMode() {
  root.dataset.mode = root.dataset.mode === "light" ? "dark" : "light";
  keep(GARDEN_MODE_KEY, root.dataset.mode);
  sceneKey = listKey = null;
  drawMode();
  renderLegend();
  if (lastState) { renderStats(lastState); drawTab(); }
}

// ---- The meadow: a bed for each project as wide as its tasks, its name and controls on top, its tokens along the foot.
const pen = document.createElement("canvas").getContext("2d");
const wide = (text, font) => { pen.font = `${font} Vazirmatn`; return pen.measureText(text).width; };
// A bed is no taller than its plants need: its head, a row of plants (higher where a bee stands on one) and its foot.
const CELL = 60, ROW = 95, NUMBER = 20, BEE = 18, PAD = 10, GAP = 10, FIRST = 54, HEAD = 38, FOOT = 34, BARE = 26;
const NAME = "700 15.5px";
const disc = (x, y, kind, name, attrs, label) => `<g class="clickable disc ${kind}" role="button" tabindex="0" ${attrs} aria-label="${esc(label)}"><title>${esc(label)}</title><rect x="${x - 14.5}" y="${y - 18}" width="29" height="36" fill="transparent"/><circle cx="${x}" cy="${y}" r="13"/><svg x="${x - 9}" y="${y - 9}" width="18" height="18" viewBox="0 0 24 24">${ICONS[name]}</svg></g>`;
function bedHead(patch) {
  const name = esc(patch.name), y = patch.y + 21, end = patch.x + patch.width - 11, inConfig = lastState.paused_in_config.includes(patch.name), on = !patch.paused, kanduban = kandubanOf(patch.name)?.status === "open";
  const shift = inConfig ? 38 : 0, mode = patch.merge ? ` · ${t(`mode_${patch.merge}`)}` : "", dot = patch.merge ? 13 : 0;
  return `<g class="clickable bed-name" role="button" tabindex="0" data-settings-open="${name}" aria-label="${name}"><title>${esc(t("set_open_hint") + mode)}</title><rect x="${patch.x + 5}" y="${y - 15}" width="${wide(patch.name, NAME) + 19 + dot}" height="30" rx="9"/>${dot ? `<circle class="merge-dot ${patch.merge}" cx="${patch.x + 18}" cy="${y}" r="3.5"/>` : ""}<text class="patch-name" data-name="${name}" x="${patch.x + 14 + dot}" y="${y + 5.5}">${name}</text></g>
    ${disc(end - 77 + shift, y, `kanduban-mark${kanduban ? " open" : ""}`, kanduban ? "keeper" : "hive", `data-fly="kanduban:${name}" data-kanduban-for="${name}"`, `${t("open_kanduban")}: ${t("kanduban_hint")}`)}
    ${disc(end - 48 + shift, y, "", "settings", `data-settings-open="${name}"`, t("set_open_hint"))}
    ${inConfig ? "" : `<g class="clickable bed-switch${on ? " on" : ""}" role="switch" aria-checked="${on}" tabindex="0" data-pause="${name}" data-paused="${patch.paused}" data-for="${name}" aria-label="${name}"><title>${t(on ? "pause_project" : "resume_project")}</title><rect x="${end - 34}" y="${y - 19}" width="42" height="38" fill="transparent"/><rect class="track" x="${end - 30}" y="${y - 9}" width="30" height="18" rx="9"/><circle cx="${on !== rtl() ? end - 9 : end - 21}" cy="${y}" r="6.500"/></g>`}`;
}
// The foot is one box: used today at the right end in bold, the daily limit at the left end and dimmer, the bar between.
function bedFoot(patch) {
  const y = patch.y + patch.height - 20, x = patch.x + 8, width = patch.width - 16, off = patch.paused ? t("project_on_pause") : "", spent = patch.tokens;
  if (!spent && !off) return "";
  const iso = text => rtl() ? `\u2067${text}\u2069` : text, used = spent ? tokenText(spent.today) : "", limit = spent ? tokenText(spent.limit) : "";
  const part = spent ? Math.min(1, spent.today / spent.limit) : 0, limitWidth = spent ? wide(limit, "500 12.5px") + 10 : 0, from = x + 10 + limitWidth + (off ? wide(off, "600 12px") + 12 : 0), to = x + width - 20 - wide(used, "750 14.5px");
  const bar = Math.max(16, to - from), filled = Math.max(4, bar * part);
  const said = spent ? `${fillIn("tokens_today", {used: limitText(spent)})}\n${t("tokens_today_again")}` : off;
  return `<g class="bed-foot"><title>${esc(said)}</title><rect class="foot-box" x="${x}" y="${y - 12}" width="${width}" height="24" rx="9"/>${spent ? `<text class="foot-limit" x="${x + 10}" y="${y + 4.5}">${iso(limit)}</text>` : ""}${off ? `<text class="foot-off" x="${x + 10 + limitWidth}" y="${y + 4.5}">${iso(esc(off))}</text>` : ""}
    ${spent ? `<rect class="foot-bar" x="${from}" y="${y - 3}" width="${bar}" height="6" rx="3"/>${part ? `<rect class="foot-use${part >= 1 ? " over" : part > .8 ? " hot" : ""}" x="${to - filled}" y="${y - 3}" width="${filled}" height="6" rx="3"/>` : ""}<text class="foot-used${part >= 1 ? " over" : ""}" x="${x + width - 10}" y="${y + 5}">${iso(used)}</text>` : ""}</g>`;
}
// `size` is how large the plants stand: 1 is their size on a phone, and a bed keeps its name and foot at any size.
placePatches = function (projects, width, size = 1, least = 1) {
  const cell = CELL * size, need = p => Math.max(184, Math.ceil(wide(p.name, NAME)) + 139, Math.min(p.tasks.length * cell + 24, width - 2 * PAD));
  const wrap = most => {
    const rows = [[]];
    let x = 0;
    for (const p of projects) { const n = need(p); if (x && x + n > most) { rows.push([]); x = 0; } rows.at(-1).push(p); x += n + GAP; }
    return rows;
  };
  // As few rows as fit, or `least`, filled evenly: seven beds stand as four and three, never as six and a lonely one.
  let rows = wrap(width - 2 * PAD), y = FIRST;
  const count = Math.max(least, rows.length);
  for (let low = 0, high = width - 2 * PAD; high - low > 8;) { const half = (low + high) / 2, tried = wrap(half); if (tried.length > count) low = half; else { rows = tried; high = half; } }
  for (const row of rows) {
    const free = width - 2 * PAD - GAP * (row.length - 1), sum = row.reduce((all, p) => all + need(p), 0), stretch = free / sum;
    let at = PAD, tall = 0;
    for (const p of row) { p.width = need(p) * stretch; p.perRow = Math.max(1, Math.floor((p.width - 16) / cell)); p.x = rtl() ? width - at - p.width : at; p.y = y; tall = Math.max(tall, HEAD + FOOT + (Math.ceil(p.tasks.length / p.perRow) * rowTall(p, size) || BARE)); at += p.width + GAP; }
    for (const p of row) p.height = tall;
    y += tall + GAP;
  }
  return y;
};
// Every project is seen at once where the window allows it: of the ways to set the beds in rows, the one with the
// largest plants that ends inside the window, and with plants of the same size the one with the fewest rows.
const LARGEST = .85, SMALLEST = .65;
function fitPatches(projects, width, room) {
  let best = null;
  for (let least = 1; least <= Math.min(5, projects.length); least++) {
    let size = LARGEST;
    while (room && size > SMALLEST && placePatches(projects, width, size, least) > room) size -= .05;
    if (!best || size > best.size + .01) best = {size, least};
  }
  return {size: best.size, height: placePatches(projects, width, best.size, best.least)};
}
// The plants shrink, the number under each never does.
const rowTall = (patch, size) => (ROW + patch.lift) * size + NUMBER;
let finished = {done: [], days: null}, combAll = false;
// The tabs and today's use stand in the sky, and the sun or the moon in its middle, on a phone in the gap between them,
// or nowhere where that gap is too narrow for it.
function sunPlace(box) {
  if (box.clientWidth >= 640) return box.clientWidth / 2;
  const [tabs, total] = [".fieldtabs", ".total"].map(name => blocks.field.querySelector(name)?.getBoundingClientRect()), left = box.getBoundingClientRect().left;
  if (!tabs?.width || !total?.width) return 76;
  const from = Math.min(tabs.right, total.right), to = Math.max(tabs.left, total.left);
  return to - from < 36 ? -60 : Math.round((from + to) / 2 - left);
}
renderScene = function (state, queue) {
  if (tab !== "meadow" || !state) return;
  const box = $("scene"), width = Math.max(300, Math.round(box.clientWidth));
  const from = box.getBoundingClientRect().top + scrollY;
  const room = innerWidth <= 700 || editing ? 0 : Math.round(innerHeight - (from < innerHeight / 2 ? from : 96) - 12);
  const all = fields(state, queue), groups = {active: all.filter(p => !p.paused && p.tasks.some(item => item.column !== "Done")), off: all.filter(p => p.paused), all};
  renderFieldTabs(groups);
  const looking = state.bazras?.running || null, workers = state.workers || [];
  const key = JSON.stringify([blocks.field.querySelector(".total")?.textContent, Math.floor(Date.now() / 3600000), field, width, room, lang, root.dataset.mode, still(), state.stop_requested, !queue, all, state.paused_in_config, workers, looking, flights.open.map(f => [f.kind, f.project, f.status])]);
  if (key === sceneKey) return;
  sceneKey = key;
  const projects = (groups[field] || groups.active).sort((a, b) => b.tasks.filter(item => item.column !== "Done").length - a.tasks.filter(item => item.column !== "Done").length || rank(a.name) - rank(b.name));
  const done = projects.flatMap(patch => patch.tasks.filter(item => item.column === "Done").map(item => ({...item, project: patch.name})));
  const working = new Set(workers.map(w => w.task));
  for (const patch of projects) {
    const closed = patch.tasks.filter(item => item.column === "Done").length;
    patch.done = closed;
    const open = patch.tasks.filter(item => item.column !== "Done"), rest = open.filter(item => !working.has(item.task));
    rest.splice(Math.min(width < 560 ? 2 : 0, rest.length), 0, ...open.filter(item => working.has(item.task)));  // a bee is seen without scrolling
    patch.tasks = rest;
    patch.lift = rest.some(item => working.has(item.task)) ? BEE : 0;
  }
  const fit = projects.length ? fitPatches(projects, width, room) : {size: 1, height: Math.max(200, room)}, {size, height} = fit, spots = {}, pill = Math.min(42, CELL * size - 2);
  const beds = projects.map(patch => {
    const middle = patch.x + patch.width / 2, rows = Math.max(1, Math.ceil(patch.tasks.length / patch.perRow)), step = rowTall(patch, size), first = patch.y + HEAD + (38 + patch.lift) * size + (patch.height - HEAD - FOOT - rows * step) / 2;
    const flowers = patch.tasks.map((item, i) => {
      const row = Math.floor(i / patch.perRow), inRow = Math.min(patch.perRow, patch.tasks.length - row * patch.perRow);
      const x = middle + (i % patch.perRow - (inRow - 1) / 2) * CELL * size * (rtl() ? -1 : 1), y = first + row * step, busy = working.has(item.task);
      spots[item.task] = {x, y, item};
      return `<g class="clickable flower" role="button" tabindex="0" data-review="${esc(item.task)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size.toFixed(2)})"><title>${esc(taskTitle(item))}</title><rect x="-27" y="-40" width="54" height="112" fill="transparent"/>${OVERVIEW.task(item, i)}${busy ? `<rect class="busy-pill" x="${-pill / 2 / size}" y="${53 + 1 / size}" width="${pill / size}" height="${16 / size}" rx="${8 / size}"/>` : ""}<text class="flower-number${busy ? " busy" : ""}" y="${(53 + 13 / size).toFixed(1)}" style="font-size:${(12 / size).toFixed(2)}px">${numberOf(item.task)}</text></g>`;
    }).join("");
    const limit = patch.over ? `<title>${esc(`${t("over_limit")} · ${limitText(patch.over)}`)}</title>` : "";
    const empty = patch.tasks.length ? "" : `<text class="bed-empty" x="${middle}" y="${patch.y + (HEAD + patch.height - FOOT) / 2 + 4}">${patch.done ? fillIn("lay_patch_done", {n: num(patch.done)}) : t("lay_no_open_task")}</text>`;
    return `${OVERVIEW.plot(patch, limit)}<g class="${patch.paused ? "patch-off" : ""}">${flowers}${empty}</g>${bedHead(patch)}${bedFoot(patch)}`;
  }).join("");
  const bees = workers.map((worker, i) => spots[worker.task] ? `<g transform="translate(${spots[worker.task].x.toFixed(1)} ${spots[worker.task].y.toFixed(1)}) scale(${size.toFixed(2)})">${OVERVIEW.agent(worker, {...spots[worker.task], x: 0, y: 0}, null, i)}</g>` : "").join("") + OVERVIEW.inspector(looking, projects);
  const note = projects.length ? "" : `<text class="meadow-note" x="${width / 2}" y="${Math.max(130, height / 2)}">${t(queue ? "empty_meadow" : "reading_board")}</text>`;
  box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="${esc(PAGES.meadow())}" class="${state.stop_requested ? "paused" : ""}">${OVERVIEW.ground(width, height, sunPlace(box))}${beds}${bees}${note}</svg>`;
  if (state.stop_requested) box.firstElementChild.pauseAnimations();
  renderComb(done, queue?.done_days);
};

// ---- The honeycomb: true beehive cells, each column half a cell lower than the one before, the newest first, and a
// short line from each finished task to the one before it.
const RATIO = Math.sqrt(3) / 2;
const daysAgo = iso => Math.round((new Date(new Date().toDateString()) - new Date(new Date(iso).toDateString())) / 864e5);
// The time since a task finished, in minutes, then in hours for two days, then in days: "yesterday" could be 3 hours or 40.
const since = iso => { const m = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000)), h = Math.floor(m / 60);
  return m < 60 ? fillIn("lay_minutes_ago", {n: num(m)}) : h < 48 ? fillIn("lay_hours_ago", {n: num(h)}) : fillIn("lay_days_ago", {n: num(Math.floor(h / 24))}); };
renderComb = function (done, days) {
  finished = {done: [...done].sort((a, b) => (b.closed_at || "").localeCompare(a.closed_at || "")), days};
  drawComb();
};
function drawComb() {
  const box = $("comb"), {done, days} = finished;
  box.innerHTML = `<h2>${t("hive")}${days ? ` <span>${t("done_in_hive").replace("{count}", num(done.length)).replace("{days}", num(days))}</span>` : ""}</h2><div class="cells"></div>`;
  const cells = box.lastElementChild, width = Math.max(180, cells.clientWidth);
  if (!done.length) { cells.innerHTML = `<p class="muted">${t("lay_none_finished")}</p>`; return; }
  const gap = 4, across = gap * RATIO, least = width < 520 ? 76 : 74, n = Math.max(1, Math.floor((width - least) / (least * .75 + across)) + 1), w = Math.min(88, (width - (n - 1) * across) / (1 + .75 * (n - 1))), h = w * RATIO, most = (width < 520 ? 6 : 4) * n;
  const list = combAll ? done : done.slice(0, most);
  // The rows run back and forth, so a finished task always touches the one before it.
  const column = i => Math.floor(i / n) % 2 ? n - 1 - i % n : i % n;
  const centre = i => { const k = column(i), r = Math.floor(i / n); return [k * (w * .75 + across) + w / 2, r * (h + gap) + (k % 2 ? (h + gap) / 2 : 0) + h / 2]; };
  const flip = x => rtl() ? width - x : x, tall = Math.ceil(Math.max(...list.map((_, i) => centre(i)[1])) + h / 2);
  const lines = list.slice(1).map((_, i) => {
    const [a, b] = centre(i + 1), [c, d] = centre(i), far = Math.hypot(c - a, d - b), ux = (c - a) / far, uy = (d - b) / far, mx = (a + c) / 2, my = (b + d) / 2;
    const at = (along, aside = 0) => `${flip(mx + ux * along - uy * aside).toFixed(1)} ${(my + uy * along + ux * aside).toFixed(1)}`;
    return `<path${daysAgo(list[i].closed_at) ? ' class="old"' : ""} d="M${at(-5)}L${at(5)}M${at(2, -3)}L${at(5)}L${at(2, 3)}"/>`;
  }).join("");
  cells.style.height = `${tall}px`;
  cells.innerHTML = list.map((item, i) => {
    const [x, y] = centre(i), parts = item.project.split(/(?<=-)/), size = Math.min(10.5, 12 * (w - 12) / Math.max(...parts.map(part => wide(part, "600 12px"))));
    const said = `${item.title}\n${item.project} ${numberOf(item.task)}${item.closed_at ? ` · ${new Date(item.closed_at).toLocaleString(dateLocale(), {dateStyle: "medium", timeStyle: "short"})}` : ""}`;
    return `<button class="cell full${item.closed_at && daysAgo(item.closed_at) ? " old" : ""}" data-review="${esc(item.task)}" title="${esc(said)}" aria-label="${esc(said)}" style="width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;inset-inline-start:${(x - w / 2).toFixed(2)}px;top:${(y - h / 2).toFixed(2)}px"><b><bdi dir="ltr">#${num(Number(item.task.split("#")[1]))}</bdi></b><bdi style="font-size:${size.toFixed(1)}px">${parts.map(esc).join("<wbr>")}</bdi>${item.closed_at ? `<small class="ago">${since(item.closed_at)}</small>` : ""}</button>`;
  }).join("") + `<svg class="cell-lines" aria-hidden="true" width="${width}" height="${tall}">${lines}</svg>`;
  if (done.length > most) box.append(make(`<button class="btn wide" data-comb-all>${combAll ? t("show_less") : fillIn("lay_all_tasks", {n: num(done.length)})}</button>`));
}

renderLegend = function () {
  $("legend").innerHTML = OVERVIEW.legend();
  $("legend").lastElementChild.lastElementChild.insertAdjacentHTML("beforeend", [["hive", "", t("lay_kanduban_closed")], ["keeper", " open", t("lay_kanduban_open")], ["settings", "", t("lay_project_settings")]]
    .map(([name, kind, label]) => `<span><i class="legend-disc${kind}">${icon(name)}</i>${esc(label)}</span>`).join(""));
};

// ---- Didban and Zanbourdar: honey while open, with their own close.
headerFlight = function (flight, target) {
  const name = `${kindMark(target)}<span>${t(`h_${target}`)}</span>`, about = t(`hint_${target}`);
  if (flight?.status === "opening") return `<span class="session"><button class="btn busy" disabled title="${esc(about)}">${name}</button></span>`;
  if (flight?.status !== "open") return `<span class="session"><button data-fly="${esc(target)}" title="${esc(`${about}\n${t(`open_${target}`)}`)}">${name}</button></span>`;
  return `<span class="session open">${flight.url ? `<a href="${esc(flight.url)}" target="_blank" rel="noopener" title="${esc(`${about}\n${t("hint_flight_go")}`)}">${name}</a>` : `<button class="btn busy" disabled title="${esc(t("flight_no_link"))}">${name}</button>`}<button class="session-close" data-land="${esc(flight.key)}" title="${esc(t(`close_${target}`))}" aria-label="${esc(t(`close_${target}`))}">${icon("x")}</button></span>`;
};
const pageFlights = renderFlights;
renderFlights = function () {
  pageFlights();
  if (!lastState) return;
  renderScene(lastState, lastQueue);  // a bed shows whether its Kanduban is open
  if (tab === "projects") drawProjects();
  drawSessions();
  drawOpenSessions();
  if (open === "sessions") drawPop();
};

// ---- The projects as rows: on or off, what is open, today's tokens against the limit, its Kanduban and settings.
let projectFilter = "on";
const segments = (attr, chosen, list) => list.map(([value, label, count]) => `<button data-${attr}="${value}" aria-pressed="${value === chosen}">${esc(label)}<small>${num(count)}</small></button>`).join("");
const toggle = (p, attrs) => `<button class="switch-button" role="switch" aria-checked="${!p.paused}" aria-label="${esc(p.name)}" title="${t(p.paused ? "resume_project" : "pause_project")}" ${attrs}><i></i></button>`;
function drawProjects() {
  if (tab !== "projects" || !lastState) return;
  const all = fields(lastState, lastQueue).sort((a, b) => rank(a.name) - rank(b.name)), groups = {on: all.filter(p => !p.paused), off: all.filter(p => p.paused), all}, busy = new Set((lastState.workers || []).map(w => repoOf(w.task)));
  const mine = {};
  for (const entry of waits(lastState)) mine[entry.project] = (mine[entry.project] || 0) + 1;
  const row = p => {
    const open = p.tasks.filter(item => item.column !== "Done").length, yours = mine[p.name] || 0, spent = p.tokens, part = spent ? Math.min(100, 100 * spent.today / spent.limit) : 0, kanduban = kandubanOf(p.name)?.status === "open";
    const line = [open ? fillIn("lay_open_count", {n: num(open)}) : t("lay_no_open_task"), yours && fillIn("lay_yours_count", {n: num(yours)}), p.merge && t(`mode_${p.merge}`)].filter(Boolean).join(t("lay_comma"));
    return `<div class="project-row${p.paused ? " off" : ""}">${lastState.paused_in_config.includes(p.name) ? `<span class="switch-button none" title="${esc(t("paused_in_config_hint"))}"></span>` : toggle(p, `data-pause="${esc(p.name)}" data-paused="${p.paused}"`)}
      <button class="project-main" data-settings-open="${esc(p.name)}" title="${esc(t("set_open_hint"))}"><span><strong>${bdi(p.name)}${busy.has(p.name) ? OVERVIEW.picture("b_worker") : ""}</strong><small>${esc(line)}</small></span>
      ${spent ? `<span class="project-tokens" title="${esc(fillIn("tokens_today", {used: limitText(spent)}))}"><b class="${part >= 100 ? "over" : ""}">${esc(tokenText(spent.today))}</b><i class="line"><i class="${part >= 100 ? "over" : ""}" style="width:${part.toFixed(0)}%"></i></i><small>${esc(tokenText(spent.limit))}</small></span>` : "<span></span>"}</button>
      <button class="round-button${kanduban ? " open" : ""}" data-fly="kanduban:${esc(p.name)}" title="${esc(`${t("open_kanduban")}: ${t("kanduban_hint")}`)}" aria-label="${esc(t("open_kanduban"))}">${icon(kanduban ? "keeper" : "hive")}</button>
      <button class="round-button" data-settings-open="${esc(p.name)}" title="${esc(t("set_open_hint"))}" aria-label="${esc(t("set_open_hint"))}">${icon("settings")}</button></div>`;
  };
  const html = `<div class="page-tools"><div class="segments">${segments("project-filter", projectFilter, [["on", t("field_active"), groups.on.length], ["off", t("field_off"), groups.off.length], ["all", t("field_all"), groups.all.length]])}</div><button class="btn primary" data-add>${icon("plus")}${esc(t("add_project").replace(/^[+＋]\s*/, ""))}</button></div>
    <div class="card rows-card">${groups[projectFilter].map(row).join("") || `<div class="empty">${t("lay_no_project")}</div>`}</div>${projectFilter === "on" ? "" : archivedHtml(lastState)}`;
  if (projectsPanel.drawn !== html + root.dataset.mode) { projectsPanel.drawn = html + root.dataset.mode; projectsPanel.innerHTML = html; }
}

// ---- The tasks: one list, sorted by what each asks of the user, project by project.
const KINDS = {you: ["Your approval", "Needs info", "Needs split"], moving: ["Ready", "In progress", "In review", "Approved"], line: ["waiting", "Backlog", "Technical debt"], stopped: ["Stuck", "Blocked"], done: ["Done"]};
const kindOf = item => item.yours && item.column !== "Done" ? "you" : Object.keys(KINDS).find(kind => KINDS[kind].includes(item.column)) || "line";
let filter = read("kandu-garden-filter") || "all";
renderProjects = function () {
  if (!lastState) return;
  if (tab === "projects") return drawProjects();
  if (tab !== "work") return;
  const words = $("search").value.trim().toLowerCase().split(/\s+/).filter(Boolean), projects = fields(lastState, lastQueue).sort((a, b) => a.paused - b.paused || rank(a.name) - rank(b.name));
  const key = JSON.stringify([lang, words, projects, filter, root.dataset.mode]);
  if (key === listKey) return;
  listKey = key;
  const all = projects.flatMap(p => p.tasks), names = [["all", t("field_all")], ["you", t("lay_group_you")], ["moving", t("lay_group_moving")], ["line", t("lay_group_line")], ["stopped", t("lay_stopped")], ["done", tr("Done")]];
  const fits = item => filter === "all" ? item.column !== "Done" : kindOf(item) === filter;
  $("taskfilter").innerHTML = segments("filter", filter, names.map(([kind, label]) => [kind, label, all.filter(item => kind === "all" ? item.column !== "Done" : kindOf(item) === kind).length]));
  const row = item => `<button class="task-row" data-review="${esc(item.task)}"><i>${OVERVIEW.picture(OVERVIEW.shapeOf(item))}</i><span class="number">${numberOf(item.task)}</span><span class="task-title"><b dir="auto">${esc(item.title || item.task)}</b>${heldLines(item.mark, item.blockers).map(line => `<small dir="auto">${esc(line)}</small>`).join("")}</span>
    <span class="state is-${kindOf(item)}"><i></i>${esc(stateText(item))}</span></button>`;
  $("projects").innerHTML = projects.map(p => ({p, shown: p.tasks.filter(item => fits(item) && matches(p.name, item, words)).sort((a, b) => COLUMN_ORDER.indexOf(a.column) - COLUMN_ORDER.indexOf(b.column))})).filter(({shown}) => shown.length)
    .map(({p, shown}) => `<section class="card task-group${p.paused ? " off" : ""}"><header>${lastState.paused_in_config.includes(p.name) ? "" : toggle(p, `data-pause="${esc(p.name)}" data-paused="${p.paused}"`)}<button class="textlink project-name" data-settings-open="${esc(p.name)}" title="${esc(t("set_open_hint"))}">${bdi(p.name)}</button><small>${fillIn(shown.length === 1 ? "lay_task_one" : "lay_task_count", {n: num(shown.length)})}</small>${limitBadge(p.over)}</header>${shown.map(row).join("")}</section>`).join("")
    || `<div class="card empty">${t(words.length ? "no_match" : lastQueue ? "empty" : "reading_board")}</div>`;
};

// ---- The page's own steps, with this layout's parts added.
renderStats = drawFrame;
renderBees = () => {};
renderQueen = s => { $("asks").hidden = true; $("queenbox").hidden = true; };  // her questions are under the bell, her words in her own pop-up
const drawTitle = () => { bar.querySelector("h1").textContent = PAGES[tab]?.() || ""; };
const pageLanguage = applyLanguage;
applyLanguage = function () {
  if (editing) nameBlocks(); else placeBlocks();
  document.body.classList.add("worded");
  pageLanguage();
  drawTitle();
  for (const button of document.querySelectorAll(".rail [data-tab], .dock [data-tab]")) { const name = PAGES[button.dataset.tab](); button.querySelector("span").textContent = name; button.title = button.closest(".dock") ? "" : name; button.setAttribute("aria-label", name); }
  blocks.legend.querySelector("summary span").textContent = BLOCKS.legend();
  rail.querySelector(".edit-button").title = t("lay_edit_page");
  tools.querySelector('[data-open="menu"]').title = t("lay_kandu_actions");
  tools.querySelector('[data-open="menu"]').setAttribute("aria-label", t("lay_kandu_actions"));
  document.fonts?.load("700 15px Vazirmatn").then(() => { sceneKey = null; if (lastState) renderScene(lastState, lastQueue); });
  drawMode();
  drawEdit();
  drawUsage(); drawChart(); drawSessions(); drawLimits();
};
// ---- The note under the pointer. Each line, and each part of it between two dots, runs in its own direction, so a name
// or a number in the other script never turns a sentence round.
const writes = text => /[\u0590-\u08ff]/.test(text) && (rtl() || !/[a-z]/i.test(text)) ? "rtl" : "ltr";
const tipLines = text => text.split("\n").map(line => `<div dir="${writes(line)}">${line.split(" · ").map(part => `<bdi dir="${writes(part)}">${esc(part)}</bdi>`).join(' <i class="dot">·</i> ')}</div>`).join("");
const MARK_WORDS = {m_door: () => t("mark_door"), m_back: () => t("sent_back"), m_slice: () => t("mark_slice"), m_unsized: () => t("mark_unsized"), m_yours: () => t("waits_for_you"), m_ask: count => `${t("mark_questions")}: ${num(count)}`};
// A task's note: its state in its colour, its number, its title, why it stands still, and each sign under it in words.
function taskNote(item) {
  const id = OVERVIEW.shapeOf(item), status = item.mark?.status, held = heldLines(item.mark, item.blockers);
  const why = status?.state === "stuck" ? statusText(status) : "";
  return `<header><i>${OVERVIEW.picture(id)}</i><strong style="--c:${OVERVIEW.colour(id)}">${esc(stateText(item))}</strong><bdi dir="ltr">${esc(repoOf(item.task))} ${numberOf(item.task)}</bdi></header>
    <b dir="auto">${esc(item.title || item.task)}</b>${why ? `<p dir="${writes(why)}">${esc(why)}</p>` : ""}${held.map(line => `<p dir="${writes(line)}">${esc(line)}</p>`).join("")}
    ${item.column === "Done" ? (item.closed_at ? `<p>${esc(when(item.closed_at))}</p>` : "") : OVERVIEW.marksOf(item).map(([mark, count]) => `<span><i>${OVERVIEW.picture(mark)}</i>${esc(MARK_WORDS[mark](count))}</span>`).join("")}`;
}
function taskAt(node) {
  const id = node.closest("#scene, #comb") && node.dataset.review;
  if (!id) return null;
  if (node.closest("#comb")) { const item = finished.done.find(done => done.task === id); return item && {...item, column: "Done"}; }
  return fields(lastState, lastQueue).flatMap(patch => patch.tasks).find(item => item.task === id);
}
showTip = function (node) {
  const host = node.closest("dialog[open]") || document.body, item = taskAt(node);
  if (tip.parentNode !== host) host.append(tip);
  tip.className = item ? "tip tip-task" : "tip";
  tip.innerHTML = item ? taskNote(item) : tipLines(node.dataset.tip);
  tip.style.left = tip.style.top = "0";
  tip.hidden = false;
  const box = node.getBoundingClientRect(), own = tip.getBoundingClientRect(), below = box.bottom + 8 + own.height <= innerHeight;
  tip.style.top = `${below ? box.bottom + 8 : Math.max(6, box.top - 8 - own.height)}px`;
  tip.style.left = `${Math.min(Math.max(8, box.left + box.width / 2 - own.width / 2), root.clientWidth - own.width - 8)}px`;
};
const pageTab = showTab;
showTab = function (chosen) {
  if (open) setOpen(null);
  if (editing && chosen !== "meadow") { editing = false; drawEdit(); }
  pageTab(chosen);
  drawTitle();
  document.body.dataset.page = tab;
  scrollTo(0, 0);
};
const pageDraw = drawTab;
drawTab = function () { pageDraw(); if (tab === "projects") drawProjects(); if (tab === "sessions") drawSessions(); };
let totalAt = 0;
const pageShown = refreshShown;
refreshShown = async function () {
  await pageShown();
  if (tab === "sessions") await refreshDidban();
  if (tab !== "meadow") return;
  if (Date.now() - totalAt < 60000) return;
  totalAt = Date.now();
  get("/usage?range=today").then(usage => { blocks.field.querySelector(".total").innerHTML = fillIn("lay_today_tokens", {n: `<b>${esc(tokenLong(usage.total))}</b>`}); if (lastState) renderScene(lastState, lastQueue); }).catch(() => { totalAt = 0; });
};
const tokenLong = value => value < 1000 ? num(value) : value < 999500 ? fillIn("lay_thousand", {n: num(Math.round(value / 1000))}) : fillIn("lay_million", {n: num(Math.round(value / 1e5) / 10)});

// ---- Usage: the limits and the last two weeks, one range by project, role or model, then one day task by task.
// The whole page counts one way, what the limits count: tokens without cache reads. The full count is in the hover.
const counted = used => used.total - (used.cache_read || 0);
const SERIES = [
  ["s1", () => tr("worker"), roles => roles.worker], ["s2", () => tr("reviewer"), roles => roles.reviewer],
  ["s3", () => t("lay_queen_and_others"), roles => Object.entries(roles).filter(([role]) => !["worker", "reviewer", "didban", "flight"].includes(role)).reduce((sum, [, value]) => sum + value, 0)],
  ["s4", () => PAGES.sessions(), roles => (roles.didban || 0) + (roles.flight || 0)],
];
const cardHead = (title, side = "") => `<div class="card-head"><h2>${esc(title)}</h2>${side}</div>`;
const limitsCard = make('<div class="card pad limits-card"></div>'), chartCard = make('<div class="card pad chart-card"></div>');
const usageTop = make('<div class="usage-top"></div>');
usageTop.append(limitsCard, chartCard);
days.prepend(usageTop);
$("usagetotals").before(make('<div class="usage-sum"><strong></strong><div class="segments"></div></div>'));
$("byday").before($("day").closest(".toolbar"));
$("day").closest(".toolbar").prepend(make("<h2></h2>"));
const dayCard = make('<div class="card pad day-card"></div>');
$("byday").before(dayCard);
dayCard.append($("day").closest(".toolbar"), $("byday"));

function drawLimits() {
  if (!lastState) return;
  const row = (label, value, limit, text, of, over) => `<div class="gauge"><span>${esc(label)}</span><b class="${over ? "over" : ""}">${text}</b><i class="line"><i class="${over ? "over" : ""}" style="width:${Math.min(100, value || 0).toFixed(0)}%"></i>${limit < 100 ? `<em style="inset-inline-start:${limit}%"></em>` : ""}</i><small>${esc(of)}</small></div>`;
  const queen = lastState.queen;
  const html = cardHead(t("limits_title"), `<button class="btn small" data-open="claude" aria-expanded="false">${t("lay_change_limit")}</button>`)
    + windows(lastState).map(([, value, limit, , label]) => row(label, value, limit, dash(value) ? "—" : pct(value), fillIn("lay_limit_of", {n: pct(limit)}), !dash(value) && value >= limit)).join("")
    + (queen?.limit ? row(t("queen"), 100 * queen.today / queen.limit, 100, tokenLong(queen.today), fillIn("lay_of_today", {n: tokenLong(queen.limit)}), queen.today >= queen.limit) : "");
  if (limitsCard.drawn !== html) { limitsCard.drawn = html; limitsCard.innerHTML = html; }
}

const dayUse = new Map(), unfinished = new Set();  // a day that is over never changes, so it is read once; one read while it ran is read again
let chartDays = [];
async function loadChart(list) {
  const days = list.slice(-14);
  // A day that cannot be read now says so in its place, and is asked for again the next time.
  await Promise.all(days.map(async day => { const runs = day === days.at(-1); if (!dayUse.has(day) || runs || unfinished.has(day)) await get("/days/" + day).then(used => { dayUse.set(day, used); if (runs) unfinished.add(day); else unfinished.delete(day); }, () => {}); }));
  chartDays = days;
  drawChart();
}
// The months the days are in, each with how many of them: a day's number alone does not say which month it is.
const monthsOf = days => days.reduce((all, day) => { const name = new Date(day + "T12:00").toLocaleDateString(dateLocale(), {month: "long"}); if (all.at(-1)?.name === name) all.at(-1).days++; else all.push({name, days: 1}); return all; }, []);
function drawChart() {
  if (!chartDays.length) return;
  const rows = chartDays.map(day => {
    const roles = Object.fromEntries(Object.entries(dayUse.get(day)?.roles || {}).map(([role, used]) => [role, counted(used)])), parts = SERIES.map(([color, name, pick]) => [color, name(), pick(roles) || 0]);
    return {day, parts, total: parts.reduce((sum, part) => sum + part[2], 0)};
  });
  const top = Math.max(...rows.map(row => row.total), 1), unit = 10 ** Math.floor(Math.log10(top)), step = [.25, .5, 1, 2, 2.5].map(n => n * unit).find(n => top / n <= 4) || unit * 2.5, most = Math.ceil(top / step) * step;
  const lines = Array.from({length: Math.round(most / step) + 1}, (_, i) => i * step), date = (day, options) => new Date(day + "T12:00").toLocaleDateString(dateLocale(), options);
  const months = monthsOf(chartDays);
  const html = cardHead(t("lay_tokens_each_day")) + `<div class="chart" role="img" aria-label="${t("lay_tokens_each_day")}"><div class="chart-lines">${lines.reverse().map(value => `<span><small>${esc(value ? tokenShort(value) : num(0))}</small></span>`).join("")}</div>
    <div class="chart-days">${rows.map(row => `<div class="chart-day" tabindex="0" title="${esc([dayName(row.day), dayUse.has(row.day) ? `${t("total")}: ${tokenLong(row.total)}` : t("lay_day_unread"), ...row.parts.filter(part => part[2]).map(part => `${part[1]}: ${tokenLong(part[2])}`)].join("\n"))}"><span class="bars">${row.parts.filter(part => part[2]).reverse().map(part => `<i style="height:${(100 * part[2] / most).toFixed(2)}%; background:var(--${part[0]})"></i>`).join("")}</span><small>${esc(date(row.day, {day: "numeric"}))}</small></div>`).join("")}</div></div>
    <div class="chart-months" aria-hidden="true">${months.map(({name, days}) => `<span style="flex:${days}"><b>${esc(name)}</b></span>`).join("")}</div>
    <div class="keys">${SERIES.map(([color, name]) => `<span><i style="background:var(--${color})"></i>${esc(name())}</span>`).join("")}</div>`;
  if (chartCard.drawn !== html) { chartCard.drawn = html; chartCard.innerHTML = html; }
}

let usageBy = "project", usageNow = null;
const unfolded = new Set();
const outcome = word => word ? `<span class="pill ${word === "merged" ? "good" : /fail/.test(word) ? "bad" : "wait"}">${esc(tr(word))}</span>` : "";
refreshUsage = async function () {
  const range = $("usagerange").value, custom = range === "custom";
  $("usagedates").hidden = !custom;
  if (custom && !($("usagefrom").value && $("usageto").value)) return;
  usageNow = await get(`/usage?${custom ? `from=${$("usagefrom").value}&to=${$("usageto").value}` : `range=${range}`}`);
  drawUsage();
};
function drawUsage() {
  if (!usageNow) return;
  const usage = usageNow, named = part => Object.entries(part).map(([name, total]) => ({key: name, label: bdi(tr(name)), total}));
  const rows = (usageBy === "role" ? named(usage.roles) : usageBy === "model" ? named(usage.models) : [
    ...usage.projects.map(p => ({key: p.project, label: bdi(p.project), total: p.total, limit: p.limit, counted: p.counted, tasks: p.tasks})),
    ...(usage.kandu ? [{key: "·kandu", label: esc(t("kandu_itself")), hint: t("kandu_itself_hint"), total: usage.kandu}] : []),
    ...(usage.sessions ? [{key: "·sessions", label: esc(t("usage_sessions")), total: usage.sessions}] : []),
  ]).sort((a, b) => b.total - a.total), most = Math.max(1, ...rows.map(row => row.total));
  const sum = days.querySelector(".usage-sum");
  sum.querySelector("strong").innerHTML = `${esc(tokenLong(usage.total))} <small>${t("lay_tokens")}</small>`;
  sum.querySelector(".segments").innerHTML = [["project", t("project")], ["role", t("lay_role")], ["model", t("lay_model")]].map(([value, label]) => `<button data-usage-by="${value}" aria-pressed="${value === usageBy}">${esc(label)}</button>`).join("");
  $("usagetotals").hidden = true;
  $("usage").innerHTML = rows.map(row => {
    const can = row.tasks?.length, shown = can && unfolded.has(row.key), part = row.limit ? Math.round(100 * row.counted / row.limit) : null;
    return `<${can ? `button data-unfold="${esc(row.key)}" aria-expanded="${shown}"` : "div"} class="usage-row" title="${esc(`${row.hint ? row.hint + "\n" : ""}${num(row.total)}`)}"><span class="usage-name">${can ? icon("down") : "<i></i>"}<span>${row.label}</span></span><span class="usage-bar"><i style="width:${(100 * row.total / most).toFixed(1)}%"></i></span><b>${esc(tokenLong(row.total))}</b><small class="${part >= 100 ? "over" : ""}">${part === null ? "" : fillIn("lay_of_its_day", {n: pct(part)})}</small></${can ? "button" : "div"}>`
      + (shown ? `<div class="usage-tasks">${row.tasks.map(task => `<button data-review="${esc(task.task)}"><span>${numberOf(task.task)}</span>${outcome(task.outcome) || "<span></span>"}<b>${esc(tokenLong(task.total))}</b></button>`).join("")}</div>` : "");
  }).join("") || `<div class="empty">${t("no_usage")}</div>`;
}
refreshDays = async function () {
  drawLimits();
  refreshUsage().catch(() => {});
  dayCard.querySelector("h2").textContent = t("lay_one_day");
  const list = (await get("/days")).days, select = $("day"), chosen = select.value;
  select.innerHTML = list.slice().reverse().map(d => `<option value="${esc(d)}">${esc(dayName(d))}</option>`).join("");
  if (list.includes(chosen)) select.value = chosen;
  if (!list.length) { $("byday").innerHTML = `<div class="empty">${t("no_activity")}</div>`; return; }
  loadChart(list).catch(() => {});
  const day = await get("/days/" + select.value), ended = Object.fromEntries(day.finished.map(f => [f.task, f.outcome]));
  const spent = Object.entries(day.tasks).sort(([, a], [, b]) => counted(b) - counted(a)), most = Math.max(1, ...spent.map(([, used]) => counted(used)));
  $("byday").innerHTML = spent.map(([task, used]) => `<button class="usage-row day-row" data-review="${esc(task)}" title="${esc(num(used.total))}"><span class="usage-name"><span>${bdi(repoOf(task))} ${numberOf(task)}</span></span><span class="usage-bar"><i style="width:${(100 * counted(used) / most).toFixed(1)}%"></i></span><b>${esc(tokenLong(counted(used)))}</b>${outcome(ended[task]) || "<small></small>"}</button>`).join("")
    || `<div class="empty">${t("no_activity")}</div>`;
  const chips = part => Object.entries(part).sort(([, a], [, b]) => counted(b) - counted(a)).map(([name, used]) => `<span class="chip">${bdi(tr(name))} <b>${esc(tokenLong(counted(used)))}</b></span>`);
  $("daytotals").innerHTML = [`<span class="chip">${t("total")} <b>${esc(tokenLong(counted(day.total)))}</b></span>`, ...chips(day.roles), ...chips(day.models)].join("");
};

// ---- Sessions: the open ones and the two one can start on top, then the ended ones day by day.
const sessionStart = make('<div class="session-cards"></div>'), sessionPast = make('<div class="card pad session-past"></div>');
held.append($("didbansessions"), $("freeflights"));
sessionsPanel.append(sessionStart, sessionPast);
const PAST = 14;
let didbanPast = null, allPast = false, kandubanFor = "";
refreshDidban = async function () { didbanPast = (await get("/didban")).sessions; drawSessions(); };
const kindOfSession = s => s.kind && s.kind !== "flight" ? s.kind : s.task ? "flight" : s.project ? "kanduban" : "zanbourdar";
const sessionName = {didban: () => t("h_didban"), zanbourdar: () => t("h_zanbourdar"), kanduban: () => t("kanduban"), flight: () => t("lay_free_flight")};
function drawSessions() {
  if (tab !== "sessions") return;
  const aboutTask = s => s.task ? `<button class="textlink" data-review="${esc(s.task)}">${bdi(repoOf(s.task))} ${numberOf(s.task)}</button>` : s.project ? bdi(s.project) : "";
  const live = flight => flight?.status === "open" ? `<small class="live">${t("lay_open_since")} ${esc(when(flight.started))}</small>` : "";
  const card = (kind, flight, controls, about, more = "") => `<div class="card session-card${flight?.status === "open" ? " open" : ""}">${kindMark(kind)}<div><strong>${esc(sessionName[kind]())}</strong>${more ? ` <span>${more}</span>` : ""}<p>${esc(about)}</p>${live(flight)}</div><span class="actions">${controls}</span></div>`;
  const plain = text => text.replace(/^[^:]+:\s*/, "").replace(/^./, letter => letter.toUpperCase());
  const fixed = ["didban", "zanbourdar"].map(kind => { const flight = flights.open.find(f => f.kind === kind); return card(kind, flight, flightControls(flight, kind, t(`open_${kind}`)), plain(t(`hint_${kind}`))); });
  const others = flights.open.filter(f => !["didban", "zanbourdar"].includes(f.kind) && f.status !== "failed").map(f => { const kind = kindOfSession(f); return card(kind, f, flightControls(f, f.key, ""), kind === "kanduban" ? t("kanduban_hint") : t("open_flight"), aboutTask(f)); });
  const free = lastState ? fields(lastState, lastQueue).map(p => p.name).filter(name => !kandubanOf(name)) : [];
  if (!free.includes(kandubanFor)) kandubanFor = free[0] || "";
  const kanduban = kandubanFor ? card("kanduban", null, `<select data-kanduban aria-label="${t("project")}">${free.map(name => `<option${name === kandubanFor ? " selected" : ""}>${esc(name)}</option>`).join("")}</select><button class="btn" data-fly="kanduban:${esc(kandubanFor)}">${t("open_kanduban")}</button>`, t("kanduban_hint")) : "";
  const top = [...fixed, ...others, kanduban].join("");
  if (sessionStart.drawn !== top + root.dataset.mode && !sessionStart.contains(document.activeElement?.closest("select"))) { sessionStart.drawn = top + root.dataset.mode; sessionStart.innerHTML = top; }
  if (!didbanPast) return;
  const past = [...didbanPast.map(s => ({...s, kind: "didban"})), ...flights.flown].filter(s => s.started).sort((a, b) => a.started < b.started ? 1 : -1).map(s => ({...s, kind: kindOfSession(s), spent: s.tokens.input + s.tokens.output + s.tokens.cache_creation}));
  const list = allPast ? past : past.slice(0, PAST), most = Math.max(1, ...list.map(s => s.spent)), groups = [];
  for (const s of list) { const day = new Date(s.started).toDateString(); if (groups.at(-1)?.day === day) groups.at(-1).rows.push(s); else groups.push({day, rows: [s]}); }
  const part = (iso, options) => new Date(iso).toLocaleDateString(dateLocale(), options), heads = [t("lay_start"), t("session_title"), t("lay_result"), t("lay_length"), t("tokens")];
  const long = s => { const m = s.ended ? Math.max(1, Math.round((new Date(s.ended) - new Date(s.started)) / 6e4)) : 0; return !m ? "—" : m < 60 ? fillIn("lay_minutes", {n: num(m)}) : fillIn("lay_hours", {n: num(Math.round(m / 60))}); };
  const html = cardHead(t("lay_ended_sessions")) + (groups.map(({rows}) => `<section class="past-day"><h3><i class="day-cell">${esc(part(rows[0].started, {day: "numeric"}))}</i><span>${esc(part(rows[0].started, {month: "long"}))}${t("lay_comma")}${esc(part(rows[0].started, {weekday: "long"}))}</span><small>${fillIn(rows.length === 1 ? "lay_session_of_day" : "lay_sessions_of_day", {n: num(rows.length), tokens: tokenLong(rows.reduce((sum, s) => sum + s.spent, 0))})}</small></h3>
    <div class="past-row past-heads" aria-hidden="true">${heads.map(head => `<span>${esc(head)}</span>`).join("")}</div>${rows.map(s => { const did = didDuring(s.actions); return `<div class="past-row"><b>${esc(clock(s.started))}</b><span class="past-name">${kindMark(s.kind)}<span><strong>${esc(sessionName[s.kind]())}</strong><small dir="auto">${aboutTask(s)}${s.title ? ` ${esc(s.title)}` : ""}</small></span></span><span class="past-did">${did === "—" ? `<small>${t("lay_no_new_task")}</small>` : `<b class="${s.kind}">${esc(did)}</b>`}</span><span class="past-long">${long(s)}</span><span class="past-use" title="${esc(num(s.spent + s.tokens.cache_read))}"><b>${esc(tokenLong(s.spent))}</b><i class="line"><i class="${s.kind}" style="width:${Math.max(3, 100 * s.spent / most).toFixed(0)}%"></i></i></span></div>`; }).join("")}</section>`).join("") || `<div class="empty">${t("no_free_flights")}</div>`)
    + (past.length > PAST && !allPast ? `<button class="btn wide" data-all-past>${fillIn("lay_older_sessions", {n: num(past.length - PAST)})}</button>` : "");
  if (sessionPast.drawn !== html + root.dataset.mode) { sessionPast.drawn = html + root.dataset.mode; sessionPast.innerHTML = html; }
}

// ---- Health: Bazras project by project, one row each; the reports and what it found to watch open under the row.
const readLooks = new Set();
refreshBazras = async function (force = false) {
  const box = $("bazrasreports"), data = await get("/bazras"), key = JSON.stringify([lang, data]);
  if (!force && (key === refreshBazras.key || box.contains(document.activeElement))) return;  // keep what is being typed
  refreshBazras.key = key;
  const pill = look => look.all_well ? `<span class="pill good">${t("lay_healthy")}</span>` : look.findings ? `<span class="pill bad">${esc(t("bazras_findings").replace("{count}", num(look.findings)))}</span>` : `<span class="pill warn">${esc(t("bazras_not_checked"))}</span>`;
  const rows = data.projects.slice().sort((a, b) => b.enabled - a.enabled || (a.reports[0]?.all_well ?? true) - (b.reports[0]?.all_well ?? true)).map(p => {
    const name = esc(p.name), last = p.reports[0], shown = readLooks.has(p.name), off = p.paused_in_config || !p.enabled;
    const looks = shown ? p.reports.map(look => `<div class="look"><div class="look-head"><b>${esc(dayName(look.date))}</b>${pill(look)}</div>${look.all_well ? "" : `<pre class="report" dir="ltr">${esc(look.text)}</pre>`}</div>`).join("") : "";
    return `<div class="health-row"><label class="switch-label" title="${esc(t("bazras_on"))}"><input type="checkbox" data-inspect-on="${name}" data-was-on="${p.enabled}"${p.enabled ? " checked" : ""} aria-label="${esc(`${t("bazras_on")}: ${p.name}`)}"></label>
      <strong>${bdi(p.name)}</strong><span class="health-state">${p.paused_in_config ? `<small>${esc(t("project_on_pause"))}</small>` : off ? `<small>${esc(t("bazras_is_off"))}</small>` : last ? `${pill(last)}<span class="dots">${p.reports.map(look => `<i class="${look.all_well ? "" : look.findings ? "bad" : "warn"}" title="${esc(dayName(look.date))}"></i>`).join("")}</span>` : `<small>${esc(t("bazras_none_yet"))}</small>`}</span>
      <span class="actions">${last ? `<button class="btn small" data-read-looks="${name}" aria-expanded="${shown}">${t("lay_reports")}</button>` : ""}${last && !last.all_well ? `<button class="btn small" data-fly="didban" data-focus="${name}" title="${esc(t("bazras_take_hint"))}">${t("bazras_take")}</button>` : ""}${p.enabled ? `<button class="btn small" data-watch-find="${name}" title="${esc(t("bazras_find_again_hint"))}">${t("bazras_find_again")}</button>` : ""}</span>
      <span class="health-hour"><input type="time" step="60" value="${esc(p.at)}" data-inspect-at="${name}" data-was="${esc(p.at)}" aria-label="${esc(`${t("bazras_hour")}: ${p.name}`)}" title="${esc(t("bazras_hour"))}" dir="ltr"><button class="btn small primary" data-inspect="${name}" hidden>${t("save")}</button></span></div>${watchBox(p.name) || looks ? `<div class="health-more">${watchBox(p.name)}${looks}</div>` : ""}`;
  }).join("");
  box.innerHTML = `<div class="card pad">${cardHead(t("lay_inspector"))}<p class="muted">${esc(t("bazras_about"))}</p><div class="health-rows">${rows}</div></div>`;
};
document.addEventListener("change", e => {
  const on = e.target.closest?.("[data-inspect-on]"), at = e.target.closest?.("[data-inspect-at]"), row = e.target.closest?.(".health-row");
  if (on && row) row.querySelector("[data-inspect]").click();  // a switch acts at once
  if (at && row) row.querySelector("[data-inspect]").hidden = at.value === at.dataset.was || !row.querySelector("[data-inspect-on]").checked;
  if (e.target.matches?.("[data-kanduban]")) { kandubanFor = e.target.value; e.target.blur(); drawSessions(); }
});

// ---- Live activity: every line, or only one kind of it.
const ABOUT = {
  err: e => /fail|error|refused|stuck|held/.test(e.type), queen: e => /^queen|^decision$/.test(e.type),
  you: e => /^user_|^question_answered$|^project_(paused|resumed|added|removed)$|_changed$/.test(e.type) && e.type !== "phase_changed", work: e => Boolean(e.task),
};
const aboutOf = e => Object.keys(ABOUT).find(kind => ABOUT[kind](e)) || "self";
let liveKind = "all";
renderLive = function () {
  const kinds = [["all", t("field_all")], ["work", PAGES.work()], ["queen", t("queen")], ["you", t("lay_you")], ["err", t("lay_errors")], ["self", t("kandu_itself")]];
  const rows = live.filter(e => liveKind === "all" || aboutOf(e) === liveKind).map(e => {
    const more = [e.phase, e.decision, e.reason, e.outcome].filter(Boolean).map(tr).join(" · "), name = tr(e.type === "tests_failed" && e.stage === "review" ? "tests_failed_before_review" : e.type), tag = e.task ? "button" : "div";
    return `<${tag} class="live-row${aboutOf(e) === "err" ? " bad" : ""}"${e.task ? ` data-review="${esc(e.task)}"` : ""}><time>${esc(clock(e.ts))}</time><span><b>${esc(name)}</b>${more ? `<small dir="auto">${esc(more)}</small>` : ""}</span><em>${e.task ? `${bdi(repoOf(e.task))} ${numberOf(e.task)}` : e.project ? bdi(e.project) : ""}</em></${tag}>`;
  }).join("");
  $("live").innerHTML = `<div class="segments">${kinds.map(([kind, label]) => `<button data-live-kind="${kind}" aria-pressed="${kind === liveKind}">${esc(label)}</button>`).join("")}</div>${rows || `<div class="empty">${t("nothing_yet")}</div>`}`;
};

// ---- Settings: a short menu of sections, one of them open. Every field, its words and how it saves stay the page's own.
const settingsPanel = main.querySelector('[data-panel="settings"]'), settingsMenu = make('<nav class="settings-menu"></nav>'), settingsBox = make('<div class="settings-body"></div>');
settingsBox.append(...settingsPanel.children);
settingsPanel.append(settingsMenu, settingsBox);
const addCard = settingsBox.querySelector(".add-open");
addCard.append(make("<p class='muted'></p>"));
settingsBox.prepend(make("<h2 class='section-title'></h2>"));
const SECTION_ICONS = {pace: "clock", ins_group_look: "sun", ins_group_notify: "bell", ins_group_github: "out", ins_group_claude: "chip", ins_group_queen: "crown", ins_group_work: "work", ins_group_upstream: "restart", ins_group_mcp: "link", ins_group_memory: "gauge", ins_group_dashboard: "board", machines: "pc", projects: "projects"};
let section = read("kandu-garden-settings") || "ins_group_look";
const pageSettings = renderSettings;
renderSettings = function (s) { pageSettings(s); if (tab === "settings") drawSettings(); };
function drawSettings() {
  const groups = [...document.querySelectorAll("#installsettings .set-group")], names = INSTALL_GROUPS.map(([name]) => name);
  const sections = [...names.slice(0, 1), "pace", ...names.slice(1), "machines", "projects"].filter(name => !names.includes(name) || groups[names.indexOf(name)]);
  if (!sections.includes(section)) section = sections[0];
  const title = name => names.includes(name) ? t(name) : name === "pace" ? t("pace_title") : name === "machines" ? $("machinesettings").querySelector(".card-title")?.textContent.trim() || "" : PAGES.projects();
  const html = sections.map(name => `<button data-section="${name}" aria-pressed="${name === section}">${icon(SECTION_ICONS[name] || "settings")}<span>${esc(title(name))}</span></button>`).join("");
  if (settingsMenu.drawn !== html) { settingsMenu.drawn = html; settingsMenu.innerHTML = html; settingsMenu.querySelector('[aria-pressed="true"]')?.scrollIntoView({block: "nearest", inline: "center"}); }
  settingsBox.querySelector(".section-title").textContent = title(section);
  addCard.querySelector("p").textContent = t("add_why");
  groups.forEach((group, i) => { group.hidden = names[i] !== section; });
  $("installsettings").hidden = !names.includes(section);
  for (const [name, ids] of [["pace", ["pacesettings", "cleanmerged"]], ["machines", ["machinesettings", "runtmpsettings"]], ["projects", ["projectsettings"]]]) for (const id of ids) $(id).hidden = name !== section;
  addCard.hidden = section !== "projects";
}

document.addEventListener("click", e => {
  const near = name => e.target.closest?.(`[data-${name}]`), by = near("usage-by"), fold = near("unfold"), looks = near("read-looks"), kind = near("live-kind"), chosen = near("section");
  if (by) { usageBy = by.dataset.usageBy; drawUsage(); }
  if (fold) { const key = fold.dataset.unfold; if (!unfolded.delete(key)) unfolded.add(key); drawUsage(); }
  if (near("all-past")) { allPast = true; drawSessions(); }
  if (looks) { const name = looks.dataset.readLooks; if (!readLooks.delete(name)) readLooks.add(name); refreshBazras(true).catch(() => {}); }
  if (kind) { liveKind = kind.dataset.liveKind; renderLive(); }
  if (chosen) { section = chosen.dataset.section; keep("kandu-garden-settings", section); drawSettings(); }
});

// ---- Edit page: every part of the first page and of the rail gets its own small handles; the browser keeps the choice.
function drawEdit() {
  document.body.classList.toggle("editing", editing);
  placeBlocks();
  for (const old of document.querySelectorAll(".handles, .edit-bar")) old.remove();
  const label = editing ? t("lay_finish_editing") : t("lay_edit_page"), button = rail.querySelector(".edit-button");
  button.innerHTML = `${icon(editing ? "check" : "edit")}<span>${label}</span>`;
  button.classList.toggle("on", editing);
  button.title = label;
  if (editing) {
    if (tab !== "meadow") showTab("meadow");
    const handle = (name, act, sign, label) => `<button data-move="${name}:${act}" title="${esc(label)}" aria-label="${esc(label)}">${icon(sign)}</button>`;
    const hide = name => layout.hidden.includes(name) ? handle(name, "hide", "plus", t("lay_show")) : handle(name, "hide", "x", t("lay_hide"));
    const hint = t("lay_drag_hint");
    for (const place of PLACES) for (const name of layout[place]) {
      blocks[name].prepend(make(`<span class="handles"><button class="grip" data-grip="${name}" title="${esc(hint)}">${icon("grip")}<b>${esc(BLOCKS[name]())}</b></button>${handle(name, "up", "up", t("lay_up"))}${handle(name, "down", "dn", t("lay_down"))}${handle(name, "place", "beside", t("lay_next_column"))}${hide(name)}</span>`));
      blocks[name].classList.toggle("is-hidden", layout.hidden.includes(name));
      blocks[name].hidden = false;
    }
    for (const name of layout.nav) {
      const tabButton = tabs.querySelector(`[data-tab="${name}"]`);
      tabButton.classList.toggle("is-hidden", layout.hidden.includes(name));
      tabButton.title = `${PAGES[name]()}\n${hint}`;
      tabButton.after(make(`<span class="handles">${hide(name)}</span>`));
    }
    document.body.append(make(`<div class="edit-bar"><span>${t("lay_edit_hint")}</span><button class="btn" data-move="all:reset">${t("lay_as_at_first")}</button><button class="btn primary" data-edit>${t("lay_finish")}</button></div>`));
  } else {
    for (const element of document.querySelectorAll(".is-hidden")) element.classList.remove("is-hidden");
    for (const button of tabs.querySelectorAll(".tab")) button.title = PAGES[button.dataset.tab]();
  }
  sceneKey = null;
  if (lastState) renderScene(lastState, lastQueue);
}
// ---- Dragging, with a mouse, a finger or a pen: a part over the page, a page along the rail, and the line between the
// columns. The part in hand becomes a strip that says where it lands; the order is kept once it is let go.
const PLACES = ["top", "main", "side"];
let drag = null, dropped = false;
const keepLayout = () => keep(LAYOUT_KEY, JSON.stringify(layout));
const sideFor = x => { const at = columns.getBoundingClientRect(), width = Math.round((rtl() ? x - at.left : at.right - x) - 10); return width < 150 ? 0 : Math.min(640, Math.max(230, Math.min(width, Math.round(at.width * .55)))); };
const middleOf = at => at.top + at.height / 2;
function placeDrag() {
  const {element, x, y, page} = drag;
  if (drag.ghost) drag.ghost.style.transform = `translate(${Math.max(6, Math.min(innerWidth - drag.ghost.offsetWidth - 6, x + (rtl() ? -drag.ghost.offsetWidth - 14 : 14)))}px, ${y + 14}px)`;
  let into = tabs;
  if (!page) {
    const far = zone => { const at = zone.getBoundingClientRect(); return Math.hypot(Math.max(at.left - x, 0, x - at.right), Math.max(at.top - y, 0, y - at.bottom)); };
    into = Object.values(zones).reduce((best, zone) => far(zone) < far(best) ? zone : best);
  }
  const others = [...into.querySelectorAll(page ? ":scope > .tab" : ":scope > .block")].filter(other => other !== element), abreast = !page && getComputedStyle(into).gridTemplateColumns.split(" ").length > 1;
  const next = others.find(other => { const at = other.getBoundingClientRect(); return y < at.top || y <= at.bottom && (abreast ? (rtl() ? x > at.left + at.width / 2 : x < at.left + at.width / 2) : y < middleOf(at)); }) || null;
  const after = page ? element.nextElementSibling?.nextElementSibling || null : element.nextElementSibling;
  if (element.parentElement === into && after === next) return;
  const tail = page && element.nextElementSibling;
  into.insertBefore(element, next);
  if (tail) element.after(tail);
}
function startDrag() {
  drag.on = true;
  getSelection()?.removeAllRanges();
  document.body.classList.add(drag.line ? "lining" : "dragging");
  if (drag.line) return;
  drag.element.classList.add("in-hand");
  if (drag.page) return;
  const name = BLOCKS[drag.element.dataset.block]();
  drag.element.dataset.lands = fillIn("lay_lands_here", {name});
  document.body.append(drag.ghost = make(`<div class="drag-ghost">${esc(name)}</div>`));
  scrollBy(0, drag.element.getBoundingClientRect().top + 30 - drag.y);  // the others shrank: the strip comes back under the hand
  drag.scroll = setInterval(() => { const by = drag.y < 90 ? -11 : drag.y > innerHeight - 100 ? 11 : 0; if (by) { scrollBy(0, by); placeDrag(); } }, 16);
}
function endDrag(kept) {
  const {on, line: ofLine, element, ghost, scroll, width} = drag;
  drag = null;
  if (!on) return;
  clearInterval(scroll);
  ghost?.remove();
  document.body.classList.remove("dragging", "lining");
  dropped = true;
  setTimeout(() => { dropped = false; }, 60);  // the click that ends a drag presses nothing
  if (ofLine) { if (kept) { layout.width = width; keepLayout(); } shareWidth(layout.width); return; }
  element.classList.remove("in-hand");
  if (kept) {
    layout.nav = [...tabs.querySelectorAll(":scope > .tab")].map(button => button.dataset.tab).filter(name => START.nav.includes(name));
    for (const place of PLACES) layout[place] = [...zones[place].children].map(part => part.dataset.block).filter(Boolean);
    keepLayout();
  }
  drawEdit();
  if (element.dataset.block) element.scrollIntoView({block: "nearest"});
}
document.addEventListener("pointerdown", e => {
  if (e.button || drag) return;
  const near = selector => e.target.closest?.(selector), ofLine = near(".column-line");
  if (!ofLine && (!editing || near("[data-move]"))) return;
  const page = !ofLine && near(".rail .tabs .tab"), part = !ofLine && !page && (near(".handles") || e.pointerType === "mouse") && near(".block");
  if (!ofLine && !page && !part) return;
  if (ofLine) e.preventDefault();
  drag = {line: Boolean(ofLine), page: Boolean(page), element: ofLine || page || part, id: e.pointerId, from: [e.clientX, e.clientY], x: e.clientX, y: e.clientY, width: layout.width, on: false};
});
document.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.on) {
    if (Math.hypot(drag.x - drag.from[0], drag.y - drag.from[1]) < 6) return;
    try { root.setPointerCapture(drag.id); } catch {}
    startDrag();
  }
  if (drag.line) shareWidth(drag.width = sideFor(drag.x)); else placeDrag();
});
document.addEventListener("pointerup", e => { if (drag && e.pointerId === drag.id) endDrag(true); });
document.addEventListener("pointercancel", e => { if (drag && e.pointerId === drag.id) endDrag(false); });
document.addEventListener("dragstart", e => { if (editing) e.preventDefault(); });
document.addEventListener("click", e => {
  if (!dropped && !(editing && e.target.closest?.(".rail .tabs .tab"))) return;  // while editing, a page in the rail is moved, not opened
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
line.addEventListener("dblclick", () => { layout.width = layout.width ? 0 : SIDE; keepLayout(); shareWidth(layout.width); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && drag) { endDrag(false); return; }
  const way = {ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right"}[e.key];
  if (!way) return;
  if (e.target === line && (way === "left" || way === "right")) {
    e.preventDefault();
    const by = (way === "right") === rtl() ? 24 : -24, was = layout.width;
    layout.width = !was ? (by > 0 ? 230 : 0) : was + by < 230 ? 0 : Math.min(640, was + by);
    keepLayout(); shareWidth(layout.width);
    return;
  }
  const grip = editing && e.target.closest?.(".grip, .rail .tabs .tab");
  if (!grip) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const name = grip.dataset.grip || grip.dataset.tab;
  if (way === "up" || way === "down") moveBlock(`${name}:${way}`); else if (grip.dataset.grip) moveBlock(`${name}:place`);
  document.querySelector(grip.dataset.grip ? `[data-grip="${name}"]` : `.rail [data-tab="${name}"]`)?.focus();
}, true);
// ---- The sheets: a task, and a project's settings. Each says one thing once: first what holds the task and what to
// press, then the way it went, then the facts. The page still makes every button; this only gives each its place.
const tokenText = value => { const text = tokenShort(value).replace(/(\p{Nd})(\p{L})$/u, "$1\u202f$2"); return rtl() ? `\u2067${text}\u2069` : text; };  // the number, then its letter
const codes = text => esc(text).replace(/`([^`]+)`/g, '<code dir="ltr">$1</code>');
const parsed = html => { const box = document.createElement("template"); box.innerHTML = html; return box.content; };
const inner = element => element ? element.innerHTML.trim() : "";
const fold = (name, sign, label, hint, body, isOpen = false) => `<details class="fold" data-fold="${name}"${isOpen ? " open" : ""}><summary>${sign ? icon(sign) : ""}<span><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ""}</span>${icon("chev")}</summary><div class="fold-body">${body}</div></details>`;
const sheetHead = (over, title) => `<div class="sheet-head"><div class="sheet-who"><div class="muted">${over}</div><h2 dir="auto">${esc(title)}</h2></div>`;

// What the task needs now, as one sentence, its reason and its next step.
function taskNow(v, notes) {
  const column = v.item?.column, state = v.status?.state, said = v.status ? statusText(v.status) + (v.status.tries ? ` ${fillIn("status_tries", {this: num(v.status.tries.this), of: num(v.status.tries.of)})}` : "") : "";
  const steps = v.wait || v.status?.wait ? notes : [];
  if (v.worker) return {tone: "run", sign: "home", title: t("lay_bee_at_work"), text: esc(`${tr(v.worker.phase)}${v.worker.started ? ` · ${t("lay_since")} ${clock(v.worker.started)}` : ""}`), steps: []};
  if (v.question) return {tone: "ask", sign: "ask", title: t("kind_queen"), text: codes(v.question), steps: steps.slice(1)};
  if (v.item?.by_hand && column !== "Done") return {tone: "ask", sign: "hand", title: t(v.item.yours ? "by_hand_yours" : "by_hand"), text: esc(t("by_hand_what")), steps: [esc(t("by_hand_how")), esc(t("by_hand_done"))]};
  if (v.tone === "red" || ["stuck", "problem", "error"].includes(state)) return {tone: "bad", sign: "warn", title: v.status ? t(`state_${state}`) : v.state, text: esc(said || v.wait?.line || ""), steps};
  if (v.wait) return {tone: "ask", sign: "ask", title: v.state, text: esc(said || v.wait.line), steps: v.status?.wait ? steps : []};
  if (column === "Done") return {tone: "good", sign: "check", title: t("lay_is_done"), text: "", steps: []};
  if (column === "Technical debt") return {tone: "", sign: "clock", title: t("lay_set_aside"), text: t("lay_set_aside_why"), steps};
  if (["waiting", "Backlog", "Ready"].includes(column)) return {tone: "good", sign: "check", title: t("lay_its_turn"), text: state && state !== "fine" ? esc(said) : "", steps};
  return {tone: "good", sign: "check", title: v.state || t("task_sheet"), text: esc(said), steps};
}

// The way the task went: each phase it walked, when, how long and what came of it; where it stands; and what is left.
const PHASE_SIGNS = [[/^sizing/, "ruler"], [/^implement/, "home"], [/^review/, "search"], [/^(fix|update|rework)/, "edit"], [/^merge/, "merge"], [/^deploy/, "out"], [/check$/, "bazras"], [/^queen/, "crown"]];
const signOf = phase => PHASE_SIGNS.find(([like]) => like.test(phase))?.[1] || "clock";
function taskWay(v, now) {
  const way = [], last = () => way.at(-1), minutes = ms => fillIn("so_far_min", {n: num(Math.max(1, Math.round(ms / 60000)))});
  for (const e of v.info?.steps || []) {
    if (e.type === "task_sized") way.push({sign: "ruler", title: t("lay_sized"), at: e.ts, notes: [e.size && tr(e.size)]});
    if (e.type === "phase_changed" && e.phase) way.push({sign: signOf(e.phase), title: tr(e.phase), at: e.ts, notes: [], phase: true});
    if (e.type === "queen_decided" && e.action === "ask_user") way.push({sign: "ask", title: t("kind_queen"), at: e.ts, notes: []});
    if (!last()?.phase) continue;
    if (e.type === "run_finished" && e.duration_ms) last().notes.push(minutes(e.duration_ms));
    if (typeof e.blockers === "number") { last().notes.push(fillIn("step_blockers", {n: num(e.blockers)})); if (e.blockers) last().back = true; }
  }
  if (!way.some(step => step.phase)) way.push(...v.phases.filter(p => p.at === "done").map(p => ({sign: signOf(p.name), title: p.label, notes: []})));
  const walking = v.phases.find(p => p.at === "now"), done = v.item?.column === "Done", left = v.item?.by_hand ? [] : v.phases.filter(p => p.at === "next").map(p => p.label);
  if (now.tone === "ask" || now.tone === "bad") way.push({sign: now.sign, title: now.tone === "bad" ? v.state || now.title : v.item?.by_hand ? t("lay_now_yours") : t("waits_for_you"), notes: [], here: now.tone});
  else if (walking && last()?.phase && last().title === walking.label) last().here = "ask";
  else if (walking) way.push({sign: signOf(walking.name), title: walking.label, notes: [], here: "ask"});
  const step = s => `<li class="${s.here ? `here is-${s.here}` : s.back ? "back" : ""}"><i>${icon(s.sign)}</i><div><b>${esc(s.title)}</b>${s.notes.filter(Boolean).length ? `<small>${esc(s.notes.filter(Boolean).join(" · "))}</small>` : ""}</div>${s.at ? `<time>${esc(when(s.at))}</time>` : ""}</li>`;
  const early = way.length > 7 ? way.splice(0, way.length - 6) : [];
  if (!way.length && !left.length) return "";
  return `<section class="way"><h3>${t("lay_way")}</h3>${early.length ? `<details><summary>${icon("down")}${fillIn("lay_earlier_steps", {n: num(early.length)})}</summary><ol>${early.map(step).join("")}</ol></details>` : ""}<ol>${way.map(step).join("")}
    ${left.length && !done ? `<li class="left"><i></i><div><b>${t("lay_left")}</b><small>${esc(left.join(t("lay_comma")))}</small></div></li>` : ""}</ol></section>`;
}

const pageFoot = sheetFoot, pageBody = sheetBody;
sheetBody = function (v) {
  const foot = parsed(pageFoot(v)), mark = v.item?.mark || {}, body = v.info?.issue?.body || "";
  const github = v.links.pr || v.links.issue, notes = [...foot.querySelectorAll(".sheet-note > div")].map(line => line.innerHTML), actions = foot.querySelector(".actions");
  for (const link of actions.querySelectorAll(":scope > a.btn")) if (link.getAttribute("href") === github) link.remove();
  for (const said of actions.querySelectorAll(":scope > p")) { notes.push(said.innerHTML); said.remove(); }
  const now = taskNow(v, notes), press = inner(actions), proposal = v.proposal;
  // The page's own drawing of the parts this layout keeps as they are: the slices a split proposes, and its new criteria.
  const boxes = proposal ? inner(parsed(pageBody({...v, question: null, what: "", status: null, steps: [], phases: [], item: v.item && {...v.item, by_hand: false}, review: null})).querySelector(".sheet-box")) : "";
  const fact = (label, html) => html ? `<div><dt>${esc(label)}</dt><dd>${html}</dd></div>` : "";
  const others = [mark.sent_back && t("mark_sent_back"), mark.slice && t("mark_slice"), mark.questions && fillIn(mark.questions === 1 ? "mark_question" : "mark_questions", {n: num(mark.questions)})].filter(Boolean);
  const counted = v.info?.cost ? v.info.cost.total.total - v.info.cost.total.cache_read : 0, r = v.review;
  const said = v.status && v.status.state !== "fine" ? statusText(v.status) : "";  // said here only where the card above says something else
  const lines = [now.text.includes(esc(said)) ? "" : said, ...(r ? heldLines({waited: r.waited}, r.blockers) : heldLines(mark, v.item?.blockers)), ...keptLines(r?.kept), v.status?.cleaned && `${t("cleaned_folder")}: ${tr(v.status.cleaned)}`].filter(Boolean);
  const criteria = v.item?.criteria || body.match(/^##\s*(?:Acceptance )?criteria\s*\n([\s\S]*?)(?=\n##\s|$)/im)?.[1].trim() || "", goal = v.what || v.item?.goal || "", many = (criteria.match(/^\s*[-*] /gm) || []).length;
  const steps = v.steps.map((step, i) => `<div class="step${i === v.steps.length - 1 ? " last" : ""}"><i class="hex"></i><div><div class="step-head"><b dir="auto">${esc(step.title)}</b><time>${esc(step.time)}</time></div>${step.text ? `<div class="step-text" dir="auto">${esc(step.text)}</div>` : ""}</div></div>`).join("");
  const out = (url, label) => url ? `<a class="link-out" href="${esc(url)}" target="_blank" rel="noopener">${icon("out")}${esc(label)}</a>` : "";
  return `${sheetHead(`${bdi(v.project)} ${v.number}`, v.title)}<button class="sheet-close" data-close-sheet aria-label="${esc(t("close"))}">${icon("x")}</button></div>
    <div class="now is-${now.tone || "calm"}">${icon(now.sign)}<div><strong>${esc(now.title)}</strong>${now.text ? `<p dir="auto">${now.text}</p>` : ""}${now.steps.map(line => `<p class="now-step">${icon("chev")}<span dir="auto">${line}</span></p>`).join("")}${press ? `<div class="actions">${press}</div>` : ""}</div></div>
    ${boxes ? `<div class="sheet-box">${boxes}</div>` : ""}${taskWay(v, now)}
    <dl class="facts">${fact(t("lay_state"), v.state ? `<span class="mark is-${now.tone || "calm"}"><i></i>${esc(v.state)}</span>` : "")}<div${!r?.pr && (v.item?.by_hand || v.item?.column === "Done") ? " hidden" : ""}><dt>PR</dt><dd class="sheet-state"></dd></div>
    ${fact(t("lay_size"), mark.size ? esc(tr(mark.size)) : "")}${fact(t("lay_undo"), mark.door ? esc(tr(mark.door)) : "")}${fact(t("lay_also"), esc(others.join(t("lay_comma"))))}
    ${v.item?.column === "Done" && v.info?.cost ? fact(t("cost_tokens"), esc(tokenText(counted))) + fact(t("lay_outcome"), v.info.outcome ? esc(tr(v.info.outcome)) : "") : ""}</dl>
    ${lines.map(line => `<p class="muted small" dir="auto">${esc(line)}</p>`).join("")}
    <div class="sheet-links">${out(v.links.issue, t("lay_task_on_github"))}${out(v.links.pr, t("lay_its_pr"))}${v.links.run ? `<button class="link-out" data-run="${esc(v.links.run)}">${icon("eye")}${t("task_run_log")}</button>` : ""}</div>
    ${v.item?.by_hand ? "" : `<div class="actions"><span id="taskflight" class="flightbox">${flightControls(flights.open.find(f => f.task === v.task), v.task, t("open_flight"))}</span></div>`}
    ${r?.rounds?.length ? `<div class="rounds">${r.rounds.slice().reverse().map((round, i) => roundBox(round, i === 0)).join("")}</div>` : ""}
    <div class="folds">${goal || criteria ? fold("goal", "", t("lay_goal"), many ? fillIn("lay_criteria_count", {n: num(many)}) : "", `<div class="slice-body" dir="auto">${codes(goal)}</div>${criteria ? `<div class="slice-body" dir="auto">${codes(criteria)}</div>` : ""}`, foldsOpen.has("goal")) : ""}
    <div class="sheet-section">${fold("story", "", t("lay_story"), v.steps.length ? fillIn("lay_steps_count", {n: num(v.steps.length)}) : "", `<div class="steps">${steps || `<div class="muted">${t("no_steps")}</div>`}</div>`, foldsOpen.has("story"))}</div></div>`;
};
sheetFoot = () => '<div class="actions"></div>';  // its buttons stand beside what they answer

// A fold keeps its state while the sheet draws itself again, and starts shut in the next one.
const foldsOpen = new Set();
document.addEventListener("toggle", e => { const name = e.target.dataset?.fold; if (name) foldsOpen[e.target.open ? "add" : "delete"](name); }, true);
for (const id of ["sheet", "setsheet"]) $(id).addEventListener("close", () => foldsOpen.clear());

// A project's settings: what is changed often stays in sight, the rest folds by subject.
const pageSettingsBody = settingsBody;
const GROUP_SIGNS = {set_group_place: "pc", set_group_merge: "merge", set_group_queen: "crown", set_group_models: "chip", set_group_rules: "shield", set_group_bazras: "bazras", set_group_run: "tests"};
settingsBody = function (row, edit) {
  const page = parsed(pageSettingsBody(row, edit)), refused = page.querySelector(".set-refused"), groups = [...page.querySelectorAll(".set-group")], named = groups.filter(group => group.querySelector(":scope > h3") && !group.querySelector("#setkanduban"));
  const about = groups.filter(group => !group.querySelector(":scope > h3")), danger = page.querySelector(".set-danger"), spent = fields(lastState, lastQueue).find(p => p.name === row.name)?.tokens;
  const run = page.querySelector('[data-draft="paused"]'), wrong = key => edit.refused.some(r => r.setting === key);
  if (run) run.closest(".set-field").outerHTML = `<div class="set-field"><div class="set-label"><span>${t("set_run_label")}</span><small>${esc(row.paused_in_config ? t("paused_in_config_hint") : t(edit.now.paused ? "project_on_pause" : "set_running"))}</small></div><button type="button" class="flip" role="switch" aria-checked="${!edit.now.paused}" data-draft="paused" aria-label="${esc(t("set_run_label"))}"><i></i></button></div>`;
  const labels = group => [...group.querySelectorAll(".set-label > span:first-child")].map(label => label.textContent), first = named.shift();
  const said = group => { const all = labels(group); return all.slice(0, 3).join(t("lay_comma")) + (all.length > 3 ? "…" : ""); };
  first.querySelector("h3").remove();
  const keyed = SETTING_GROUPS.slice(1), folds = named.map((group, i) => {
    const [head, keys] = keyed[i] || ["", []], title = group.querySelector("h3").textContent;
    group.querySelector("h3").remove();
    return fold(head, GROUP_SIGNS[head] || "settings", title, said(group), inner(group), foldsOpen.has(head) || keys.some(wrong));
  });
  const talk = kandubanOf(row.name)?.status === "open";
  return `${sheetHead(t("tab_settings"), row.name)}<button type="button" class="sheet-close" data-set-cancel aria-label="${esc(t("close"))}">${icon("x")}</button></div>${refused ? refused.outerHTML : ""}
    <div class="keeper${talk ? " open" : ""}"><i>${icon(talk ? "keeper" : "hive")}</i><div><strong>${t("kanduban")}</strong><small>${t("lay_kanduban_why")}</small></div><div class="actions" id="setkanduban">${kandubanControls(row.name)}</div></div>
    <section class="set-group often">${spent ? `<div class="set-field"><div class="set-label"><span>${t("lay_tokens_today")}</span></div><span class="spent"><i class="line"><i style="width:${Math.min(100, 100 * spent.today / spent.limit).toFixed(0)}%"></i></i><b>${esc(tokenText(spent.today))}</b><small>/ ${esc(tokenText(spent.limit))}</small></span></div>` : ""}${inner(first)}</section>
    <div class="folds boxed">${folds.join("")}${fold("about", "work", t("lay_project_itself"), about.flatMap(labels).join(t("lay_comma")), about.map(inner).join(""), foldsOpen.has("about") || wrong("name"))}
    ${danger ? fold("danger", "warn", danger.querySelector("h3").textContent, t("lay_archive_remove"), inner(danger).replace(/<h3>.*?<\/h3>/, ""), foldsOpen.has("danger")) : ""}</div>`;
};

// The meadow over the whole page, or beside the side column.
function widenField() {
  const from = layout.top.includes("field") ? "top" : ["main", "side"].find(place => layout[place].includes("field")), to = from === "top" ? "main" : "top";
  layout[from] = layout[from].filter(name => name !== "field");
  layout[to].unshift("field");
  keep(LAYOUT_KEY, JSON.stringify(layout));
  placeBlocks();
  sceneKey = null;
  if (lastState) renderScene(lastState, lastQueue);
}
function moveBlock(what) {
  const [name, act] = what.split(":"), place = ["nav", ...PLACES].find(p => layout[p].includes(name)), list = layout[place], at = list?.indexOf(name);
  if (act === "reset") layout = structuredClone(START);
  if (act === "hide") layout.hidden = layout.hidden.includes(name) ? layout.hidden.filter(other => other !== name) : [...layout.hidden, name];
  if (act === "up" && at > 0) [list[at - 1], list[at]] = [list[at], list[at - 1]];
  if (act === "down" && at < list.length - 1) [list[at + 1], list[at]] = [list[at], list[at + 1]];
  if (act === "place") { list.splice(at, 1); layout[PLACES[(PLACES.indexOf(place) + 1) % 3]].push(name); }
  keep(LAYOUT_KEY, JSON.stringify(layout));
  drawEdit();
}
})();
