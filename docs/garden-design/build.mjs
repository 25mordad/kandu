// node docs/garden-design/build.mjs: joins src/ into index.html, and writes the logo and the colours a theme takes to export/.
import {readFileSync, writeFileSync} from "node:fs";
const read = name => readFileSync(new URL(name, import.meta.url), "utf8"), write = (name, text) => writeFileSync(new URL(name, import.meta.url), text);
const [color, modern, app] = ["color", "modern", "app"].map(name => read(`src/${name}.js`));
const page = read("src/page.html").replace("/*CODE*/", () => [color, modern, app].join("\n"));
const at = page.indexOf("<main");
write("index.html", `<!doctype html>\n<html lang="fa" dir="rtl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n${page.slice(0, at)}</head>\n<body>\n${page.slice(at).trimEnd()}\n</body>\n</html>\n`);
const {logo, colors} = new Function(`${color}\n${modern}
  const p = {h: 82, r: 20, style: "soft", pal: "aurora"};
  const day = dark => { const b = base(p, dark), {D, ...rest} = b; return {...rest, ...Object.fromEntries(FK.map(f => ["fam-" + f, coat(f, b, p).main]))}; };
  return {logo: logoSvg(p, 'xmlns="http://www.w3.org/2000/svg"'), colors: {light: day(false), dark: day(true)}};`)();
write("export/logo.svg", logo + "\n");
write("export/colors.json", JSON.stringify(colors, null, 1) + "\n");
