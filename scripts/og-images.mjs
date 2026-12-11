// Generates each case study's social preview (Open Graph / Twitter card):
// public/og/work/<slug>.jpg, 1200x630, the project's cover screenshot beside
// its name and category, in the site's colors. The images are committed; run
// this again after adding a case study or changing a cover or name.
//
//   npm run og:images
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { createServer } from "vite";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "public", "og", "work");
const W = 1200;
const H = 630;

// The site's tokens (src/index.css @theme)
const COLOR = { bg: "#08060d", surface: "#1b1529", ink: "#f5f1fb", muted: "#c9c0d9", accent: "#c4b5fd", violet: "#8b5cf6" };
const FONTS = {
  display: { file: join(ROOT, "public/fonts/space-grotesk-latin.woff2"), family: "Space Grotesk" },
  sans: { file: join(ROOT, "public/fonts/work-sans-latin.woff2"), family: "Work Sans" },
  mono: { file: join(ROOT, "public/fonts/jetbrains-mono-latin.woff2"), family: "JetBrains Mono" },
};

const escape = (/** @type {string} */ s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Background: the page color, a violet glow and the engineering grid */
function backdrop() {
  const lines = [];
  for (let x = 0; x <= W; x += 48) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}"/>`);
  for (let y = 0; y <= H; y += 48) lines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <radialGradient id="glow" cx="78%" cy="40%" r="70%">
        <stop offset="0" stop-color="${COLOR.violet}" stop-opacity="0.32"/>
        <stop offset="1" stop-color="${COLOR.violet}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="${COLOR.bg}"/>
    <g stroke="#c4b5fd" stroke-opacity="0.06" stroke-width="1">${lines.join("")}</g>
    <rect width="${W}" height="${H}" fill="url(#glow)"/>
  </svg>`);
}

/**
 * A line or paragraph of text, rendered by Pango with the site's own font
 *
 * @param {string} text
 * @param {{ font: keyof typeof FONTS; size: number; color: string; width: number; weight?: number; spacing?: number }} o
 */
async function text(text, { font, size, color, width, weight = 400, spacing = 0 }) {
  const { file, family } = FONTS[font];
  const markup = `<span foreground="${color}" font_weight="${weight}" letter_spacing="${spacing * 1024}">${escape(text)}</span>`;
  return sharp({ text: { text: markup, font: `${family} ${size}px`, fontfile: file, width, dpi: 72, rgba: true, wrap: "word" } }).png().toBuffer({ resolveWithObject: true });
}

/**
 * The cover screenshot in a rounded frame with a faint border
 *
 * @param {string} file
 * @param {number} maxW
 * @param {number} maxH
 */
async function framedScreen(file, maxW, maxH) {
  const { data, info } = await sharp(file).resize({ width: maxW, height: maxH, fit: "inside" }).png().toBuffer({ resolveWithObject: true });
  const r = 16;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect width="${info.width}" height="${info.height}" rx="${r}"/></svg>`);
  const border = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect x="0.5" y="0.5" width="${info.width - 1}" height="${info.height - 1}" rx="${r}" fill="none" stroke="#c4b5fd" stroke-opacity="0.35"/></svg>`);
  const body = await sharp(data).composite([{ input: mask, blend: "dest-in" }, { input: border }]).png().toBuffer();
  return { body, width: info.width, height: info.height };
}

/** @param {import("../src/content/types").CaseStudy} study */
async function render(study) {
  const pad = 64;
  const textW = 470;
  const screenFile = join(ROOT, study.cover.src.replace(/^\//, "").split("?")[0]);
  const screen = await framedScreen(screenFile, W - pad - textW - pad - 24, H - 2 * 96);

  const eyebrow = await text(study.kind === "website" ? "CUSTOM-CODED WEBSITE" : "CUSTOM SOFTWARE", { font: "mono", size: 20, color: COLOR.accent, width: textW, weight: 500, spacing: 2 });
  const name = await text(study.name, { font: "display", size: study.name.length > 18 ? 56 : 66, color: COLOR.ink, width: textW, weight: 700 });
  const category = await text(study.category, { font: "sans", size: 28, color: COLOR.muted, width: textW });
  const brand = await text("Solid Code Solutions", { font: "display", size: 26, color: COLOR.ink, width: textW, weight: 600 });
  const logo = await sharp(join(ROOT, "public/solid-code-solutions-llc-logo.png")).resize({ height: 44 }).png().toBuffer({ resolveWithObject: true });

  // Eyebrow, name and category stacked from the top; the brand along the bottom
  let y = 120;
  const layers = [{ input: eyebrow.data, left: pad, top: y }];
  y += eyebrow.info.height + 22;
  layers.push({ input: name.data, left: pad, top: y });
  y += name.info.height + 20;
  layers.push({ input: category.data, left: pad, top: y });
  layers.push({ input: logo.data, left: pad, top: H - pad - logo.info.height });
  layers.push({ input: brand.data, left: pad + logo.info.width + 14, top: H - pad - logo.info.height + Math.round((logo.info.height - brand.info.height) / 2) });
  layers.push({ input: screen.body, left: W - pad - screen.width, top: Math.round((H - screen.height) / 2) });

  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, `${study.slug}.jpg`);
  await sharp(backdrop()).composite(layers).jpeg({ quality: 84, mozjpeg: true }).toFile(out);
  return out;
}

// Load the content through Vite so its image imports resolve to source files
const vite = await createServer({ root: ROOT, logLevel: "error", server: { middlewareMode: true }, appType: "custom" });
try {
  const { CASE_STUDIES } = await vite.ssrLoadModule("/src/content/work.ts");
  for (const study of CASE_STUDIES) console.log(`  ${await render(study)}`);
} finally {
  await vite.close();
}
