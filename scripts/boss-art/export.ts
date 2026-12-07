import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

import {
  mountFileOf,
  propFileOf,
  propViewsOf,
  VIEW_SIZE,
  VIEWS,
} from "../unit-model/turnaround/turnaround.ts";
import {
  assetKeysOf,
  RAW_DIR,
  readBosses,
  REFERENCE_DIR,
  ROOT,
  turnaroundOf,
} from "./concepts.ts";

const [name, asset = "illustration"] = process.argv.slice(2);
const boss = readBosses().find((item) => item.file === name);
if (!boss || !assetKeysOf(boss).includes(asset)) {
  throw new Error(
    `Usage: bun boss:export <boss-file-name> [${boss ? assetKeysOf(boss).join("|") : "illustration|cutout|front|three-quarter|side|back|details|prop-<item>-<view>"}]`
  );
}
const turnaround = turnaroundOf(boss);
if (asset !== "illustration" && !turnaround) {
  throw new Error(
    `${boss.name}: add the Boss to BOSS_TURNAROUNDS before its ADR-0023 Turnaround`
  );
}
const directory = path.join(REFERENCE_DIR, boss.file);
const recordPath = path.join(directory, "review.json");
const record = JSON.parse(readFileSync(recordPath, "utf-8"));
if (
  asset !== "illustration" &&
  record.assets.illustration.approval !== "approved" &&
  !(
    record.assets.illustration.referenceSelection?.status === "selected" &&
    record.assets.illustration.referenceSelection?.sha256 ===
      record.assets.illustration.sha256
  )
) {
  throw new Error(
    `${boss.name}: approve or select the exact main illustration before exporting ${asset}`
  );
}
const raw = path.join(RAW_DIR, boss.file, `${asset}.png`);
const bytes = readFileSync(raw);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const previous = record.assets[asset];
const source = path.join(directory, `${asset}-${sha256.slice(0, 12)}.png`);
const promptPath = source.replace(/\.png$/u, ".prompt.txt");
const promptBytes = readFileSync(
  path.join(RAW_DIR, boss.file, `${asset}-prompt.txt`)
);
const metadata = await sharp(bytes).metadata();
if (metadata.format !== "png") {
  throw new Error(`${raw}: expected PNG`);
}
if (asset === "cutout") {
  const stats = await sharp(bytes).stats();
  if (!metadata.hasAlpha || stats.isOpaque) {
    throw new Error(`${raw}: Illustration Cutout must have transparent pixels`);
  }
}
if (!existsSync(source)) {
  copyFileSync(raw, source);
  writeFileSync(promptPath, promptBytes);
}
const exported = source.replace(/\.png$/u, ".webp");
if (asset === "illustration") {
  if (!existsSync(exported)) {
    await sharp(bytes)
      .resize(600, 800, { fit: "cover" })
      .webp({ quality: 90 })
      .toFile(exported);
  }
} else {
  // ADR-0023: a square view from the Real-ESRGAN upscale of ADR-0022, next to
  // its raw PNG. A plain enlargement is not allowed, so this script only copies it.
  const upscaled = raw.replace(/\.png$/u, ".webp");
  if (!existsSync(upscaled)) {
    throw new Error(
      `${upscaled}: missing. Upscale ${asset}.png with Real-ESRGAN to ${VIEW_SIZE.width} × ${VIEW_SIZE.height} first.`
    );
  }
  const { width, height, hasAlpha } = await sharp(upscaled).metadata();
  if (width !== VIEW_SIZE.width || height !== VIEW_SIZE.height) {
    throw new Error(
      `${upscaled}: ${width} × ${height}. Required: ${VIEW_SIZE.width} × ${VIEW_SIZE.height}.`
    );
  }
  if (asset === "cutout" && !hasAlpha) {
    throw new Error(
      `${upscaled}: the Illustration Cutout WebP must keep its alpha`
    );
  }
  copyFileSync(upscaled, exported);
}
const same = previous?.sha256 === sha256;
record.assets[asset] = {
  status: "generated",
  approval: same ? previous.approval : "pending",
  source: path.relative(ROOT, source),
  sha256,
  export: path.relative(ROOT, exported),
  exportSha256: createHash("sha256")
    .update(readFileSync(exported))
    .digest("hex"),
  width: metadata.width,
  height: metadata.height,
  generator:
    asset === "illustration"
      ? "built-in image_gen"
      : "Codex gpt-6.1-sol image tool, Real-ESRGAN x4plus upscale",
  prompt: path.relative(ROOT, promptPath),
  promptSha256: createHash("sha256")
    .update(readFileSync(promptPath))
    .digest("hex"),
  illustrationSha256:
    asset === "illustration" ? null : record.assets.illustration.sha256,
};
// The same image keeps its review, for example after a new Boss Illustration
// that a reviewer has compared with it.
if (same && previous.visualReview) {
  record.assets[asset].visualReview = previous.visualReview;
}
if (turnaround) {
  record.turnaround = "ADR-0023";
  record.pose = turnaround.pose;
  record.propSheets = turnaround.heldItems.map((held) => ({
    item: held.item,
    stance: held.stance ?? "upright",
    scale: held.scale,
    views: Object.fromEntries(
      propViewsOf(held).map((view) => [view, propFileOf(held.item, view)])
    ),
  }));
  if (turnaround.mount) {
    record.mount = {
      item: turnaround.mount.item,
      scale: turnaround.mount.scale,
      views: Object.fromEntries(VIEWS.map((view) => [view, mountFileOf(view)])),
    };
  }
}
if (asset === "illustration" && !same) {
  for (const dependent of assetKeysOf(boss).filter(
    (key) => key !== "illustration"
  )) {
    if (record.assets[dependent]?.status === "generated") {
      record.assets[dependent].approval = "pending";
      record.assets[dependent].status = "stale-source";
    }
  }
}
writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
console.log(
  `${boss.name}: saved ${asset}, approval ${record.assets[asset].approval}`
);
console.log(path.relative(ROOT, source));
console.log(path.relative(ROOT, exported));
