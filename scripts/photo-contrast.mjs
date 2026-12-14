// After a production build, use the same isolated database as baseline.mjs:
// BASELINE_CONTRAST=1 node scripts/baseline.mjs OUTPUT
import { AxeBuilder } from "@axe-core/playwright";
import { appendFile, readFile } from "node:fs/promises";
import sharp from "sharp";

export async function photos() {
  return Promise.all([["light", "#fafafa"], ["dark", "#050505"]].map(async ([shade, background]) => {
    const buffer = await sharp({ create: { width: 1280, height: 800, channels: 3, background } }).png().toBuffer();
    return ["-" + shade, { name: shade + ".png", mimeType: "image/png", buffer }];
  }));
}

const linear = Array.from({ length: 256 }, (_, n) => {
  const c = n / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
function luminance(r, g, b) {
  return 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
}

function sample({ data, info }, { box, rgba }) {
  const [left, top, right, bottom] = box;
  const [r, g, b, a] = rgba;
  const opacity = a / 255;
  let worst = Infinity, pixel;
  for (let y = Math.max(0, top); y < Math.min(bottom, info.height); y++) {
    for (let x = Math.max(0, left); x < Math.min(right, info.width); x++) {
      const i = (y * info.width + x) * 3;
      const red = data[i], green = data[i + 1], blue = data[i + 2];
      const bg = luminance(red, green, blue);
      const fg = luminance(Math.round(r * opacity + red * (1 - opacity)),
        Math.round(g * opacity + green * (1 - opacity)), Math.round(b * opacity + blue * (1 - opacity)));
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      if (ratio < worst) {
        worst = ratio;
        pixel = { x, y, rgb: [red, green, blue], bg, fg };
      }
    }
  }
  if (!pixel) throw Error("Text outside screenshot: " + box);
  return { worst, pixel };
}

export async function measure(page, out, file) {
  const axe = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  const nodes = ["incomplete", "violations"].flatMap(kind => axe[kind].flatMap(rule =>
    rule.nodes.map(node => ({ kind, selector: node.target[0] }))));
  const rows = await page.evaluate(nodes => {
    const canvas = document.createElement("canvas").getContext("2d");
    const modal = document.querySelector("dialog[open]");
    return nodes.map(({ selector, kind }) => {
      const element = document.querySelector(selector);
      if (!element) throw Error("Missing axe target " + selector);
      const runs = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode());) {
        const parent = node.parentElement;
        if (!node.textContent.trim() || parent.closest(".visually-hidden, .sr-only")) continue;
        const style = getComputedStyle(parent);
        const size = parseFloat(style.fontSize);
        const weight = Number(style.fontWeight);
        const threshold = size >= 24 || (size >= 56 / 3 && weight >= 700) ? 3 : 4.5;
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = style.webkitTextFillColor;
        canvas.fillRect(0, 0, 1, 1);
        const rgba = Array.from(canvas.getImageData(0, 0, 1, 1).data);
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.width < 1 || rect.height < 1) continue;
          const box = [Math.floor(rect.left + scrollX), Math.floor(rect.top + scrollY),
            Math.ceil(rect.right + scrollX), Math.ceil(rect.bottom + scrollY)];
          runs.push({ text: node.textContent.trim(), box, rgba, size, weight, threshold });
        }
      }
      if (!runs.length) throw Error("No visible text in " + selector);
      return { selector, kind, behindDialog: !!modal && !modal.contains(element), runs };
    });
  }, nodes);

  // Keep currentColor, borders, layout and photo compositing intact. Never count
  // the contrast benefit of a glyph shadow or a modal dimming an inert scene.
  for (const behindDialog of new Set(rows.map(row => row.behindDialog))) {
    const name = "background/" + (behindDialog ? "under-" : "") + file;
    const sheet = await page.addStyleTag({ content: `
      * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
      ${behindDialog ? "dialog[open], .studio-backdrop { visibility: hidden !important; }" : ""}
    ` });
    try {
      const bytes = await page.screenshot({ path: out + "/" + name, fullPage: true, animations: "disabled", caret: "hide" });
      const image = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const row of rows.filter(row => row.behindDialog === behindDialog)) {
        row.background = name;
        for (const run of row.runs) Object.assign(run, sample(image, run));
        row.fail = row.runs.some(run => run.worst < run.threshold);
      }
    } finally {
      await sheet.evaluate(node => node.remove());
    }
  }
  await appendFile(out + "/contrast.jsonl", JSON.stringify({ file, rows }) + "\n");
}

// node scripts/photo-contrast.mjs BEFORE AFTER > comparison.md
if (import.meta.main) {
  const read = async dir => {
    const states = (await readFile(dir + "/contrast.jsonl", "utf8")).trim().split("\n").map(JSON.parse);
    const nodes = new Map();
    for (const { file, rows } of states) for (const row of rows) {
      const key = file + " " + row.selector;
      if (nodes.has(key)) throw Error("Ambiguous target " + key);
      nodes.set(key, { ...row, file, min: Math.min(...row.runs.map(run => run.worst)) });
    }
    return nodes;
  };
  const [before, after] = await Promise.all(process.argv.slice(2, 4).map(read));
  const rows = [...before].map(([key, a]) => {
    const b = after.get(key);
    if (!b) throw Error("Missing measurement for " + key);
    return [a, b];
  });
  if (!rows.length || before.size !== after.size) throw Error("Contrast coverage changed");
  const failures = rows.filter(([a, b]) => a.fail || b.fail);
  console.log("# Studio text contrast\n");
  console.log(rows.length, "matched nodes.", rows.filter(([a]) => a.fail).length, "failed before,",
    rows.filter(([, b]) => b.fail).length, "failed after.\n");
  console.log("| Selector | Worst before | Worst after | Failures before | Failures after |");
  console.log("| --- | ---: | ---: | ---: | ---: |");
  for (const [selector, group] of Map.groupBy(rows, ([a]) => a.selector)) {
    const minimum = i => Math.min(...group.map(pair => pair[i].min)).toFixed(3);
    console.log("| `" + selector + "` |", minimum(0), "|", minimum(1), "|",
      group.filter(([a]) => a.fail).length, "|", group.filter(([, b]) => b.fail).length, "|");
  }
  console.log("\n## Every failing node in either pass\n");
  console.log("| State | Selector | Threshold | Before | After | Behind dialog |");
  console.log("| --- | --- | ---: | ---: | ---: | --- |");
  for (const [a, b] of failures) {
    console.log("|", a.file, "| `" + a.selector + "` |", a.runs[0].threshold, "|",
      a.min.toFixed(3), "|", b.min.toFixed(3), "|", a.behindDialog ? "yes" : "no", "|");
  }
  if (rows.some(([, b]) => b.fail)) process.exitCode = 1;
}
