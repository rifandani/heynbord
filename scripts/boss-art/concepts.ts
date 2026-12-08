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
   * Palette limits above the shared limit of the admission, for a Boss
   * Illustration in a strong colored light. The views have a neutral light.
   * `propMax` is the limit of the Prop Sheets: the illustration shows a held
   * item in few pixels, so its palette has few of the true colors of that item.
   */
  readonly palette?: {
    readonly max?: number;
    readonly propMax?: number;
    readonly calibration: string;
  };
}

/**
 * The ADR-0023 Turnaround of each Boss: square views, a T-pose or a neutral
 * pose with nothing held, a Prop Sheet for each held item and an Illustration
 * Cutout of the front view.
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
  [
    // Gilda Gleamgrab is a new character, not Creature Card goblin.bossSnikkit
    // (ADR-0062). The rock crown, the apron and the paint pot on her belt are worn items.
    "gilda-gleamgrab",
    {
      pose: "biped",
      heldItems: [
        {
          item: "paint brush",
          scale:
            "From the end of the handle to the tip of the bristles, it is a little taller than she is. The head of bristles is about as wide as her head. The handle fits one gloved hand.",
          detail:
            "Copy the brush of the Boss Illustration: a long, straight handle of warm brown wood with a brass band under the bristles, and a large, flat head of thick bristles that are wet with bright gold paint. Drips of gold paint run down the brass band and the top of the handle.",
        },
        {
          item: "sling",
          scale:
            "From the end of one cord to the end of the other cord, it is about as long as her arm. The pouch holds one rock about as large as her fist.",
          detail:
            "Copy the sling of the Boss Illustration: two thin brown leather cords and a small leather pouch between them. The pouch holds one round red rock that is painted gold, with a drip of wet paint on it.",
        },
      ],
      palette: {
        max: 0.15,
        propMax: 0.16,
        calibration:
          "The Boss Illustration is in strong warm sunlight, and its wet gold paint has a strong gloss. On 2026-12-08 the gate measured the three-quarter view at 0.14, the paint brush back at 0.123 and the sling Prop Sheet at 0.141 to 0.153 (the sling side after one global Lab correction toward the illustration). The other views pass the shared limit.",
      },
    },
  ],
  [
    // The leaf mantle, the belt, the gold brooch and the belt pouch are worn items.
    "lady-glimmerbough",
    {
      pose: "biped",
      heldItems: [
        {
          item: "root-wood staff",
          scale:
            "From the foot to the top of the mushroom cap, it is a little taller than she is. The cap is about twice as wide as her head. The shaft fits one hand.",
          detail:
            "Copy the staff of the Boss Illustration: a slender shaft of warm brown root wood, made of two or three thin roots that twist around each other, with small violet glowcap mushrooms that grow on it. At the top, curling roots hold one broad, round mushroom cap: pale violet on top, with a soft cyan glow under it.",
        },
      ],
      palette: {
        propMax: 0.17,
        calibration:
          "On 2026-12-07 the staff Prop Sheet measured 0.355 to 0.466, and 0.144 to 0.165 after one global Lab correction toward the illustration (chroma x0.75), which its record gives. The Boss Illustration shows the staff in sunlight and in few pixels, so the bright cyan glow and the violet of the cap are rare in its palette. The views measure 0.055 to 0.114.",
      },
    },
  ],
  [
    // His branch arms, root feet, moss beard and leaf crown are parts of his body (ADR-0023).
    "old-bramble",
    { pose: "biped", heldItems: [] },
  ],
  [
    // The feathered collar, the crown and the belt chains are worn items.
    "queen-marrow",
    {
      pose: "biped",
      heldItems: [
        {
          item: "slender staff",
          scale:
            "From the foot spike to the top of its head, it is about as tall as she is, with her crown. The shaft fits one hand.",
          detail:
            "Copy the staff of the Boss Illustration: a dark shaft with an old gold spiral band along it and gold rings, a long pointed gold foot, and at the top a cage of branching gold prongs, like her crown, that holds one small glowing green crystal.",
        },
      ],
      palette: {
        max: 0.14,
        propMax: 0.15,
        calibration:
          "The Boss Illustration is in strong warm sunlight. Her portrait views of 2026-11-11 measured 0.158 to 0.237 (#211). On 2026-12-07 the side view measured 0.137, the back view 0.121 and the staff Prop Sheet up to 0.143; the other views pass the shared limit.",
      },
    },
  ],
  [
    // The hard hat with its lamp, the belt with its pouch and tools, and the gloves are worn items.
    "foreman-gritjaw",
    {
      pose: "biped",
      heldItems: [
        {
          item: "sledgehammer",
          scale:
            "From the bottom of the head to the end of the handle, it is a little more than half of his height. The head is a block about as long as his forearm. The handle fits one gloved fist.",
          detail:
            "Copy the hammer of the Boss Illustration: a battered, rough grey iron head with rivets and dents, fixed to a thick wooden handle by a riveted iron collar. Leather straps and copper bands wrap the handle, with a wider band at its top end.",
        },
      ],
    },
  ],
  [
    // The quiver on her back, the satchel, the belt and the bracers are worn items.
    "rootwarden-sylla",
    {
      pose: "biped",
      heldItems: [
        {
          item: "longbow",
          scale:
            "From tip to tip, it is about as tall as she is. The grip fits one hand.",
          detail:
            "Copy the longbow of the Boss Illustration: living root wood, twisted brown roots with green vines and small leaves along the limbs, a wrapped leather grip, and one tiny new leaf that grows from the bow above the grip. It is strung: one thin string goes from one tip to the other tip.",
        },
      ],
      palette: {
        max: 0.13,
        propMax: 0.19,
        calibration:
          "The Boss Illustration is in strong golden sunlight in a mine passage. On 2026-12-07, after a global Lab correction, the detail sheet measured 0.123 and the longbow Prop Sheet 0.168 to 0.188; the other views pass the shared limit. The illustration shows the bow in few pixels, with its leaves in sunlight.",
      },
    },
  ],
  [
    // The belt with its pouch, the chain and the small censer, and the medallion collar are worn items.
    "abbot-knell",
    {
      pose: "biped",
      heldItems: [
        {
          item: "bronze hand bell",
          scale:
            "From the end of the handle to the top of the crown knob, it is about as long as his forearm and hand. The mouth of the bell is about as wide as his head.",
          detail:
            "Copy the bell of the Boss Illustration: a polished bronze bell with fleur-de-lis shapes raised on its side and a small crown-shaped knob on top. The mouth opens down. A turned wooden handle comes out of the mouth: it goes up into the bell, and a round bronze ball sits on it at the mouth.",
        },
      ],
      palette: {
        max: 0.15,
        calibration:
          "The Boss Illustration mixes strong warm sunlight with a cold blue ice light. On 2026-12-07 the front view measured 0.145, the back view 0.143 and the detail sheet 0.148; the other views and the bell Prop Sheet pass the shared limit.",
      },
    },
  ],
  [
    // The fur mantle, the belt with its pouches and the bracers are worn items. The yeti cub is a scene companion.
    "seer-vell",
    {
      pose: "biped",
      heldItems: [
        {
          item: "ice-crystal staff",
          scale:
            "From the foot to the top of the crystal, it is about one and one fifth of her height. The shaft fits one hand.",
          detail:
            "Copy the staff of the Boss Illustration: a dark brown wooden shaft with a silver spiral band along it and a silver foot cap. At the top, curled silver prongs hold a cluster of pale blue ice crystals, with one large point. A small ice crystal hangs from the head on a short silver chain.",
        },
      ],
    },
  ],
  [
    // The ring of vault keys at her hip, the shoulder guard and the belts are worn items.
    "captain-tamsin-lockbolt",
    {
      pose: "biped",
      heldItems: [
        {
          item: "mechanical crossbow",
          scale:
            "From the butt of the stock to the head of the bolt, it is about half of her height. The bow is about as wide as her shoulders. The grip fits one gloved hand.",
          stance: "level",
          detail:
            "Copy the crossbow of the Boss Illustration. The stock is dark red-brown wood with brass bands and brass rails. A brass gear wheel is on the right side of the stock, in front of the latch. A steel rail runs along the top. The bow is grey steel, a recurve, with brass end caps at the tips. The string is tan cord. The crossbow is loaded: one bolt with a steel head lies on the rail, and its head is in front of the bow.",
        },
      ],
    },
  ],
  [
    // The root armor, the copper clamps and the belt are worn items.
    "rootkeeper-torv",
    {
      pose: "biped",
      heldItems: [
        {
          item: "root shield",
          scale:
            "From its top to its point, it is about as tall as from his knees to his chin. It is about as wide as his shoulders.",
          detail:
            "Copy the shield of the Boss Illustration: a kite shield of thick living roots that weave together, with patches of moss and small leaves, held by riveted copper bands across it and along its edge. The back has a copper arm strap and a hand grip.",
        },
        {
          item: "root-wood blade",
          scale:
            "From the pommel to the point, it is about as long as his arm from the elbow to the fingertips. The grip fits one hand.",
          detail:
            "Copy the blade of the Boss Illustration: a grip of twisted root with a copper ring at each end, and a broad, flat blade of hard pale root wood with a fine grain, a sharp point and a little moss near the grip. It is one clean shape, with no loose roots.",
        },
      ],
    },
  ],
  [
    // The belt, the satchel and the sealed ink bottle on the belt are worn items.
    "archivist-nera-quill",
    {
      pose: "biped",
      heldItems: [
        {
          item: "quill-tipped staff",
          scale:
            "From the foot to the tip of the feather, it is a little taller than she is. The shaft fits one hand.",
          detail:
            "Copy the staff of the Boss Illustration: a straight polished brown wooden shaft with brass rings, a long brass foot cap, and at the top a brass collar with a small brass ring that holds one large cream quill feather.",
        },
        {
          item: "floating ledger",
          scale:
            "Closed, it is about one fifth of her height tall and a little less wide, and about as thick as her hand is wide.",
          detail:
            "Copy the ledger of the Boss Illustration: a large closed book with plain red-brown leather covers, brass corner caps and a brass-buckled leather strap that holds it closed. The covers and the page edges have no letters, symbols or marks. It stands upright on its bottom edge, with no glow.",
        },
      ],
    },
  ],
]);

/** The ADR-0023 Turnaround of a Boss. Every Boss has one. */
export const turnaroundOf = (boss: {
  readonly file: string;
}): BossTurnaround => {
  const turnaround = BOSS_TURNAROUNDS.get(boss.file);
  if (!turnaround) {
    throw new Error(`${boss.file}: no entry in BOSS_TURNAROUNDS`);
  }
  return turnaround;
};

/** The asset keys of the Prop Sheets of a Boss: `prop-ornate-crossbow-front`. */
const propKeysOf = (boss: { readonly file: string }): string[] =>
  turnaroundOf(boss).heldItems.flatMap((held) =>
    propViewsOf(held).map((view) => propFileOf(held.item, view))
  );

export const assetKeysOf = (boss: { readonly file: string }): string[] => [
  "illustration",
  "cutout",
  ...VIEWS,
  ...propKeysOf(boss),
];
