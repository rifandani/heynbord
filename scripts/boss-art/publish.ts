import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { writeImageGrid } from "../art-helpers.ts";
import {
  assetKeysOf,
  readBosses,
  REFERENCE_DIR,
  ROOT,
  turnaroundOf,
} from "./concepts.ts";

interface FaceCrop {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/** Face centers and square widths, measured as fractions of each source image. */
const FACE_CROPS = new Map<string, FaceCrop>([
  ["baron-brassbelly", { x: 0.485, y: 0.215, width: 0.26 }],
  ["boss-snikkit", { x: 0.54, y: 0.33, width: 0.34 }],
  ["lady-glimmerbough", { x: 0.51, y: 0.16, width: 0.28 }],
  ["old-bramble", { x: 0.57, y: 0.25, width: 0.34 }],
  ["queen-marrow", { x: 0.53, y: 0.16, width: 0.26 }],
  ["foreman-gritjaw", { x: 0.53, y: 0.18, width: 0.32 }],
  ["rootwarden-sylla", { x: 0.49, y: 0.16, width: 0.27 }],
  ["abbot-knell", { x: 0.54, y: 0.21, width: 0.29 }],
  ["seer-vell", { x: 0.41, y: 0.18, width: 0.28 }],
  ["captain-tamsin-lockbolt", { x: 0.4, y: 0.12, width: 0.27 }],
  ["rootkeeper-torv", { x: 0.44, y: 0.14, width: 0.28 }],
  ["archivist-nera-quill", { x: 0.44, y: 0.17, width: 0.29 }],
]);

const output = path.join(ROOT, "apps/web/public/bosses");
mkdirSync(output, { recursive: true });
const hashOf = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

const published = await Promise.all(
  readBosses().map(async (boss) => {
    const record = JSON.parse(
      readFileSync(path.join(REFERENCE_DIR, boss.file, "review.json"), "utf-8")
    );
    const main = record.assets.illustration;
    if (
      main.status !== "generated" ||
      (main.approval !== "approved" &&
        (main.referenceSelection?.status !== "selected" ||
          main.referenceSelection.sha256 !== main.sha256))
    ) {
      throw new Error(
        `${boss.name}: select the current main illustration before publication`
      );
    }
    const source = path.join(ROOT, main.source);
    const bytes = readFileSync(source);
    if (hashOf(bytes) !== main.sha256) {
      throw new Error(`${boss.name}: stale main image`);
    }
    const metadata = await sharp(bytes).metadata();
    const face = FACE_CROPS.get(boss.file);
    if (!face || !metadata.width || !metadata.height) {
      throw new Error(`${boss.name}: missing face crop or image dimensions`);
    }
    const size = Math.round(metadata.width * face.width);
    const crop = {
      left: Math.max(
        0,
        Math.min(
          metadata.width - size,
          Math.round(metadata.width * face.x - size / 2)
        )
      ),
      top: Math.max(
        0,
        Math.min(
          metadata.height - size,
          Math.round(metadata.height * face.y - size / 2)
        )
      ),
      width: size,
      height: size,
    };
    const portrait = await sharp(bytes)
      .extract(crop)
      .resize(128, 128)
      .webp({ quality: 88 })
      .toBuffer();
    const exported = readFileSync(path.join(ROOT, main.export));
    const fullName = `${boss.file}-${hashOf(exported).slice(0, 12)}.webp`;
    const faceName = `${boss.file}-portrait-${hashOf(portrait).slice(0, 12)}.webp`;
    if (!existsSync(path.join(output, fullName))) {
      copyFileSync(path.join(ROOT, main.export), path.join(output, fullName));
    }
    writeFileSync(path.join(output, faceName), portrait);
    for (const [file, hash, extra] of [
      [fullName, hashOf(exported), {}],
      [faceName, hashOf(portrait), { crop }],
    ] as const) {
      writeFileSync(
        path.join(output, `${file}.json`),
        `${JSON.stringify({ bossId: boss.id, source: main.source, sourceSha256: main.sha256, sha256: hash, prompt: main.prompt, generator: main.generator, humanApproval: main.approval, ...extra }, null, 2)}\n`
      );
    }
    const assets = assetKeysOf(boss).map((key) => record.assets[key]);
    if (assets.every((asset) => asset?.status === "generated")) {
      await writeImageGrid({
        root: ROOT,
        images: assets.map((asset) => asset.source),
        output: path.join(REFERENCE_DIR, boss.file, "contact-sheet.png"),
        tile: { width: 300, height: 400 },
        columns: 4,
        // The ADR-0023 views are square, so a cover crop cuts the T-pose arms.
        fit: turnaroundOf(boss) ? "contain" : "cover",
      });
    }
    return {
      id: boss.id,
      source: main.source,
      files: {
        illustration: `/bosses/${fullName}`,
        portrait: `/bosses/${faceName}`,
      },
    };
  })
);
const manifest = new Map(published.map((entry) => [entry.id, entry.files]));
const mains = published.map((entry) => entry.source);
const portraits = published.map(
  (entry) => `apps/web/public${entry.files.portrait}`
);
writeFileSync(
  path.join(ROOT, "apps/web/src/features/battle/boss-art.manifest.json"),
  `${JSON.stringify(Object.fromEntries(manifest), null, 2)}\n`
);
await Promise.all([
  writeImageGrid({
    root: ROOT,
    images: mains,
    output: path.join(REFERENCE_DIR, "illustrations-contact-sheet.png"),
    tile: { width: 300, height: 400 },
    columns: 4,
  }),
  writeImageGrid({
    root: ROOT,
    images: portraits,
    output: path.join(REFERENCE_DIR, "portraits-contact-sheet.png"),
    tile: { width: 192, height: 192 },
    columns: 4,
  }),
]);
console.log(
  `Published ${manifest.size} Boss paintings and face crops with file hashes and provenance.`
);
