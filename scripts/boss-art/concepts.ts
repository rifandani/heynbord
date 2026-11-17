import { readFileSync } from "node:fs";
import path from "node:path";

import { rowsOf, splitAt } from "../creature-art/concepts.ts";
import type {
  HeldItem,
  PoseGroup,
  View,
} from "../unit-model/turnaround/turnaround.ts";
import {
  propFileOf,
  propViewsOf,
  VIEWS,
} from "../unit-model/turnaround/turnaround.ts";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const RAW_DIR = path.join(ROOT, "apps/web/art/bosses/raw");
export const REFERENCE_DIR = path.join(ROOT, "apps/web/art/bosses/reference");
export const CONCEPTS = "docs/game/25-boss-illustrations.md";
/** A Boss Turnaround has the same views as a Unit Turnaround. */
export { VIEWS } from "../unit-model/turnaround/turnaround.ts";
export type { View } from "../unit-model/turnaround/turnaround.ts";

export const isView = (key: string): key is View =>
  VIEWS.some((view) => view === key);

export interface BossConcept {
  readonly id: string;
  readonly name: string;
  readonly file: string;
  readonly role: "Region Boss" | "Dungeon Boss";
  readonly race: string;
  readonly fields: ReadonlyMap<string, string>;
}

const REQUIRED = [
  "Role",
  "Place",
  "Race",
  "Class",
  "Subject",
  "Costume",
  "Props",
  "Pose",
  "Palette",
  "Setting",
  "Humor note",
  "Identity reference",
  "Identity note",
] as const;

export const fieldOf = (boss: BossConcept, field: string): string => {
  const value = boss.fields.get(field);
  if (!value) {
    throw new Error(`${boss.id}: missing ${field}`);
  }
  return value;
};

/** The reviewed Markdown briefs are the source, as with Creature Card art. */
export const readBosses = (): readonly BossConcept[] => {
  const text = readFileSync(path.join(ROOT, CONCEPTS), "utf-8");
  const bosses: BossConcept[] = [];
  for (const section of splitAt(text.split("\n"), (line) =>
    line.startsWith("### ")
  )) {
    const match = /^### (?<id>[a-z][A-Za-z]+) — (?<name>.+)$/u.exec(
      section.heading
    );
    if (!match?.groups) {
      continue;
    }
    const { id, name } = match.groups;
    const fields = new Map(rowsOf(section.lines));
    for (const field of REQUIRED) {
      if (!fields.get(field)) {
        throw new Error(`${id}: missing ${field} in ${CONCEPTS}`);
      }
    }
    const role = fields.get("Role");
    if (role !== "Region Boss" && role !== "Dungeon Boss") {
      throw new Error(`${id}: invalid Boss role ${role}`);
    }
    bosses.push({
      id,
      name,
      role,
      fields,
      race: fields.get("Race") ?? "",
      file: id.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`),
    });
  }
  if (
    bosses.length !== 12 ||
    new Set(bosses.map((boss) => boss.id)).size !== 12 ||
    bosses.filter((boss) => boss.role === "Region Boss").length !== 5
  ) {
    throw new Error(
      "Boss briefs must have 5 Region Bosses and 7 different Dungeon Bosses"
    );
  }
  return bosses;
};

export const selectedBosses = (): readonly BossConcept[] => {
  const asked = new Set(process.argv.slice(2));
  const bosses = readBosses();
  for (const name of asked) {
    if (!bosses.some((boss) => boss.file === name)) {
      throw new Error(`Unknown Boss file name: ${name}`);
    }
  }
  return bosses.filter((boss) => asked.size === 0 || asked.has(boss.file));
};

/** The Turnaround of a Boss under ADR-0023: its pose group and its held items. */
export interface BossTurnaround {
  readonly pose: PoseGroup;
  /** Each held item gets a Prop Sheet. Worn items stay on the figure. */
  readonly heldItems: readonly HeldItem[];
  /**
   * A palette limit above the shared limit of the admission, for a Boss
   * Illustration in a strong colored light. The views have a neutral light.
   */
  readonly palette?: { readonly max: number; readonly calibration: string };
}

/**
 * The Bosses with an ADR-0023 Turnaround: square views, a T-pose or a neutral
 * pose with nothing held, a Prop Sheet for each held item and an Illustration
 * Cutout of the front view. A Boss that is not in this table keeps its portrait Turnaround
 * until its ticket adds it here.
 */
const BOSS_TURNAROUNDS = new Map<string, BossTurnaround>([
  [
    // The belt and the coin purse are worn items, so they stay on the figure.
    "baron-brassbelly",
    {
      pose: "biped",
      heldItems: [
        {
          item: "ornate crossbow",
          scale:
            "From the butt of the stock to the front tip, it is about half of his height, with his hat. The bow is about as wide as his shoulders. The grip fits one gloved fist.",
          stance: "level",
          detail:
            "Copy the crossbow of the Boss Illustration. The stock is long, dark red-brown wood, with gold scroll inlay along its sides and a flat steel rail along its top. The bow limbs are dark brown-bronze, with gold scroll inlay, gold edges and small gold knobs at the tips. The bow is a deep recurve: from the center at the front, the limbs sweep back, and the tips are about one third of the stock length behind the center. The string is tan twisted cord. The latch on top of the stock is steel. The trigger is a large steel loop under the stock, below the latch. The nose of the stock goes a little in front of the bow, with a gold end fitting and a gold ring that hangs under it. The crossbow is loaded, as he carries it to collect a toll: one bolt with a brass head and red and cream fletching lies on the steel rail.",
        },
      ],
      palette: {
        max: 0.32,
        calibration:
          "The Boss Illustration is in strong warm sunlight. On 2026-11-17 his portrait views of 2026-11-11 measured 0.097 to 0.155, and the reviewed ADR-0023 views, detail sheet and Prop Sheet 0.152 to 0.304; against the illustration with the loaded bolt, the detail sheet measures 0.312. The maintainer chose a per-Boss limit.",
      },
    },
  ],
]);

/** The ADR-0023 Turnaround of a Boss, or `undefined` for a portrait Turnaround. */
export const turnaroundOf = (boss: {
  readonly file: string;
}): BossTurnaround | undefined => BOSS_TURNAROUNDS.get(boss.file);

/** The asset keys of the Prop Sheets of a Boss: `prop-ornate-crossbow-front`. */
const propKeysOf = (boss: { readonly file: string }): string[] =>
  (turnaroundOf(boss)?.heldItems ?? []).flatMap((held) =>
    propViewsOf(held).map((view) => propFileOf(held.item, view))
  );

/** Every asset of the review record of a Boss, in the order of the contact sheet. */
export const assetKeysOf = (boss: { readonly file: string }): string[] => [
  "illustration",
  "cutout",
  ...VIEWS,
  ...propKeysOf(boss),
];
