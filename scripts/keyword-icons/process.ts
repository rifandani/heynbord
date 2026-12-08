/**
 * Turns the raw Keyword icons into the files that the game shows:
 *
 *   bun scripts/keyword-icons/process.ts
 *
 * - Input: `apps/web/art/keyword-icons/raw/<keyword>.png`, an icon on a flat
 *   magenta background.
 * - Output: `apps/web/art/keyword-icons/<keyword>.png` (the master, 512 px,
 *   transparent) and `apps/web/public/keywords/<keyword>.webp` (128 px).
 *
 * The magenta becomes transparent with a soft edge, and the magenta fringe
 * on the edge pixels goes away.
 */
import { mkdirSync, readdirSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

const ROOT = path.join(import.meta.dirname, "../..");
const ART_DIR = path.join(ROOT, "apps/web/art/keyword-icons");
const RAW_DIR = path.join(ART_DIR, "raw");
const PUBLIC_DIR = path.join(ROOT, "apps/web/public/keywords");

const MASTER_SIZE = 512;
const PUBLIC_SIZE = 128;
/** The empty band round the icon, in % of the image. */
const PADDING = 0.06;

/** The distance from magenta: 0 is magenta, 1 is far from it. */
const keyDistance = (r: number, g: number, b: number): number => {
  // Magenta has a high red and blue and a low green.
  const magenta = Math.min(r, b) - g;
  return 1 - Math.min(1, Math.max(0, (magenta - 40) / 120));
};

const cutOut = async (file: string): Promise<Buffer> => {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let index = 0; index < data.length; index += 4) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    const alpha = keyDistance(r, g, b);
    data[index + 3] = Math.round(alpha * 255);
    if (alpha > 0 && alpha < 1) {
      // Pull the magenta out of a mixed edge pixel.
      const spill = Math.max(0, Math.min(r, b) - g) * (1 - alpha);
      data[index] = Math.max(0, r - spill);
      data[index + 2] = Math.max(0, b - spill);
    }
  }
  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 })
    .png()
    .toBuffer();
};

const processOne = async (name: string, inner: number) => {
  const keyword = path.basename(name, ".png");
  const trimmed = await cutOut(path.join(RAW_DIR, name));
  const margin = (MASTER_SIZE - inner) / 2;
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  const master = await sharp(trimmed)
    .resize(inner, inner, { fit: "contain", background: clear })
    .extend({
      top: Math.floor(margin),
      bottom: Math.ceil(margin),
      left: Math.floor(margin),
      right: Math.ceil(margin),
      background: clear,
    })
    .png()
    .toBuffer();
  await Promise.all([
    sharp(master).toFile(path.join(ART_DIR, `${keyword}.png`)),
    sharp(master)
      .resize(PUBLIC_SIZE, PUBLIC_SIZE)
      .webp({ quality: 90, alphaQuality: 100 })
      .toFile(path.join(PUBLIC_DIR, `${keyword}.webp`)),
  ]);
  console.log(`ok ${keyword}`);
};

const main = async () => {
  mkdirSync(PUBLIC_DIR, { recursive: true });
  const files = readdirSync(RAW_DIR).filter((name) => name.endsWith(".png"));
  const inner = Math.round(MASTER_SIZE * (1 - PADDING * 2));
  await Promise.all(files.map((name) => processOne(name, inner)));
};

await main();
