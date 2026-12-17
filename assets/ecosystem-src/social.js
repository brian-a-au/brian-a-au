// Builds the social preview image of each tool repo, in the hand-drawn style of the ecosystem
// diagram. GitHub shows the image when someone links the repo, e.g., in Slack or on LinkedIn.
// Run: npm install && node social.js OUT_DIR   (writes OUT_DIR/<repo>.svg, 1280 x 640)
// Then make a PNG of each, e.g., rsvg-convert -w 1280 -h 640 OUT_DIR/sdr-grader.svg -o sdr-grader.png,
// and upload it in the repo's Settings, General, Social preview. GitHub has no API for this.
const fs = require("fs");
const path = require("path");
const rough = require("roughjs");
const opentype = require("opentype.js");
const wawoff2 = require("wawoff2");

async function loadFont() {
  const dir = path.join(__dirname, "node_modules/@excalidraw/excalidraw/dist/prod/fonts/Excalifont");
  for (const f of fs.readdirSync(dir)) {
    const ttf = await wawoff2.decompress(fs.readFileSync(path.join(dir, f)));
    const candidate = opentype.parse(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength));
    if ([..."Aaz_-/?"].every((c) => candidate.charToGlyph(c).index !== 0)) return candidate;
  }
  throw new Error("No Latin Excalifont subset found");
}

const W = 1280, H = 640;
const T = {
  bg: "#ffffff", ink: "#1e1e1e", soft: "#343a40",
  api: ["#868e96", "#e9ecef"], doc: ["#1971c2", "#a5d8ff"], mon: ["#e8590c", "#ffc078"],
  assess: ["#2f9e44", "#b2f2bb"], skills: ["#6741d9", "#d0bfff"],
};

const REPOS = [
  { repo: "cja_auto_sdr", colors: T.doc, box: "cjaSdr", tag: "documentation CLI",
    lines: ["Turn a CJA data view into", "a Solution Design Reference"] },
  { repo: "aa_auto_sdr", colors: T.doc, box: "aaSdr", tag: "documentation CLI",
    lines: ["Turn an AA report suite into", "a Solution Design Reference"] },
  { repo: "sdr-grader", colors: T.assess, box: "grader", tag: "assessment CLI",
    lines: ["Grade an AA or CJA", "implementation"] },
  { repo: "sdr-visualizer", colors: T.assess, box: "visualizer", tag: "assessment CLI",
    lines: ["Browse an AA or CJA", "implementation in HTML"] },
  { repo: "aa-health-duckdb", colors: T.mon, box: "aaHealth", tag: "monitoring CLI",
    lines: ["Health checks for", "AA report suites"] },
  { repo: "cja-health-duckdb", colors: T.mon, box: "cjaHealth", tag: "monitoring CLI",
    lines: ["Health checks for", "CJA data views"] },
  { repo: "cja-audit-log-monitor", colors: T.mon, box: "audit", tag: "monitoring CLI",
    lines: ["Track who changed what", "in CJA, with alerts"] },
  { repo: "bau-claude-skills", colors: T.skills, box: "skills", tag: "Claude Code plugin",
    lines: ["Claude Code skills for", "Adobe Analytics and CJA"] },
];

function build(font, r) {
  const gen = rough.generator();
  const out = [];
  let seed = 11;
  const base = () => ({ seed: seed++, roughness: 1.1, bowing: 1, strokeWidth: 2.2 });

  function emit(drawable, fillOpacity = 0.9) {
    for (const p of gen.toPaths(drawable)) {
      const isFill = p.fill === "none" && drawable.options.fill && p.stroke === drawable.options.fill;
      out.push(`<path d="${p.d.replace(/-?\d+\.\d+/g, (n) => (+n).toFixed(1))}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" fill="${p.fill}"` +
        (isFill ? ` stroke-opacity="${fillOpacity}"` : "") +
        (drawable.options.strokeLineDash && !isFill ? ` stroke-dasharray="${drawable.options.strokeLineDash.join(" ")}"` : "") +
        ` stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }
  const roundRect = (x, y, w, h, q) =>
    `M${x + q} ${y} L${x + w - q} ${y} Q${x + w} ${y} ${x + w} ${y + q} L${x + w} ${y + h - q} ` +
    `Q${x + w} ${y + h} ${x + w - q} ${y + h} L${x + q} ${y + h} Q${x} ${y + h} ${x} ${y + h - q} ` +
    `L${x} ${y + q} Q${x} ${y} ${x + q} ${y} Z`;

  const glyphs = (s) => [...s].map((c) => font.charToGlyph(c));
  const width = (s, size) => glyphs(s).reduce((w, g) => w + g.advanceWidth * size / font.unitsPerEm, 0);
  const defs = new Map();
  function pathData(p) {
    const n = (v) => Math.round(v).toString();
    return p.commands.map((c) =>
      c.type === "M" || c.type === "L" ? `${c.type}${n(c.x)} ${n(c.y)}` :
      c.type === "Q" ? `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}` :
      c.type === "C" ? `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}` : "Z").join("");
  }
  function text(str, x, y, size, color, align = "left", maxW = Infinity) {
    let s = size;
    while (width(str, s) > maxW && s > 10) s -= 0.5;
    const scale = s / font.unitsPerEm;
    let cx = align === "center" ? x - width(str, s) / 2 : align === "right" ? x - width(str, s) : x;
    const uses = [];
    for (const g of glyphs(str)) {
      if (g.index === 0) throw new Error(`missing glyph in "${str}"`);
      if (g.path.commands.length) {
        if (!defs.has(g.index)) defs.set(g.index, pathData(g.getPath(0, 0, font.unitsPerEm)));
        uses.push(`<use href="#g${g.index}" x="${(cx / scale).toFixed(0)}"/>`);
      }
      cx += g.advanceWidth * scale;
    }
    out.push(`<g fill="${color}" transform="translate(0 ${y}) scale(${scale.toFixed(5)})">${uses.join("")}</g>`);
    return width(str, s);
  }

  // A plain tint of the lane colour, inside a hand-drawn border.
  out.push(`<rect x="36" y="36" width="${W - 72}" height="${H - 72}" rx="18" fill="${r.colors[1]}" fill-opacity="0.18"/>`);
  emit(gen.path(roundRect(36, 36, W - 72, H - 72, 18), { ...base(), stroke: r.colors[0], strokeWidth: 2.6 }));

  // Left: what kind of tool it is, its name, one sentence and the owner. Margins are 52 px on
  // both sides of the card's inside, so the text starts at 88 and the diagram ends at 1192.
  const left = 88, right = 1192, colW = 600, foot = 558;
  // One title size and one sentence size on every card: the largest at which the longest fits.
  const fit = (strings, max) => {
    const longest = Math.max(...strings.map((x) => width(x, 1)));
    let z = max;
    while (longest * z > colW && z > 20) z -= 0.5;
    return z;
  };
  const titleSize = fit(REPOS.map((x) => x.repo), 76);
  const lineSize = fit(REPOS.flatMap((x) => x.lines), 42);
  text(r.tag, left, 132, 30, r.colors[0]);
  text(r.repo, left, 222, titleSize, T.ink);
  r.lines.forEach((line, i) => text(line, left, 300 + i * 56, lineSize, T.ink));
  text("github.com/brian-a-au", left, foot, 32, T.soft);
  text("unofficial and open source", right, foot, 28, T.soft, "right");

  // Right: the ecosystem diagram, small and labelled, with this repo's box in its colour.
  const s = 0.4, ox = right - 1180 * s, oy = 180 - 88 * s;
  const P = (x, y) => [ox + x * s, oy + y * s];
  const grey = "#868e96";
  const mini = { roughness: 0.7, bowing: 0.6, strokeWidth: 2 };
  function mbox(x, y, w, h, key, dash, label) {
    const [X, Y] = P(x, y), on = key === r.box;
    if (on) out.push(`<rect x="${X}" y="${Y}" width="${w * s}" height="${h * s}" rx="7" fill="${r.colors[1]}" fill-opacity="0.7"/>`);
    emit(gen.path(roundRect(X, Y, w * s, h * s, 7), {
      ...base(), ...mini, stroke: on ? r.colors[0] : grey, strokeWidth: on ? 3.2 : 2,
      ...(on ? { fill: r.colors[0], fillStyle: "hachure", disableMultiStrokeFill: true, hachureGap: 7, fillWeight: 1.4, hachureAngle: -41 } : {}),
      ...(dash ? { strokeLineDash: [7, 6] } : {}),
    }), 0.35);
    if (label) text(label, X + (w * s) / 2, Y + (h * s) / 2 + 7, 20, on ? r.colors[0] : T.soft, "center");
  }
  function mline(x1, y1, x2, y2) {
    const [a, b] = P(x1, y1), [c, d] = P(x2, y2);
    emit(gen.line(a, b, c, d, { ...base(), ...mini, stroke: grey, strokeWidth: 1.8 }));
  }
  const X = { aaHealth: 20, aaSdr: 236, cjaSdr: 552, cjaHealth: 768, audit: 984 };
  const C = 492, bw = 196;
  // Lines first, so the boxes sit on top of them.
  [[150, X.aaHealth], [320, X.aaSdr], [690, X.cjaSdr], [866, X.cjaHealth], [1042, X.audit]]
    .forEach(([from, x]) => mline(from, 146, x + bw / 2, 224));
  mline(X.aaSdr + bw / 2, 316, C - 90, 372);
  mline(X.cjaSdr + bw / 2, 316, C + 90, 372);
  mline(C - 48, 434, C - 108, 484);
  mline(C + 48, 434, C + 108, 484);
  mbox(60, 88, 350, 56, "aaApi", false, "AA");
  mbox(616, 88, 500, 56, "cjaApi", false, "CJA");
  for (const [k, x] of Object.entries(X)) mbox(x, 226, bw, 88, k);
  const [ex, ey] = P(C, 400);
  emit(gen.ellipse(ex, ey, 250 * s, 66 * s, { ...base(), ...mini, stroke: grey }));
  text("SDR", ex, ey + 7, 20, T.soft, "center");
  mbox(C - 218, 486, bw, 88, "grader");
  mbox(C + 22, 486, bw, 88, "visualizer");
  mbox(20, 616, 1160, 82, "skills", true, "Claude Code");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<defs>${[...defs].map(([i, d]) => `<path id="g${i}" d="${d}"/>`).join("")}</defs>` +
    `<rect width="${W}" height="${H}" fill="${T.bg}"/>` + out.join("") + `</svg>\n`;
}

(async () => {
  const font = await loadFont();
  const outDir = process.argv[2] || path.join(__dirname, "social");
  fs.mkdirSync(outDir, { recursive: true });
  for (const r of REPOS) fs.writeFileSync(path.join(outDir, `${r.repo}.svg`), build(font, r));
  console.log(`wrote ${REPOS.length} SVGs to ${outDir}`);
})();
