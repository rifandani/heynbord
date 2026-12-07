import { readFileSync } from "node:fs";
import path from "node:path";

import {
  propFileOf,
  propViewsOf,
} from "../unit-model/turnaround/turnaround.ts";
import {
  assetKeysOf,
  fieldOf,
  isView,
  mountViewOf,
  RAW_DIR,
  readBosses,
  REFERENCE_DIR,
  ROOT,
  turnaroundOf,
} from "./concepts.ts";
import {
  cutoutPromptOf,
  illustrationPromptOf,
  mountPromptOf,
  propPromptOf,
  turnaroundPromptOf,
} from "./prompts.ts";

const [phase] = process.argv.slice(2);
if (phase !== "main" && phase !== "references") {
  throw new Error("Usage: bun scripts/boss-art/jobs.ts <main|references>");
}
const pilots = ["baron-brassbelly", "captain-tamsin-lockbolt"].map((name) => {
  const record = JSON.parse(
    readFileSync(path.join(REFERENCE_DIR, name, "review.json"), "utf-8")
  );
  return path.join(ROOT, record.assets.illustration.source);
});
const jobs = readBosses().flatMap((boss) => {
  const record = JSON.parse(
    readFileSync(path.join(REFERENCE_DIR, boss.file, "review.json"), "utf-8")
  );
  const turnaround = turnaroundOf(boss);
  const assets =
    phase === "main"
      ? ["illustration"]
      : assetKeysOf(boss).filter((asset) => asset !== "illustration");
  if (
    phase === "references" &&
    record.assets.illustration.status !== "generated"
  ) {
    return [];
  }
  return assets
    .filter((asset) => record.assets[asset]?.status !== "generated")
    .map((asset) => {
      const identity = fieldOf(boss, "Identity reference");
      const main = asset === "illustration";
      const [held] = turnaround.heldItems.flatMap((item) =>
        propViewsOf(item).flatMap((view) =>
          propFileOf(item.item, view) === asset ? [{ item, view }] : []
        )
      );
      const mountView = mountViewOf(asset);
      const prompt = main
        ? illustrationPromptOf(boss)
        : held
          ? propPromptOf(boss, held.item, held.view)
          : mountView
            ? mountPromptOf(boss, mountView)
            : isView(asset)
              ? turnaroundPromptOf(boss, asset)
              : cutoutPromptOf(boss);
      const references = main
        ? [
            ...pilots,
            path.join(RAW_DIR, "style", `${boss.race.toLowerCase()}.png`),
            ...(identity === "none" ? [] : [path.join(ROOT, identity)]),
          ]
        : asset === "cutout"
          ? [path.join(RAW_DIR, boss.file, "front.png")]
          : [path.join(ROOT, record.assets.illustration.source)];
      return {
        key: `${boss.file}/${asset}`,
        file: boss.file,
        asset,
        prompt,
        references,
        transparent: asset === "cutout",
      };
    });
});
console.log(JSON.stringify(jobs));
