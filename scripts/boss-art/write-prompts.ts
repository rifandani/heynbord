import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { writeImageGrid } from "../art-helpers.ts";
import {
  mountFileOf,
  propFileOf,
  propViewsOf,
} from "../unit-model/turnaround/turnaround.ts";
import {
  assetKeysOf,
  CONCEPTS,
  fieldOf,
  RAW_DIR,
  REFERENCE_DIR,
  ROOT,
  selectedBosses,
  turnaroundOf,
  VIEWS,
} from "./concepts.ts";
import {
  cutoutPromptOf,
  illustrationPromptOf,
  mountPromptOf,
  promptFileOf,
  propPromptOf,
  turnaroundPromptOf,
} from "./prompts.ts";

// Use the same golden Human references as the Creature Card prompt writer.
const GOLDEN = [
  "human/militia-recruit",
  "human/iron-bulwark",
  "human/dawn-cleric",
  "human/crossbow-guard",
];
const RACE_REFERENCE = new Map<string, readonly string[]>([
  ["human", []],
  ["goblin", ["goblin/boss-snikkit", "goblin/scrap-plate-guard"]],
  ["elf", ["elf/rootbound-guard", "elf/dewkeeper"]],
  ["feral", ["feral/cave-bear", "feral/mountain-colossus"]],
  ["orc", ["orc/scrap-raider", "orc/tusk-brute"]],
  ["undead", ["undead/graveyard-drudge", "undead/lantern-widow"]],
]);

const legacy = path.join(REFERENCE_DIR, "legacy/stop-3.webp");
mkdirSync(path.dirname(legacy), { recursive: true });
// Preserve the established identities before the Dungeon 3 repaint replaces them.
if (!existsSync(legacy)) {
  copyFileSync(path.join(ROOT, "apps/web/public/dungeons/stop-3.webp"), legacy);
}

const bosses = selectedBosses();
const style = path.join(RAW_DIR, "style");
mkdirSync(style, { recursive: true });
await Promise.all(
  [...new Set(bosses.map((boss) => boss.race.toLowerCase()))].map(
    async (race) => {
      const references = RACE_REFERENCE.get(race);
      if (!references) {
        throw new Error(`No style references for ${race}`);
      }
      await writeImageGrid({
        root: ROOT,
        images: [...GOLDEN, ...references].map(
          (file) => `apps/web/public/creature/${file}.webp`
        ),
        output: path.join(style, `${race}.png`),
        tile: { width: 300, height: 400 },
        columns: 4,
      });
    }
  )
);

for (const boss of bosses) {
  const raw = path.join(RAW_DIR, boss.file);
  const reference = path.join(REFERENCE_DIR, boss.file);
  mkdirSync(raw, { recursive: true });
  mkdirSync(reference, { recursive: true });
  const prompts = promptFileOf(boss);
  writeFileSync(path.join(reference, "prompts.md"), prompts);
  writeFileSync(path.join(raw, "prompts.md"), prompts);
  writeFileSync(
    path.join(raw, "illustration-prompt.txt"),
    `${illustrationPromptOf(boss)}\n`
  );
  const turnaround = turnaroundOf(boss);
  if (turnaround) {
    writeFileSync(
      path.join(raw, "cutout-prompt.txt"),
      `${cutoutPromptOf(boss)}\n`
    );
    for (const view of VIEWS) {
      writeFileSync(
        path.join(raw, `${view}-prompt.txt`),
        `${turnaroundPromptOf(boss, view)}\n`
      );
    }
    for (const held of turnaround.heldItems) {
      for (const view of propViewsOf(held)) {
        writeFileSync(
          path.join(raw, `${propFileOf(held.item, view)}-prompt.txt`),
          `${propPromptOf(boss, held, view)}\n`
        );
      }
    }
    if (turnaround.mount) {
      for (const view of VIEWS) {
        writeFileSync(
          path.join(raw, `${mountFileOf(view)}-prompt.txt`),
          `${mountPromptOf(boss, view)}\n`
        );
      }
    }
  }
  const review = path.join(reference, "review.json");
  if (!existsSync(review)) {
    writeFileSync(
      review,
      `${JSON.stringify(
        {
          bossId: boss.id,
          name: boss.name,
          role: boss.role,
          brief: CONCEPTS,
          identityReference: fieldOf(boss, "Identity reference"),
          styleReference: `apps/web/art/bosses/raw/style/${boss.race.toLowerCase()}.png`,
          assets: Object.fromEntries(
            assetKeysOf(boss).map((asset) => [
              asset,
              {
                status: "not-generated",
                approval: "pending",
                source: null,
                sha256: null,
              },
            ])
          ),
        },
        null,
        2
      )}\n`
    );
  }
}
console.log(
  `Wrote prompts for ${bosses.length} Bosses. Existing review records were preserved.`
);
