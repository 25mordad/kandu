// The Garden theme's overview picture: a bed for each project, a flower for each task, a bee for each agent at work and
// the queen on her hive. It draws through the interface the Hive theme's overview.js describes. Every colour is computed
// from one base hue and seven families of meaning, so day and night, and every drawing, belong together. `page.js`
// lays the drawings out; this file only draws them.
//
// The theme opens dark; the page's own choice of day is kept in the browser and set here, before anything is drawn.
const GARDEN_MODE_KEY = "kandu-garden-mode";
try {
  document.documentElement.dataset.mode = localStorage.getItem(GARDEN_MODE_KEY) === "light" ? "light" : "dark";
} catch {
  document.documentElement.dataset.mode = "dark";
}

const OVERVIEW = (() => {
  const PALETTE = {
    turn: 26,
    leaf: [159, 0.768, 0.163],
    families: {
      wait: [269, 0.732, 0.042],
      go: [346, 0.768, 0.163],
      work: [260, 0.609, 0.204],
      you: [63, 0.79, 0.153],
      bad: [17, 0.64, 0.215],
      done: [89, 0.874, 0.19],
      queen: [93, 0.872, 0.18],
      debt: [140, 0.44, 0.115],
    },
  };
  const HUE = 82;
  const lin2s = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055),
    s2lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const rawLin = (L, C, H) => {
    const a = C * Math.cos((H * Math.PI) / 180),
      b = C * Math.sin((H * Math.PI) / 180),
      l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  };
  const okIn = r => r.every(v => v >= -0.0005 && v <= 1.0005);

  // Keeps lightness and hue; lowers vividness only as far as the screen needs.
  const lch = (L, C, H) => {
    let r = rawLin(L, C, H);
    if (!okIn(r)) {
      let a = 0,
        b = C;
      for (let i = 0; i < 14; i++) {
        const m = (a + b) / 2;
        okIn(rawLin(L, m, H)) ? (a = m) : (b = m);
      }
      r = rawLin(L, a, H);
    }
    return (
      "#" +
      r
        .map(v =>
          Math.round(255 * Math.max(0, Math.min(1, lin2s(Math.max(0, v)))))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  };
  const hexLin = h => [1, 3, 5].map(i => s2lin(parseInt(h.slice(i, i + 2), 16) / 255));
  const lum = h => {
    const [r, g, b] = hexLin(h);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const x = lum(a),
      y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const shape = (group, family, own) => ({group, family, form: "full", petal: "hex", n: 5, sign: "none", extra: "none", tool: "none", wing: "open", ...own});
  const SHAPES = {
    stuck: shape("task", "bad", {form: "droop", sign: "bang", extra: "fall"}),
    yours: shape("task", "you", {form: "double", petal: "kite", n: 8, sign: "bang"}),
    approved: shape("task", "go", {n: 8, sign: "tick"}),
    info: shape("task", "you", {sign: "ask", extra: "gap"}),
    split: shape("task", "you", {form: "twin", sign: "cut"}),
    review: shape("task", "work", {sign: "eye"}),
    progress: shape("task", "work", {form: "half", sign: "dots"}),
    ready: shape("task", "go", {form: "bud", sign: "play"}),
    waiting: shape("task", "wait", {form: "bud", sign: "glass"}),
    blocked: shape("task", "bad", {form: "half", sign: "cross", extra: "bar"}),
    backlog: shape("task", "wait", {form: "seed", sign: "crown"}),
    debt: shape("task", "debt", {form: "grass", sign: "wrench"}),
    hand: shape("task", "you", {petal: "block", sign: "hand"}),
    done: shape("task", "done", {form: "cell", sign: "tick"}),
    m_door: shape("mark", "wait", {sign: "lock"}),
    m_back: shape("mark", "work", {sign: "back"}),
    m_slice: shape("mark", "work", {sign: "slice"}),
    m_unsized: shape("mark", "wait", {sign: "ruler"}),
    m_ask: shape("mark", "you", {sign: "three"}),
    m_yours: shape("mark", "you", {sign: "person"}),
    b_queen: shape("bee", "queen", {tool: "crown"}),
    b_worker: shape("bee", "done", {}),
    b_reviewer: shape("bee", "go", {tool: "lens"}),
    b_scout: shape("bee", "work", {tool: "flag", wing: "thin"}),
    b_splitter: shape("bee", "debt", {tool: "ruler"}),
    b_inspector: shape("bee", "bad", {tool: "board"}),
    hive_on: shape("hive", "queen", {}),
    hive_off: shape("hive", "queen", {wing: "fold"}),
  };
  const sat = (x, a, b) => Math.min(b, Math.max(a, x));
  // The page's greys carry a trace of one hue; the brand colour is its clean form.
  const base = dark => {
    const grey = (l, c) => lch(l, c, HUE);
    return dark ? {dark, card: grey(0.215, 0.01), ink: grey(0.965, 0.006)} : {dark, card: "#ffffff", ink: grey(0.215, 0.018)};
  };
  // The tones one family needs, from its one colour.
  function coat(family, page) {
    let [h, l, c] = PALETTE.families[family];
    const turn = PALETTE.turn,
      dark = page.dark;
    if (dark && l < 0.56) l += 0.12;
    const up = h >= 70 && h < 110 ? 4 / turn : h >= 0 && h < 70 ? 1 : -1;
    return {
      main: lch(l, c, h),
      // The queen's yellow stays full at its light end too; every other family's goes softer.
      lite: family === "queen" ? lch(l + 0.035, c * 1.04, h + 8) : lch(sat(l + (1 - l) * 0.42, 0, 0.955), c * 0.72, h + turn * up),
      low: lch(l * 0.88, c, h - turn * 0.5 * up),
      half: dark ? lch(l * 0.8, c * 0.66, h) : lch(sat(l + (1 - l) * 0.46, 0, 0.93), c * 0.52, h),
      deep: lch(sat(l - 0.3, 0.33, 0.44), sat(c * 0.72, 0.02, 0.12), h),
      dark,
    };
  }
  const leafOf = page => {
    const [h, , c] = PALETTE.leaf;
    return {a: lch(page.dark ? 0.66 : 0.72, c * 0.72, h - 12), b: lch(page.dark ? 0.5 : 0.56, c * 0.72, h - 4)};
  };
  let uid = 0;
  const grad = (id, a, b, o = 1, o2 = o) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}" stop-opacity="${o}"/><stop offset="1" stop-color="${b}" stop-opacity="${o2}"/></linearGradient>`;
  // Signs: one 24 grid, one stroke, round ends.
  const SG = {
    crown: ["", "M4.500 17.500V8.500l4 3.300L12 6.200l3.500 5.600 4-3.300v9z"],
    play: ["", "M8.500 6v12l10-6z"],
    dots: ["M5.500 12h.01M12 12h.01M18.500 12h.01", 0, 4.4],
    eye: ["M2.800 12S6.200 6 12 6s9.200 6 9.200 6-3.400 6-9.200 6-9.200-6-9.200-6zM12 12h.01", 0, 2.6],
    ask: ["M15.800 9.200a3.800 3.800 0 1 0-5.500 3.400c1.300.7 1.700 1.400 1.700 2.400M12 19h.01", 0, 2.8],
    bang: ["M12 5v8.500M12 18.800h.01", 0, 3.4],
    tick: ["M5.500 12.600l4.300 4.200 8.700-9.300", 0, 3.2],
    hand: [
      "M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.500V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.800 0-4.500-.9-6-2.300l-3.600-3.600a2 2 0 0 1 2.800-2.900L7 15",
      0,
      2.4,
    ],
    glass: ["M6 3.500h12M6 20.500h12M8 3.500v3.700L12 12l4-4.800V3.500M8 20.500v-3.700L12 12l4 4.800v3.700", 0, 2.5],
    cross: ["M7 7l10 10M17 7L7 17", 0, 3.2],
    cut: ["M8.500 7l-5 5 5 5M15.500 7l5 5-5 5", 0, 3],
    lock: ["M8 11V8a4 4 0 0 1 8 0v3", "M6.500 11.500h11v7.500h-11z"],
    back: ["M9 14.500L4 9.500l5-5M4.500 9.500H15a5 5 0 0 1 0 10h-3.500", 0, 2.8],
    slice: ["M4 4h16v16H4zM4 12h8M12 20v-8", "M12.500 4.500h7v7h-7z", 2.6],
    wrench: ["M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.770-3.770a6 6 0 0 1-7.940 7.940l-6.910 6.910a2.120 2.120 0 0 1-3-3l6.910-6.910a6 6 0 0 1 7.940-7.940z", 0, 2.6],
    person: ["M5 20c.500-4 3.200-6 7-6s6.500 2 7 6", "M12 4.500a3.400 3.400 0 1 0 0 6.800 3.400 3.400 0 0 0 0-6.800z", 3],
    ruler: ["M3 8h18v8H3zM7.500 8v3.200M12 8v4M16.500 8v3.200", 0, 2.3],
    lens: ["M10.500 4.500a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5", 0, 2.8],
    flag: ["M6 21V4", "M6 5c4-2 7 2 12 0v8.500c-5 2-8-2-12 0z"],
    board: ["M6 5.500h12v15H6zM9.500 3.500h5M9.500 11.500h5M9.500 15.500h3", 0, 2.4],
  };
  const sign = (s, x, y, z, col) => {
    if (s === "none" || !s) return "";
    if (s === "three")
      return `<text x="${x}" y="${y + z * 0.33}" text-anchor="middle" font-family="Vazirmatn,sans-serif" font-weight="800" font-size="${z * 0.96}" fill="${col}">${num(3)}</text>`;
    const [d, f, w = 2.6] = SG[s];
    return `<g transform="translate(${(x - z / 2).toFixed(1)} ${(y - z / 2).toFixed(1)}) scale(${(z / 24).toFixed(3)})" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d ? `<path d="${d}"/>` : ""}${f ? `<path d="${f}" fill="${col}" stroke-width="2"/>` : ""}</g>`;
  };
  const hexagon = (x, y, r, q, turn = -90) => {
    const P = [0, 1, 2, 3, 4, 5].map(i => {
        const a = ((i * 60 + turn) * Math.PI) / 180;
        return [x + r * Math.cos(a), y + r * Math.sin(a)];
      }),
      m = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      f = v => v.map(n => n.toFixed(1)).join(" ");
    return (
      P.map((c, i) => {
        const s = m(c, P[(i + 5) % 6], q),
          e = m(c, P[(i + 1) % 6], q);
        return `${i ? "L" : "M"}${f(s)}Q${f(c)} ${f(e)}`;
      }).join("") + "z"
    );
  };
  const PETAL = {
    hex: "M0-3C-8-3-13-9.500-13-17A13 13 0 0 1 13-17C13-9.500 8-3 0-3z",
    kite: "M0-2C-8-8-12-17-8.500-26-6.500-32 6.500-32 8.500-26 12-17 8-8 0-2z",
    blade: "M-6-8V-26A6 6 0 0 1 6-26V-8A6 6 0 0 1-6-8z",
    block: "M0-3C-17-10-19-29-8.500-30.500-3.500-31-.5-28 0-25.500 .5-28 3.500-31 8.500-30.500 19-29 17-10 0-3z",
  };
  const LEAF = "M0 0C0-12 9-19 22-19 22-7 13 0 0 0z";
  // One form's fills: `fill` its two tones, `stem`, `leaf`, and `heart`, the disc a sign sits on.
  function pen(tone, page) {
    const id = `g${++uid}`,
      green = leafOf(page);
    return {
      id,
      defs: `<defs>${grad(id + "a", tone.lite, tone.main)}${grad(id + "b", tone.main, tone.low)}${grad(id + "l", green.a, green.b)}</defs>`,
      fill: (d, second) => `<path d="${d}" fill="url(#${id}${second ? "b" : "a"})"/>`,
      stem: d => `<path d="${d}" fill="none" stroke="${green.b}" stroke-width="4.600" stroke-linecap="round"/>`,
      leaf: (x, y, side, size = 1) => `<g transform="translate(${x} ${y}) scale(${side * size} ${size})"><path d="${LEAF}" fill="url(#${id}l)"/></g>`,
      heart: (x, y, r, name) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${tone.deep}"/>` + sign(name, x, y, r * 1.36, "#ffffff"),
    };
  }
  const onFill = q => (contrast(q.main, "#ffffff") >= 2.9 ? "#ffffff" : q.deep);
  const set = (k, list) => list.map(([t, d, two]) => `<g transform="${t}">${k.fill(d, two)}</g>`).join("");
  function drawTask(spec, tone, page) {
    const k = pen(tone, page),
      petal = PETAL[spec.petal],
      count = spec.n,
      thin = sat(5.4 / count, 0.62, 1.08),
      on = onFill(tone);
    const ring = (x, y, z, turn = 0, second = null) => {
      const list = [];
      for (let i = 0; i < count; i++) {
        if (spec.extra === "gap" && i === 1 && !turn) continue;
        list.push([`translate(${x} ${y}) rotate(${(turn + (i * 360) / count).toFixed(1)}) scale(${(z * thin).toFixed(3)} ${z})`, petal, second ?? i % 2 === 1]);
      }
      return set(k, list);
    };
    const missing = (x, y, z) =>
      spec.extra === "gap"
        ? `<g transform="translate(${x} ${y}) rotate(${360 / count}) scale(${(z * thin * 0.92).toFixed(3)} ${z * 0.92})"><path d="${petal}" fill="none" stroke="${tone.main}" stroke-width="2.600" stroke-dasharray=".1 5" stroke-linecap="round"/></g>`
        : "";
    const tulip = (x, y, z, angle) =>
      set(k, [
        [`translate(${x} ${y}) rotate(${-angle}) scale(${z * 1.05} ${z * 1.2})`, PETAL.kite, true],
        [`translate(${x} ${y}) rotate(${angle}) scale(${z * 1.05} ${z * 1.2})`, PETAL.kite, true],
        [`translate(${x} ${y}) scale(${z * 1.12} ${z * 1.26})`, PETAL.kite, false],
      ]);
    const stem = k.stem("M48 50C48 66 47 76 48 90") + k.leaf(48, 86, 1, 0.92) + k.leaf(48, 80, -1, 0.7);
    const FORMS = {
      seed: () =>
        k.leaf(48, 47, 1, 0.86) +
        k.leaf(48, 47, -1, 0.86) +
        k.stem("M48 56V46") +
        set(k, [["translate(48 70)", "M0-19C13-19 20-10 20 1 20 13 11 19 0 19-11 19-20 13-20 1-20-10-13-19 0-19z", false]]) +
        sign(spec.sign, 48, 71, 22, on),
      bud: () =>
        stem +
        set(k, [
          ["translate(48 54) rotate(-13) scale(1.5 1.52)", PETAL.kite, true],
          ["translate(48 54) rotate(13) scale(1.5 1.52)", PETAL.kite, false],
        ]) +
        sign(spec.sign, 48, 31, 21, on),
      half: () => stem + tulip(48, 54, 1.18, 40) + k.heart(48, 44, 12.5, spec.sign),
      full: () => stem + missing(48, 37, 1.06) + ring(48, 37, 1.06) + k.heart(48, 37, 12, spec.sign),
      double: () => stem + ring(48, 37, 1.12, 180 / count, true) + ring(48, 37, 0.86, 0, false) + k.heart(48, 37, 12.5, spec.sign),
      twin: () =>
        k.stem("M48 90C48 72 27 74 27 54M48 90C48 72 69 74 69 54") +
        [27, 69]
          .map(x =>
            set(k, [
              [`translate(${x} 57) rotate(-13) scale(1.12 1.2)`, PETAL.kite, true],
              [`translate(${x} 57) rotate(13) scale(1.12 1.2)`, PETAL.kite, false],
            ]),
          )
          .join("") +
        sign(spec.sign, 48, 26, 22, tone.dark ? tone.lite : tone.deep),
      droop: () =>
        k.stem("M36 90C30 58 32 18 50 16 62 15 66 24 66 34") +
        k.leaf(35, 82, -1, 0.86) +
        `<g transform="rotate(180 66 32)">${tulip(66, 32, 1, 38)}</g>` +
        k.heart(66, 42, 11.5, spec.sign),
      grass: () =>
        set(k, [
          ["", "M40 90C38 66 30 50 16 40 20 62 26 78 32 90z", true],
          ["", "M56 90C58 66 66 50 80 40 76 62 70 78 64 90z", true],
          ["", "M36 90C36 62 38 38 34 16 48 34 52 64 50 90z", false],
          ["", "M50 90C50 66 54 44 62 26 66 48 64 72 60 90z", false],
        ]) + k.heart(48, 68, 13, spec.sign),
      cell: () => set(k, [["", hexagon(48, 48, 46, 0.03, 0), false]]) + sign(spec.sign, 48, 48, 44, tone.deep),
    };
    let drawn = FORMS[spec.form]();
    if (spec.extra === "bar")
      drawn += `<path d="M27 78v12M69 78v12" stroke="${tone.deep}" stroke-width="5" stroke-linecap="round"/><clipPath id="${k.id + "r"}"><rect x="14" y="64" width="68" height="17" rx="5"/></clipPath><g clip-path="url(#${k.id + "r"})"><path d="M14 64h68v17H14z" fill="#ffffff"/><path d="M8 81l12-17h11L19 81zM30 81l12-17h11L41 81zM52 81l12-17h11L63 81zM74 81l12-17h11L85 81z" fill="${tone.main}"/></g><rect x="14" y="64" width="68" height="17" rx="5" fill="none" stroke="${tone.deep}" stroke-width="2.600"/>`;
    if (spec.extra === "fall") drawn += set(k, [["translate(62 90) rotate(-78) scale(.62)", PETAL.kite, false]]);
    return k.defs + drawn;
  }
  const SOFT_SQUARE = "M48 14C77.24 14 82 18.76 82 48C82 77.24 77.24 82 48 82C18.76 82 14 77.24 14 48C14 18.76 18.76 14 48 14z";
  function drawMark(spec, tone, page) {
    const k = pen(tone, page);
    return k.defs + set(k, [["", SOFT_SQUARE, false]]) + sign(spec.sign, 48, 48, 44, onFill(tone));
  }
  const WINGS = {
    open: [
      [37, 40, -30, 1],
      [55, 38, 10, 0.9],
    ],
    thin: [
      [34, 42, -46, 0.94],
      [56, 38, 26, 0.94],
    ],
    fold: [[34, 43, -62, 1]],
  };
  function drawBee(spec, tone, page) {
    const k = pen(tone, page),
      clip = "c" + k.id,
      dark = page.dark,
      coal = dark ? lch(0.17, 0.02, HUE) : lch(0.25, 0.03, HUE);
    const body = "M16 58C16 45 30 37 48 37 66 37 78 46 78 58 78 70 66 78 48 78 32 78 16 71 16 58z",
      queen = spec.tool === "crown";
    const wings = WINGS[spec.wing]
      .map(
        ([x, y, turn, size]) =>
          `<g transform="translate(${x} ${y}) rotate(${queen ? turn - 8 : turn}) scale(${size})"><path d="M0 0C-15-9-15-37 0-37 15-37 15-9 0 0z" fill="url(#${clip}w)"/></g>`,
      )
      .join("");
    const tool =
      queen || spec.tool === "none"
        ? ""
        : `<circle cx="76" cy="76" r="18" fill="${page.card}"/><circle cx="76" cy="76" r="15" fill="${dark ? tone.half : coal}"/>` +
          sign(spec.tool, 76, 76, 19, "#ffffff");
    const eye = spec.shut
      ? `<path d="M61 54q5 5 10 0" fill="none" stroke="${coal}" stroke-width="3.200" stroke-linecap="round"/>`
      : `<circle cx="66" cy="54" r="3.400" fill="${coal}"/>`;
    const top = queen
      ? `<g transform="rotate(20 70 31)">${sign("crown", 70, 31, 25, lch(dark ? 0.8 : 0.68, 0.17, 48))}</g>`
      : `<path d="M62 38C63 31 67 27 73 27M70 42C73 36 78 34 83 35" fill="none" stroke="${dark ? tone.lite : coal}" stroke-width="3" stroke-linecap="round"/>`;
    return (
      k.defs +
      `<defs><clipPath id="${clip}"><path d="${body}"/></clipPath>${grad(clip + "w", dark ? "#ffffff" : lch(0.93, 0.03, 235), dark ? lch(0.8, 0.03, 235) : lch(0.8, 0.05, 240), 0.95, 0.95)}</defs>` +
      `<g transform="rotate(-9 48 56)">${wings}${k.fill(body, false)}<g clip-path="url(#${clip})"><path d="M31 34C36 48 36 66 31 82M47 34C52 48 52 66 47 82" fill="none" stroke="${coal}" stroke-width="7.500"/></g>${eye}${top}</g>${tool}`
    );
  }
  // The queen's home. Awake she stands on it with open wings; asleep she lies on it, wings and eye shut, the door dark.
  function drawHive(spec, tone, page) {
    const k = pen(tone, page),
      dark = page.dark,
      asleep = spec.wing === "fold",
      edge = dark ? lch(0.42, 0.09, 66) : lch(0.55, 0.115, 64);
    const bands = [28, 46, 58, 64, 64]
      .map(
        (w, i) =>
          `<rect x="${48 - w / 2}" y="${(34 + i * 11.4).toFixed(1)}" width="${w}" height="13" rx="6.500" fill="url(#${k.id}a)" stroke="${edge}" stroke-width="1.700"/>`,
      )
      .join("");
    const naps = asleep
      ? `<g fill="none" stroke="${page.ink}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="M70 19h7l-7 8h7M81 6h9l-9 10h9"/></g>`
      : "";
    const light = asleep ? "" : `<path d="M42 92.600V84a6 6 0 0 1 12 0v8.600z" fill="${lch(0.8, 0.15, 78)}" opacity=".55"/>`;
    const queen = drawBee({...SHAPES.b_queen, wing: spec.wing, shut: asleep}, coat("queen", page), page);
    return (
      k.defs +
      `<g>${bands}<path d="M38.500 92.600V83a9.500 9.500 0 0 1 19 0v9.600z" fill="${dark ? lch(0.17, 0.03, 60) : lch(0.27, 0.05, 60)}"/>${light}</g>` +
      `<g transform="translate(47 36.500) scale(${asleep ? 0.5 : 0.54}) translate(-48 -77)">${queen}</g>${naps}`
    );
  }
  const DRAW = {task: drawTask, mark: drawMark, bee: drawBee, hive: drawHive};
  const drawShape = (id, page) => DRAW[SHAPES[id].group](SHAPES[id], coat(SHAPES[id].family, page), page);

  const PAGES = {dark: base(true), light: base(false)};
  const night = () => document.documentElement.dataset.mode !== "light";
  const page = () => PAGES[night() ? "dark" : "light"];
  const shown = id => drawShape(id, page());
  const BOXES = {hive: "6 -4 84 99"};
  const picture = id => `<svg viewBox="${BOXES[SHAPES[id].group] || "0 0 96 96"}" aria-hidden="true">${shown(id)}</svg>`;

  const COLUMNS = {
    Backlog: "backlog",
    Ready: "ready",
    waiting: "waiting",
    "In progress": "progress",
    "In review": "review",
    "Needs info": "info",
    "Needs split": "split",
    "Your approval": "yours",
    Approved: "approved",
    Blocked: "blocked",
    Stuck: "stuck",
    "Technical debt": "debt",
    Done: "done",
  };
  // An open by-hand task is the user's: a hand in place of its column's flower, as the queen never picks it.
  const shapeOf = item => (item?.yours ? "hand" : COLUMNS[item?.column] || "backlog");
  // One scale for every drawing on every project, so each keeps the proportions it was designed with.
  const SCALE = 0.78;
  // Where a drawing's top edge is on its 96 grid: the bee stands there, never over the flower's face.
  const TOPS = {progress: 15, blocked: 15, backlog: 31, debt: 16, ready: 7, waiting: 7, split: 17, stuck: 14};

  function mark(id, x, count) {
    const tone = coat(SHAPES[id].family, page());
    return `<g transform="translate(${x} 43.5)"><circle r="10" fill="${page().card}"/>${
      count === undefined
        ? `<g transform="scale(.268) translate(-48 -48)">${shown(id)}</g>`
        : `<circle r="9" fill="${tone.main}"/><text class="mark-count" y="4" fill="${tone.deep}">${num(count)}</text>`
    }</g>`;
  }
  // The marks a task carries, from the local log, under its flower.
  function marksOf(item) {
    const {size, door, sent_back: back, slice, questions, yours} = item.mark || {};
    return [
      door && door !== "two-way" ? ["m_door"] : null,
      back ? ["m_back"] : null,
      slice ? ["m_slice"] : null,
      size || item.column === "Technical debt" || item.by_hand ? null : ["m_unsized"],
      questions ? ["m_ask", questions] : null,
      yours ? ["m_yours"] : null,
    ].filter(Boolean);
  }
  function task(item) {
    const marks = marksOf(item),
      step = marks.length > 3 ? 14.5 : 19.5,
      start = (-(marks.length - 1) * step) / 2;
    return `<g class="bloom" transform="translate(0 34) scale(${SCALE}) translate(-48 -90)">${shown(shapeOf(item))}</g>${marks.map(([id, count], i) => mark(id, start + i * step, count)).join("")}`;
  }

  const beeOf = phase => (/^review/.test(phase) ? "b_reviewer" : /^sizing/.test(phase) ? "b_splitter" : phase === "live check" ? "b_scout" : "b_worker");
  const bee = id => `<g transform="scale(.44) translate(-48 -56)">${shown(id)}</g>`;
  const drift = () => (still() ? "" : '<animateMotion dur="5s" repeatCount="indefinite" path="M0 0C5-5 8 2 2 4-5 5-8-3 0 0z" additive="sum"/>');
  function agent(worker, spot) {
    const run = worker.run_id ? ` class="clickable" data-run="${esc(worker.run_id)}"` : "";
    const y = spot.y + 34 - (90 - (TOPS[shapeOf(spot.item)] || 4)) * SCALE - 6;
    return `<g${run}><title>${esc(worker.task)} · ${esc(tr(worker.phase))}</title><g transform="translate(${spot.x + 3} ${y.toFixed(1)})">${bee(beeOf(worker.phase))}${drift()}</g></g>`;
  }
  // Bazras looks at a whole project, so it stands at the top of the bed, clear of the name and the flowers.
  function inspector(looking, projects) {
    const patch = looking && projects.find(p => p.name === looking.project);
    if (!patch) return "";
    const run = looking.judging ? ` class="clickable" data-run="${esc(looking.run_id)}"` : "";
    return `<g${run}><title>${esc(looking.project)} · ${esc(t(looking.judging ? "bazras_judging" : "bazras_looking"))}</title><g transform="translate(${patch.x + patch.width / 2} ${patch.y + 2})">${bee("b_inspector")}${drift()}</g></g>`;
  }

  // Day: a pale honey sky with a sun. Night: the same land, dark and warm, with a moon and a few stars.
  function ground(width, height, sun = 76) {
    const dark = night(),
      far = dark ? lch(0.36, 0.045, 132) : lch(0.925, 0.05, 118),
      near = dark ? lch(0.315, 0.038, 128) : lch(0.9, 0.062, 124),
      low = dark ? lch(0.265, 0.03, 122) : lch(0.93, 0.045, 108);
    const stars = dark
      ? [0.08, 0.19, 0.27, 0.41, 0.52, 0.63, 0.71, 0.86]
          .map((x, i) => `<circle cx="${width * x}" cy="${9 + ((i * 17) % 26)}" r="${i % 3 ? 1 : 1.6}" fill="#fff" opacity="${i % 2 ? 0.5 : 0.8}"/>`)
          .join("")
      : "";
    return `<defs>${grad("sky", dark ? lch(0.215, 0.03, 268) : lch(0.955, 0.03, 235), dark ? lch(0.27, 0.028, 250) : lch(0.972, 0.03, 90))}${grad("land", near, low)}${grad("sun", dark ? lch(0.96, 0.02, 95) : lch(0.93, 0.13, 95), dark ? lch(0.86, 0.04, 90) : lch(0.86, 0.16, 80))}</defs>
      <rect width="${width}" height="${height}" fill="url(#land)"/><rect width="${width}" height="92" fill="url(#sky)"/>${stars}
      <circle cx="${sun}" cy="27" r="24" fill="url(#sun)" opacity="${dark ? 0.16 : 0.22}"/><circle cx="${sun}" cy="27" r="14.500" fill="url(#sun)"/>${dark ? `<circle cx="${sun + 6}" cy="23" r="12" fill="${lch(0.235, 0.03, 262)}"/>` : ""}
      <path d="M0 60C${width * 0.14} 50 ${width * 0.28} 30 ${width * 0.46} 42S${width * 0.78} 60 ${width} 32V${Math.min(height, 150)}H0z" fill="${far}"/>
      <path d="M0 56C${width * 0.2} 74 ${width * 0.34} 44 ${width * 0.58} 50S${width * 0.88} 66 ${width} 54V${height}H0z" fill="url(#land)"/>`;
  }
  // A project's bed.
  function plot(patch, title) {
    return `<rect class="bed${patch.paused ? " off" : ""}${patch.over ? " over" : ""}" data-settings-open="${esc(patch.name)}" x="${patch.x}" y="${patch.y}" width="${patch.width}" height="${patch.height}" rx="20">${title}</rect>`;
  }

  // The tasks in four groups by what they ask of the user, then the marks and the bees: one drawing and one name a row.
  function legend() {
    const entry = (id, label) => `<span><i class="legend-picture">${picture(id)}</i>${esc(label)}</span>`;
    const group = (title, entries) => `<div class="legend-group"><b>${title}</b>${entries.join("")}</div>`;
    const flower = column => entry(COLUMNS[column], tr(column === "waiting" ? "waiting for machine" : column));
    const say = (english, persian) => (lang === "fa" ? persian : english);
    return `<div class="legend-row four">${group(say("Needs you", "منتظر تو"), [...["Your approval", "Needs info", "Needs split"].map(flower), entry("hand", t("by_hand_yours"))])}
      ${group(say("Moving", "در راه"), ["Ready", "In progress", "In review", "Approved"].map(flower))}${group(say("Waiting its turn", "در صف"), ["waiting", "Backlog", "Technical debt"].map(flower))}
      ${group(say("Stopped", "ایستاده"), ["Stuck", "Blocked"].map(flower))}</div><div class="legend-row three">
      ${group(
        t("legend_marks"),
        [
          ["m_ask", "mark_questions"],
          ["m_yours", "waits_for_you"],
          ["m_back", "sent_back"],
          ["m_door", "mark_door"],
          ["m_slice", "mark_slice"],
          ["m_unsized", "mark_unsized"],
        ].map(([id, key]) => entry(id, t(key))),
      )}
      ${group(
        t("legend_bees"),
        ["queen", "worker", "reviewer", "scout", "splitter", "inspector"].map(kind => entry(`b_${kind}`, t(`bee_${kind}`))),
      )}
      ${group(t("legend_projects"), [`<span><i class="legend-limit"></i>${esc(t("legend_over_limit"))}</span>`])}</div>`;
  }

  return {
    swatch: column => coat(SHAPES[COLUMNS[column] || "backlog"].family, page()).main,
    task,
    ground,
    plot,
    agent,
    inspector,
    legend,
    picture,
    shapeOf,
    marksOf,
    colour: id => coat(SHAPES[id].family, page()).main,
    home: asleep => shown(asleep ? "hive_off" : "hive_on"),
    homeBox: BOXES.hive,
    icons: {
      wake: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18h16M4.500 14.500L4 7l4.500 3.500L12 5l3.500 5.500L20 7l-.5 7.500z"/></svg>',
    },
  };
})();
