// node scripts/before-after.mjs AFTER OUTPUT [--before BEFORE] [--notes notes.json]
// Notes are a JSON object keyed by the Stem column in baseline.mjs's index.md.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    before: { type: "string", default: "/tmp/zen-baseline-9ba2252" },
    notes: { type: "string" },
  },
});
if (positionals.length !== 2) throw Error("Usage: node scripts/before-after.mjs AFTER OUTPUT [--before BEFORE] [--notes notes.json]");
const [after, output] = positionals;
const notes = values.notes ? JSON.parse(await readFile(values.notes, "utf8")) : {};
if (!notes || Array.isArray(notes) || typeof notes !== "object") throw Error("Notes must be a JSON object");

const areas = ["Studio", "Buyer", "Seller", "Admin", "Guest"];
const states = new Map();
for (const line of (await readFile(join(after, "index.md"), "utf8")).split("\n")) {
  const [, stem, , title] = line.split("|").map(cell => cell.trim());
  if (!/^(after\/)?(guest|buyer|seller|admin)-[a-z0-9-]+$/.test(stem) || states.has(stem)) continue;
  const key = stem.replace(/^after\//, "");
  const area = /^buyer-(studio|proposal|alternatives|upload)/.test(key)
    ? "Studio" : areas.find(name => key.startsWith(name.toLowerCase() + "-"));
  states.set(stem, { stem, title, area, note: notes[stem]?.trim?.() || "", views: {} });
}
if (states.size !== 30) throw Error("Expected 30 distinct baseline states in the after index, got " + states.size);
for (const [key, note] of Object.entries(notes)) {
  if (!states.has(key) || typeof note !== "string" || /[\r\n]/.test(note)) throw Error("Invalid state or multiline note: " + key);
}

// Compare straight RGBA bytes. For resized captures, only pixels present on
// exactly one side count outside the common rectangle. Align at top left.
async function compare(paths) {
  const [a, b] = await Promise.all(paths.map(path =>
    sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  const w = Math.max(a.info.width, b.info.width);
  const h = Math.max(a.info.height, b.info.height);
  let left = w, top = h, right = -1, bottom = -1, count = 0;
  if (!a.data.equals(b.data) || a.info.width !== b.info.width) {
    for (let y = 0; y < h; y++) {
      const aw = y < a.info.height ? a.info.width : 0;
      const bw = y < b.info.height ? b.info.width : 0;
      for (let x = 0; x < Math.max(aw, bw); x++) {
        if (x < aw && x < bw && a.data.readUInt32LE(4 * (y * aw + x)) === b.data.readUInt32LE(4 * (y * bw + x))) continue;
        count++;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = y;
      }
    }
  }
  return { w, h, count, box: count ? [left, top, right - left + 1, bottom - top + 1] : null,
    sizes: [a, b].map(({ info }) => [info.width, info.height]) };
}

await mkdir(output, { recursive: true });
const images = join(output, "images");
await mkdir(images);
for (const row of states.values()) {
  for (const lang of ["vi", "en"]) for (const theme of ["light", "dark"]) for (const width of [390, 1440]) {
    const view = [lang, theme, width].join("-");
    const paths = [values.before, after].map(dir => join(dir, lang, row.stem + "-" + width + "-" + theme + ".png"));
    const diff = await compare(paths);
    diff.files = paths.map((_, i) => [row.stem.replace("/", "-"), view, i].join("-") + ".png");
    await Promise.all(paths.map((path, i) => copyFile(path, join(images, diff.files[i]))));
    row.views[view] = diff;
  }
}

const page = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' file:">
<title>zen · Screen review</title>
<style>
:root{--canvas:#e8e2d6;--card:#faf7ed;--ink:#29261e;--muted:#565044;--line:#33270f25;--action:#363017;--on:#fff4cc;--warn:#842e28}
:root[data-theme=dark]{--canvas:#171816;--card:#21211e;--ink:#fffaf0;--muted:#cec8ba;--line:#ffffff24;--action:#fbe58f;--on:#27220e;--warn:#ffc1ba;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0 auto;max-width:1600px;padding:clamp(12px,3vw,48px);background:var(--canvas);color:var(--ink);font:15px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums}
header,form,nav,.meta,#totals{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
h1,h2,h3,p,figure{margin:0}
h1{font:600 clamp(30px,4vw,54px) Georgia,serif;letter-spacing:-.04em}
h1 b{font:800 1em system-ui;letter-spacing:-.08em;margin-right:.35em}
fieldset{border:0;margin:0;padding:0;display:flex}
legend,figcaption,small,p{color:var(--muted);font-size:13px}
label{position:relative}
input{position:absolute;opacity:0}
label span,nav a{display:block;min-height:44px;padding:11px 15px;background:var(--card);font-weight:650;border-radius:10px;cursor:pointer}
input:checked+span{background:var(--action);color:var(--on)}
input:focus-visible+span,a:focus-visible{outline:3px solid var(--action);outline-offset:2px}
#totals{margin:24px 0 16px;justify-content:flex-start;gap:12px 32px}
#totals strong{font-size:24px;margin-right:6px}
nav{justify-content:flex-start;gap:6px}
a{color:inherit;text-decoration:none}
nav a:hover{text-decoration:underline}
h2{margin:36px 0 12px;font-size:27px}
article{padding:clamp(10px,1.5vw,22px);border-radius:16px;background:var(--card);margin-bottom:16px}
h3{font-size:18px}
.warn{color:var(--warn)}
p{overflow-wrap:anywhere}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:var(--limit);margin:12px auto 0}
figcaption{margin-bottom:6px;font-weight:650}
.frame{display:block;position:relative;background:var(--canvas);aspect-ratio:var(--ratio)}
img{display:block}
.bounds{position:absolute;outline:2px solid #ef2b35;outline-offset:-1px;pointer-events:none}
@media(max-width:600px){form{width:100%;gap:4px}label span,nav a{padding:12px 9px;font-size:13px}.pair{gap:6px}.meta{gap:4px}#totals{gap:8px;display:grid;grid-template-columns:repeat(3,1fr);font-size:13px}#totals strong{display:block}h3{font-size:16px}}
</style>
<header><h1><b>zen</b> Screen review</h1><form></form></header>
<div id="totals" role="status"></div>
<nav aria-label="Review areas"></nav>
<p style="margin-top:16px">Red boxes mark changed pixels. Open an image to inspect it at full resolution.</p>
<main></main>
<script>
const rows = ${JSON.stringify([...states.values()]).replaceAll("<", "\\u003c")};
const areas = ${JSON.stringify(areas)};
function add(parent, tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}
const form = document.querySelector("form");
for (const [name, options] of Object.entries({ Language:["vi","en"], Theme:["light","dark"], Width:["390","1440"] })) {
  const group = add(form,"fieldset");
  add(group,"legend",name);
  for (const value of options) {
    const label = add(group,"label");
    const input = add(label,"input");
    Object.assign(input,{ type:"radio", name, value, checked:value===options[0] });
    add(label,"span",name==="Language" ? value.toUpperCase() : value);
  }
}
const nav = document.querySelector("nav");
for (const area of areas) add(nav,"a",area+" · "+rows.filter(row=>row.area===area).length).href="#"+area;
const percent = (n, size) => n / size * 100 + "%";
function show() {
  const {Language, Theme, Width} = Object.fromEntries(new FormData(form));
  const key = [Language,Theme,Width].join("-");
  document.documentElement.dataset.theme = Theme;
  const main = document.querySelector("main");
  main.replaceChildren();
  const counts = [0,0,0];
  for (const area of areas) {
    add(main,"h2",area).id = area;
    for (const row of rows.filter(row=>row.area===area)) {
      const { count, box, w, h, sizes, files } = row.views[key];
      const status = count ? (row.note ? 1 : 2) : 0;
      counts[status]++;
      const card = add(main,"article");
      const meta = add(card,"div");
      meta.className = "meta";
      add(meta,"h3",row.title);
      add(meta,"b",count.toLocaleString("en-US")+" changed pixels").className = status===2 ? "warn" : "";
      add(card,"small",row.stem);
      if (row.note) add(card,"p",row.note);
      else if (count) add(card,"p","No review note").className="warn";
      const pair = add(card,"div");
      pair.className="pair";
      pair.style.setProperty("--limit", (2*w+12)+"px");
      pair.style.setProperty("--ratio",w+" / "+h);
      files.forEach((file,i)=>{
        const figure = add(pair,"figure");
        const title = i ? "After" : "Before";
        add(figure,"figcaption",title);
        const link = add(figure,"a");
        link.href = "images/"+file;
        link.className="frame";
        link.target="_blank";
        link.rel="noopener";
        const img = add(link,"img");
        img.alt = row.title+" · "+title+" · "+key;
        img.loading = "lazy";
        img.src = link.href;
        img.style.width = percent(sizes[i][0],w);
        if (box) {
          const mark = add(link,"span");
          mark.className="bounds";
          Object.assign(mark.style,{ left:percent(box[0],w), top:percent(box[1],h), width:percent(box[2],w), height:percent(box[3],h) });
        }
      });
    }
  }
  const totals = document.querySelector("#totals");
  totals.replaceChildren();
  ["Unchanged","Changed with note","Changed without note"].forEach((label,i)=>{
    const item=add(totals,"div");
    add(item,"strong",counts[i]);
    item.append(label);
  });
}
form.addEventListener("change",show);
show();
</script>
</html>`;
await writeFile(join(output, "index.html"), page, { flag: "wx" });
console.log("Wrote", join(output, "index.html"), "with", states.size, "states and 8 views per state.");
