// Builds one weekly deck.
// Usage: node deck.js <week-folder>     e.g. node deck.js week-01
// Output: presentations/<week-folder>/<week-folder>.pptx
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const STYLES = require("./styles");

// Optional: write theme colours/fonts into the file with the local pptx skill, if present.
// Without it the deck still builds (colours are set on every object anyway).
let applyTheme = async () => {};
try {
  const base = path.join(process.env.HOME, ".claude/skills/synced");
  const skill = fs.readdirSync(base).map((d) => path.join(base, d, "pptx"))
    .find((p) => fs.existsSync(path.join(p, "scripts/apply_theme.js")));
  if (skill) applyTheme = require(path.join(skill, "scripts/apply_theme.js")).applyTheme;
} catch (e) { /* no skill installed */ }

const W = 10, H = 5.625;
const pad2 = (n) => String(n).padStart(2, "0");

// Text box with fixed defaults; every call gets a fresh options object.
function T(slide, text, o) {
  slide.addText(text, Object.assign({ isTextBox: true, margin: 0, valign: "top", fit: "none" }, o));
}

function themeFor(s) {
  return {
    name: `Weekly ${s.label}`, headFontFace: s.head, bodyFontFace: s.body,
    colors: { dk1: s.text, lt1: "000000", dk2: s.muted, lt2: s.cell, accent1: s.accent, accent2: s.muted,
      accent3: s.line, accent4: s.cell, accent5: s.text, accent6: s.accent, hlink: s.accent, folHlink: s.muted },
  };
}

// The reusable frame: background picture, week label, project name, slide number, title.
function defineLayout(pres, s, c) {
  const weekLabel = s.deco === "brackets" ? `[ week ${pad2(c.week)} · ${c.date} ]` : `WEEK ${pad2(c.week)}  ·  ${c.date}`;
  const objects = [
    { image: { x: 0, y: 0, w: W, h: H, path: path.join(__dirname, "assets", s.bg) } },
    { text: { text: weekLabel, options: { x: 0.5, y: 0.22, w: 4.5, h: 0.25, fontFace: s.deco === "brackets" ? s.head : s.body, fontSize: 9, bold: true, color: s.accent, charSpacing: 1.5, margin: 0 } } },
    { text: { text: c.project, options: { x: 5, y: 0.22, w: 4.5, h: 0.25, fontFace: s.body, fontSize: 9, color: s.muted, align: "right", margin: 0 } } },
    { text: { text: "Weekly update", options: { x: 0.5, y: 5.22, w: 4, h: 0.22, fontFace: s.body, fontSize: 8, color: s.muted, margin: 0 } } },
  ];
  if (s.deco === "rule") objects.push({ line: { x: 0.5, y: 0.52, w: 9, h: 0, line: { color: s.line, width: 0.75 } } });
  if (s.deco === "underline") objects.push({ line: { x: 0.5, y: 1.2, w: 0.7, h: 0, line: { color: s.accent, width: 2.5 } } });
  if (s.deco === "margin") objects.push({ line: { x: 0.3, y: 0, w: 0, h: H, line: { color: s.accent, width: 1 } } });
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: "000000" },
    objects,
    slideNumber: { x: 9.0, y: 5.2, w: 0.5, h: 0.25, fontFace: s.body, fontSize: 9, color: s.accent, align: "right" },
    placeholders: undefined,
  });
}

function title(slide, s, text) {
  T(slide, (s.titlePrefix || "") + text, { x: 0.5, y: 0.58, w: 9, h: 0.55, fontFace: s.head, fontSize: 26, bold: true, color: s.text, objectName: "Title" });
}

function slideDone(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  // Project manager line
  T(slide, d.pm, { x: 0.5, y: 1.36, w: 5, h: 0.32, valign: "middle", fontFace: s.body, fontSize: 11, color: s.muted });
  // Headline
  slide.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 1.88, w: 0.06, h: 0.62, fill: { color: s.accent }, line: { type: "none" }, objectName: "Headline bar" });
  T(slide, [
    { text: d.headline, options: { bold: true, color: s.text, fontSize: s.body === "Arial" ? 11.5 : 12.5, breakLine: true } },
    { text: d.headlineNote, options: { color: s.muted, fontSize: 9.5, fontFace: s.deco === "brackets" ? "Courier New" : s.body } },
  ], { x: 0.7, y: 1.86, w: 8.8, h: 0.68, fontFace: s.body, valign: "top" });
  // Who did what
  let y = 2.8;
  d.rows.forEach(([who, what]) => {
    const lines = Math.ceil(what.length / 100);
    const h = 0.18 + 0.2 * lines;
    T(slide, who, { x: 0.5, y, w: 1.3, h, fontFace: s.body, fontSize: 12, bold: true, color: s.accent });
    T(slide, what, { x: 1.9, y, w: 7.6, h, fontFace: s.body, fontSize: 12, color: s.text });
    y += h;
  });
}

function slideTable(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  const border = { type: "solid", pt: 0.5, color: s.line };
  const head = d.header.map((t) => ({ text: t, options: { bold: true, color: s.accent, fill: { color: "000000" }, border } }));
  let prevDim = "";
  const body = d.rows.map((r) => {
    const dim = r[0] === prevDim ? "" : r[0]; prevDim = r[0];
    return r.map((t, i) => ({ text: i === 0 ? dim : t, options: {
      color: i === 0 ? s.muted : s.text, bold: i === 1, fill: { color: s.cell }, border,
      fontFace: i === 1 && s.deco === "brackets" ? "Courier New" : s.body } }));
  });
  slide.addTable([head, ...body], { x: 0.5, y: 1.3, w: 9, colW: [1.1, 1.8, 2.35, 3.75], fontSize: 10, fontFace: s.body,
    rowH: 0.27, margin: [2, 6, 2, 6], valign: "middle", objectName: "Taxonomy excerpt" });
  T(slide, d.note, { x: 0.5, y: 4.82, w: 8.4, h: 0.25, fontFace: s.body, fontSize: 9, italic: true, color: s.muted });
}

function slideQuestions(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  // Numbers are written as text: LibreOffice renders separate numbered paragraphs as "1." each.
  const list = (items, numbered) => items.flatMap((t, i) => [
    { text: numbered ? `${i + 1}  ` : "■  ", options: { bold: true, color: s.accent } },
    { text: t, options: { breakLine: i < items.length - 1, paraSpaceAfter: 5 } }]);
  T(slide, d.left.heading, { x: 0.5, y: 1.3, w: 5.7, h: 0.3, fontFace: s.body, fontSize: 12, bold: true, color: s.accent });
  T(slide, list(d.left.items, true), { x: 0.5, y: 1.62, w: 5.7, h: 3.5, fontFace: s.body, fontSize: 10.5, color: s.text });
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.5, y: 1.3, w: 3.0, h: 2.15, rectRadius: 0.08, fill: { color: s.cell }, line: { color: s.accent, width: 1 }, objectName: "Requests box" });
  T(slide, d.right.heading, { x: 6.7, y: 1.45, w: 2.6, h: 0.3, fontFace: s.body, fontSize: 12, bold: true, color: s.accent });
  T(slide, list(d.right.items, false), { x: 6.7, y: 1.8, w: 2.65, h: 1.55, fontFace: s.body, fontSize: 10.5, color: s.text });
}

// A picture (e.g. a screenshot of a file) on the left, a short list on the right.
function slideImage(pres, s, d, weekDir) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  const img = path.join(weekDir, d.image);
  const { width, height } = require("child_process").execFileSync("python3", ["-c",
    "import struct,sys;f=open(sys.argv[1],'rb');f.read(16);w,h=struct.unpack('>II',f.read(8));print(w,h)", img])
    .toString().trim().split(" ").reduce((o, v, i) => (o[i ? "height" : "width"] = +v, o), {});
  let h = 3.75, w = h * width / height;
  if (w > 5.6) { w = 5.6; h = w * height / width; } // wide pictures: keep room for the list
  slide.addImage({ path: img, x: 0.5, y: 1.3, w, h, altText: d.alt || d.title, objectName: "Screenshot" });
  slide.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 1.3, w, h, fill: { type: "none" }, line: { color: s.line, width: 0.75 }, objectName: "Screenshot frame" });
  const x = 0.5 + w + 0.4, tw = 9.5 - x;
  T(slide, d.heading, { x, y: 1.3, w: tw, h: 0.3, fontFace: s.body, fontSize: 12, bold: true, color: s.accent });
  T(slide, d.points.flatMap((t, i) => [
    { text: "■  ", options: { bold: true, color: s.accent } },
    { text: t, options: { breakLine: i < d.points.length - 1, paraSpaceAfter: 8 } }]),
    { x, y: 1.68, w: tw, h: 3.3, fontFace: s.body, fontSize: 11.5, color: s.text });
}

// Two or three pictures side by side, each with a caption above it. No list.
function slideImages(pres, s, d, weekDir) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  const size = (img) => require("child_process").execFileSync("python3", ["-c",
    "import struct,sys;f=open(sys.argv[1],'rb');f.read(16);w,h=struct.unpack('>II',f.read(8));print(w,h)", img])
    .toString().trim().split(" ").map(Number);
  d.images.forEach((im, i) => {
    const img = path.join(weekDir, im.image);
    const [pw, ph] = size(img);
    const n = d.images.length, gap = 0.3, colW = (9 - gap * (n - 1)) / n;
    let w = colW, h = w * ph / pw;
    if (h > 3.4) { h = 3.4; w = h * pw / ph; }
    const x = 0.5 + i * (colW + gap);
    T(slide, im.caption, { x, y: 1.25, w: colW, h: 0.28, fontFace: s.body, fontSize: n > 2 ? 10 : 11, bold: true, color: s.accent });
    slide.addImage({ path: img, x, y: 1.6, w, h, altText: im.alt || im.caption, objectName: `Screenshot ${i + 1}` });
    slide.addShape(pres.shapes.RECTANGLE, { x, y: 1.6, w, h, fill: { type: "none" }, line: { color: s.line, width: 0.75 }, objectName: `Screenshot frame ${i + 1}` });
  });
}

// A heading and plain paragraphs (no numbering, no box).
function slidePlain(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  T(slide, d.heading, { x: 0.5, y: 1.3, w: 6.5, h: 0.3, fontFace: s.body, fontSize: 12, bold: true, color: s.accent });
  T(slide, d.paragraphs.map((t, i) => ({ text: t, options: { breakLine: i < d.paragraphs.length - 1, paraSpaceAfter: 14 } })),
    { x: 0.5, y: 1.68, w: 6.2, h: 3.3, fontFace: s.body, fontSize: 11.5, color: s.text });
}

// Optional lead statement with left accent bar, used by split and cards slides.
function addLead(pres, slide, s, text) {
  const lines = Math.max(1, Math.ceil(text.length / 122));
  const h = lines > 1 ? 0.48 : 0.30;
  slide.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 1.24, w: 0.055, h, fill: { color: s.accent }, line: { type: "none" }, objectName: "Lead bar" });
  T(slide, text, { x: 0.68, y: 1.21, w: 8.82, h: h + 0.06, fontFace: s.body, fontSize: 11.5, italic: true, color: s.text, valign: "middle" });
  return 1.24 + h + 0.22;
}

function addNote(slide, s, note) {
  if (!note) return;
  T(slide, note, { x: 0.5, y: 4.80, w: 8.6, h: 0.34, fontFace: s.body, fontSize: 9, italic: true, color: s.muted });
}

// Two-column split: labeled points on the left, highlighted callout panel on the right.
function slideSplit(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  const topY = d.lead ? addLead(pres, slide, s, d.lead) : 1.32;
  const botY = d.note ? 4.68 : 4.96;
  const leftW = d.leftW || 5.25;
  const gap = 0.35;
  const rightX = 0.5 + leftW + gap;
  const rightW = 9.0 - leftW - gap;

  // Left column: optional heading + labeled blocks
  let ly = topY;
  if (d.left.heading) {
    T(slide, d.left.heading, { x: 0.5, y: ly, w: leftW, h: 0.28, fontFace: s.body, fontSize: 12, bold: true, color: s.accent });
    ly += 0.34;
  }
  const leftRuns = [];
  d.left.items.forEach((item, i) => {
    const last = i === d.left.items.length - 1;
    if (item.heading) {
      leftRuns.push({ text: item.heading, options: { bold: true, color: s.accent, fontSize: 11.5, breakLine: true, paraSpaceAfter: 2 } });
    }
    leftRuns.push({ text: item.text, options: { color: s.text, fontSize: 11, breakLine: !last, paraSpaceAfter: last ? 0 : (d.leftGap || 12) } });
  });
  T(slide, leftRuns, { x: 0.5, y: ly, w: leftW, h: botY - ly, fontFace: s.body });

  // Right callout panel
  const boxH = d.right.h || (botY - topY);
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x: rightX, y: topY, w: rightW, h: boxH, rectRadius: 0.06,
    fill: { color: s.cell }, line: { color: s.accent, width: 1 }, objectName: "Callout box",
  });
  const pad = 0.22;
  let ry = topY + 0.18;
  const innerW = rightW - pad * 2;
  if (d.right.heading) {
    T(slide, d.right.heading, { x: rightX + pad, y: ry, w: innerW, h: 0.30, fontFace: s.body, fontSize: 11.5, bold: true, color: s.accent });
    ry += 0.34;
  }
  if (d.right.items) {
    const rRuns = [];
    d.right.items.forEach((item, i) => {
      const last = i === d.right.items.length - 1;
      if (typeof item === "string") {
        rRuns.push({ text: item, options: { color: s.text, fontSize: 10.5, breakLine: !last, paraSpaceAfter: last ? 0 : 10 } });
      } else {
        rRuns.push({ text: `${item.heading} `, options: { bold: true, color: s.accent, fontSize: 10.5 } });
        rRuns.push({ text: item.text, options: { color: s.text, fontSize: 10.5, breakLine: !last, paraSpaceAfter: last ? 0 : 10 } });
      }
    });
    T(slide, rRuns, { x: rightX + pad, y: ry, w: innerW, h: topY + boxH - ry - 0.14, fontFace: s.body });
  }
  if (d.right.table) {
    const tbl = d.right.table;
    const border = { type: "solid", pt: 0.5, color: s.line };
    const head = tbl.header.map((t, i) => ({
      text: t,
      options: { bold: true, color: s.accent, fill: { color: "000000" }, border, align: i === tbl.header.length - 1 ? "right" : "left" },
    }));
    const body = tbl.rows.map((r, ri) => {
      const isTotal = ri === tbl.rows.length - 1 && tbl.highlightLast;
      return r.map((t, i) => ({
        text: t,
        options: {
          color: isTotal ? s.accent : s.text,
          bold: isTotal || i === r.length - 1,
          fill: { color: isTotal ? "0C1A19" : s.cell },
          border,
          align: i === r.length - 1 ? "right" : "left",
        },
      }));
    });
    const rowH = tbl.rowH || 0.30;
    slide.addTable([head, ...body], {
      x: rightX + pad, y: ry, w: innerW, colW: tbl.colW,
      fontSize: 9.5, fontFace: s.body, rowH, margin: [2, 5, 2, 5], valign: "middle", objectName: "Callout table",
    });
    ry += rowH * (tbl.rows.length + 1) + 0.24;
  }
  if (d.right.footer) {
    T(slide, d.right.footer, { x: rightX + pad, y: ry, w: innerW, h: Math.max(0.4, topY + boxH - ry - 0.12), fontFace: s.body, fontSize: 10, color: s.muted });
  }
  addNote(slide, s, d.note);
}

// Grid of cards (e.g. 3 side by side, or 2x3).
function slideCards(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  const topY = d.lead ? addLead(pres, slide, s, d.lead) : 1.32;
  const botY = d.note ? 4.68 : 4.96;
  const cols = d.cols || 3;
  const rows = Math.ceil(d.cards.length / cols);
  const gapX = 0.24;
  const gapY = 0.22;
  const cardW = (9.0 - gapX * (cols - 1)) / cols;
  const cardH = d.cardH || ((botY - topY - gapY * (rows - 1)) / rows);
  const fontSize = d.fontSize || (rows > 1 ? 10 : 10.5);

  d.cards.forEach((card, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = 0.5 + c * (cardW + gapX);
    const y = topY + r * (cardH + gapY);
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
      x, y, w: cardW, h: cardH, rectRadius: 0.05,
      fill: { color: s.cell }, line: { color: s.line, width: 1 }, objectName: `Card ${idx + 1}`,
    });
    slide.addShape(pres.shapes.RECTANGLE, {
      x: x + 0.14, y: y + 0.02, w: cardW - 0.28, h: 0.035,
      fill: { color: s.accent }, line: { type: "none" }, objectName: `Card bar ${idx + 1}`,
    });
    T(slide, card.heading, { x: x + 0.16, y: y + 0.14, w: cardW - 0.32, h: 0.30, fontFace: s.body, fontSize: 11.5, bold: true, color: s.accent });
    const runs = card.points.map((p, pi) => ({
      text: p,
      options: { breakLine: pi < card.points.length - 1, paraSpaceAfter: rows > 1 ? 5 : 8 },
    }));
    T(slide, runs, { x: x + 0.16, y: y + 0.46, w: cardW - 0.32, h: cardH - 0.56, fontFace: s.body, fontSize, color: s.text });
  });
  addNote(slide, s, d.note);
}

// Flexible table with custom column widths and no first-column blanking.
function slideGridTable(pres, s, d) {
  const slide = pres.addSlide({ masterName: "CONTENT" });
  title(slide, s, d.title);
  const border = { type: "solid", pt: 0.5, color: s.line };
  const head = d.header.map((t) => ({ text: t, options: { bold: true, color: s.accent, fill: { color: "000000" }, border } }));
  const boldCols = new Set(d.boldCols || [0]);
  const mutedCols = new Set(d.mutedCols || []);
  // A cell is a string, { text, color } or an array of { text, color } runs (coloured names).
  const runs = (t) => Array.isArray(t) ? t.map((r) => ({ text: r.text, options: { color: r.color || s.text, bold: true } })) : t;
  const body = d.rows.map((r) => r.map((t, i) => ({
    text: typeof t === "object" && !Array.isArray(t) ? t.text : runs(t),
    options: {
      color: typeof t === "object" && !Array.isArray(t) && t.color ? t.color : mutedCols.has(i) ? s.muted : s.text,
      bold: boldCols.has(i),
      fill: { color: s.cell },
      border,
      fontFace: s.body,
    },
  })));
  slide.addTable([head, ...body], {
    x: 0.5, y: 1.32, w: 9, colW: d.colW,
    fontSize: d.fontSize || 10.5, fontFace: s.body,
    rowH: d.rowH || 0.34, margin: [4, 8, 4, 8], valign: "middle", objectName: "Table",
  });
  addNote(slide, s, d.note);
}

async function build(weekDir, styleKey) {
  const c = require(path.join(weekDir, "content.js"));
  const s = STYLES[styleKey];
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9";
  pres.title = `Weekly update, week ${c.week}`;
  pres.subject = `${c.project}, week ${c.week} (${c.date})`;
  pres.theme = { headFontFace: s.head, bodyFontFace: s.body };
  defineLayout(pres, s, c);
  const types = {
    done: slideDone, image: slideImage, images: slideImages, table: slideTable, questions: slideQuestions, plain: slidePlain,
    split: slideSplit, cards: slideCards, gridTable: slideGridTable,
  };
  for (const d of c.slides) types[d.type](pres, s, d, weekDir);
  const name = path.basename(weekDir);
  const file = path.join(weekDir, `${name}.pptx`);
  await pres.writeFile({ fileName: file });
  await applyTheme(file, themeFor(s));
  return file;
}

(async () => {
  const [week] = process.argv.slice(2);
  if (!week) { console.error("usage: node deck.js <week-folder>"); process.exit(1); }
  console.log(await build(path.resolve(__dirname, "..", week), "scales"));
})();
