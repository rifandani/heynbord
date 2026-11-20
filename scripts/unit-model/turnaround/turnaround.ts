import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import type {
  CreatureConcept,
  RaceArt,
  TokenConcept,
} from "../../creature-art/concepts.ts";
import { fileOf, readConcepts, ROOT } from "../../creature-art/concepts.ts";

/** The approved WebP files and the records. Git keeps this folder. */
export const REFERENCE_DIR = path.join(ROOT, "apps/web/art/units/reference");

/** The prompts and the source PNG files. Git ignores this folder. */
export const RAW_DIR = path.join(ROOT, "apps/web/art/units/raw/turnaround");

/**
 * A square view, because a T-pose is as wide as it is tall (ADR-0023). It is
 * the Real-ESRGAN upscale of the largest square generation (1254 × 1254 on
 * 2026-11-16), scaled to this size. No runtime code reads a reference file, so
 * its size is not a cost to the player.
 */
export const VIEW_SIZE = { width: 2048, height: 2048 } as const;

/** The detail sheet is the fifth view: the glossary makes it part of a Turnaround. */
export const VIEWS = [
  "front",
  "three-quarter",
  "side",
  "back",
  "details",
] as const;

export type View = (typeof VIEWS)[number];

/** The file of the Illustration Cutout, in the same folder as the record. */
export const CUTOUT_FILE = "cutout.webp";

/** A camera of a Prop Sheet. A Prop Sheet has 3 orthographic views: enough for a hard object. */
export type PropView = "front" | "side" | "back" | "top";

/**
 * The stance of a held item: how it rests on its Prop Sheet. An upright item (a sword, a shield,
 * a banner, a lance) stands on its end. A level item (a crossbow) is built
 * along a level line that points forward: its front and back views show the
 * same outline, so its third view is from the top.
 */
export type PropStance = "upright" | "level";

/** The 3 views of an upright item. */
export const PROP_VIEWS = ["front", "side", "back"] as const;

const STANCE_VIEWS: Readonly<Record<PropStance, readonly PropView[]>> = {
  upright: PROP_VIEWS,
  level: ["side", "top", "front"],
};

/** An item that the card painting shows in a hand. The Turnaround leaves it out. */
export interface HeldItem {
  /** The words of the Props row of the card. */
  readonly item: string;
  /** The size of the item against the character, for a later 3D build. */
  readonly scale: string;
  /** How the item lies on its Prop Sheet. The default is `upright`. */
  readonly stance?: PropStance;
  /** A fact of the item that its Prop Sheet must show, such as a loaded bolt. */
  readonly detail?: string;
}

/** The views of the Prop Sheet of a held item, in the order of the prompt file. */
export const propViewsOf = (held: {
  readonly stance?: PropStance | undefined;
}): readonly PropView[] => STANCE_VIEWS[held.stance ?? "upright"];

/**
 * The held items of each unit (ADR-0023): a weapon, a shield, a banner, a
 * staff, a wand or a bow. Worn items and body parts are not held items. A unit
 * that is not in this table holds nothing.
 */
const HELD_ITEMS = new Map<string, readonly HeldItem[]>([
  [
    "shieldbearer",
    [
      {
        item: "short sword",
        scale:
          "About one third of her height from the pommel to the tip. The grip fits one gloved fist.",
      },
      {
        item: "large round shield",
        scale:
          "The diameter is about half of her height: from her shoulder to her knee.",
      },
    ],
  ],
  [
    "banner-chaplain",
    [
      {
        item: "sun-disc banner",
        scale:
          "The staff is about one and a third of his height, from the spike at its foot to the top of the sun disc. The sun disc is about as wide as his shoulders. The grip fits one fist.",
      },
    ],
  ],
  [
    "militia-recruit",
    [
      {
        item: "pitchfork",
        scale:
          "About one and a quarter of his height, from the foot of the shaft to the tips of the tines. The grip fits one fist.",
      },
    ],
  ],
  [
    "crossbow-guard",
    [
      {
        item: "crossbow",
        scale:
          "The stock is about two fifths of her height. The bow is about as wide as her shoulders.",
        stance: "level",
        detail:
          "The crossbow is loaded: one bolt lies in its groove, as the card painting shows it.",
      },
    ],
  ],
  [
    // The small banner hangs from the halberd, so it is part of the item.
    "halberdier",
    [
      {
        item: "halberd",
        scale:
          "About one and a third of his height, from the butt to the top spike. The small blue and gold banner below the blade is about as long as his forearm.",
      },
    ],
  ],
  [
    "dawn-cleric",
    [
      {
        item: "staff",
        scale:
          "About one and a quarter of her height, from the foot to the top of the sun disc. The sun disc is about as wide as her head and shoulders.",
      },
    ],
  ],
  [
    "river-knight",
    [
      {
        item: "lance",
        scale:
          "About two and a half times his height, from the grip to the tip. The striped shaft is about as thick as his wrist, and the vamplate is about as wide as his fist.",
      },
    ],
  ],
  [
    "gate-warden",
    [
      {
        item: "glaive",
        scale:
          "About one and a quarter of her height, from the butt to the tip. The blade is about as long as her forearm and hand.",
      },
    ],
  ],
  [
    // The small rain cloud is part of the scene, so no image shows it.
    "iron-bulwark",
    [
      {
        item: "tower shield",
        scale:
          "About as tall as he is, and about two thirds of his height wide.",
      },
      {
        item: "heavy mace",
        scale:
          "About half of his height, from the pommel to the top of the spiked head. The head is about as wide as his helmet.",
      },
    ],
  ],
  [
    "bridge-pikeman",
    [
      {
        item: "long pike",
        scale:
          "About twice her height, from the butt to the tip. The shaft is about as thick as her wrist.",
      },
    ],
  ],
  [
    "kings-courier",
    [
      {
        item: "short spear",
        scale:
          "About as tall as she is, from the butt to the tip. The head is about as long as her hand.",
      },
    ],
  ],
  [
    "pavise-arbalist",
    [
      {
        item: "windlass crossbow",
        scale:
          "The stock is about half of his standing height. The bow is about as wide as his shoulders.",
        stance: "level",
        detail:
          "The crossbow is loaded: one barbed bolt lies in its groove, as the card painting shows it. The windlass sits at the back end of the stock.",
      },
      {
        item: "ornate pavise",
        scale:
          "About as tall as he is when he stands, and about half of his height wide.",
      },
    ],
  ],
  [
    // The forked sun-banner is a held item. The six speech scrolls hang from his belt, so they stay on the figure.
    "marshal-elian-voss",
    [
      {
        item: "command sword",
        scale:
          "About half of his height, from the pommel to the tip. The grip fits one gauntlet.",
      },
      {
        item: "banner",
        scale:
          "The pole is about one and a half of his height. The forked sun-banner is about as wide as his shoulders and about half of his height long.",
      },
    ],
  ],
  [
    // The broken banner and the spent arrows are part of the scene, so no image shows them.
    "ser-aldric-stonewall",
    [
      {
        item: "tower shield",
        scale:
          "About as tall as his shoulders, and about half of his height wide.",
      },
      {
        item: "short steel sword",
        scale:
          "About two fifths of his height, from the pommel to the tip. The grip fits one gauntlet.",
      },
    ],
  ],
  [
    // The boot-shaped training post is part of the scene, so no image shows it.
    "rootbound-guard",
    [
      {
        item: "leaf shield",
        scale:
          "About three quarters of its height, from its shoulder to its shin, and about half of its height wide. A frame of twisted vines holds the large leaves.",
      },
      {
        item: "branch spear",
        scale:
          "About one and a quarter of its height, from the root foot of the shaft to the sharp tip. The shaft is about as thick as its wrist.",
      },
    ],
  ],
  [
    // The worn green coat stays on the figure.
    "bramble-duelist",
    [
      {
        item: "thorn rapier",
        scale:
          "About half of her height, from the pommel to the tip. The grip fits one gloved hand, and a guard of curled thorns covers the hand.",
      },
    ],
  ],
  [
    // The fern wings are body parts and the satchel is worn, so they stay on the figure.
    "fernwing-courier",
    [
      {
        item: "official parcel",
        scale:
          "About as long as its forearm and hand. A paper parcel with string and a red wax seal, and a sandwich shows from its open end.",
      },
    ],
  ],
  [
    // The glowing acorn is not in the Props row: the Turnaround hand is empty, and no image shows it.
    "acorn-tender",
    [
      {
        item: "crooked watering can",
        scale:
          "The can is about as tall as her forearm, and its long crooked spout is about as long as her arm. The handle fits one hand.",
      },
      {
        item: "pruning knife",
        scale:
          "About as long as her forearm, from the pommel to the tip of the hooked blade. The grip fits one hand.",
      },
    ],
  ],
  [
    "glade-turnblade",
    [
      {
        item: "crescent glaive",
        scale:
          "About one and a quarter of his height, from the butt to the top of the blade. The crescent blade is about as long as his arm.",
      },
    ],
  ],
  [
    // The leaf-glider wings are worn on the harness, so they stay on the figure.
    "canopy-skirmisher",
    [
      {
        item: "short spear",
        scale:
          "About two thirds of her height, from the butt to the tip. The leaf-shaped head is about as long as her hand.",
      },
    ],
  ],
  [
    // The quiver is worn, so it stays on the figure.
    "thornline-archer",
    [
      {
        item: "recurved thorn bow",
        scale:
          "About three quarters of his height from tip to tip. The grip fits one fist. The string goes from one tip to the other tip.",
      },
      {
        item: "poisoned arrow",
        scale:
          "About as long as his arm. The barbed head has a green poison glow.",
      },
    ],
  ],
  [
    "dewkeeper",
    [
      {
        item: "crystal bowl",
        scale:
          "About as wide as her shoulders and about as deep as her hand. A clear shallow bowl with a rim of leaves.",
      },
      {
        item: "reed staff",
        scale:
          "About as tall as she is plus her head, from the foot to the top curl. The grip fits one fist.",
      },
    ],
  ],
  [
    // The dart case is worn, so it stays on the figure.
    "elderreed-dartmaster",
    [
      {
        item: "reed blowpipe",
        scale:
          "Longer than she is tall: about one and a quarter of her standing height. It is about as thick as two fingers, with gold-metal bands along its length.",
      },
    ],
  ],
  [
    // The gold-trim cloak is worn, so it stays on the figure.
    "seedwind-shepherd",
    [
      {
        item: "seed sail",
        scale:
          "About three times as wide as his shoulders, and about as tall as his torso. A broad canopy of leaf and seed fluff on a frame of thin branches, with cords that hang down from its rim.",
      },
      {
        item: "ornate staff",
        scale:
          "About as tall as he is, from the foot to the top of the seed-pod lantern. The grip fits one fist.",
      },
      {
        item: "tiny baton",
        scale:
          "About as long as his forearm, with a small gold leaf star at its tip. It fits between his fingers.",
      },
    ],
  ],
  [
    // The leaf mantle, the seed crown and the silver pruning hook at the belt are worn, so they stay on the figure.
    "lethiel-first-gardener",
    [
      {
        item: "luminous staff",
        scale:
          "About as tall as Lethiel plus the head, from the foot to the top of the glowing seed lantern in its cage of vines. The grip fits one fist.",
      },
      {
        item: "tiny ruler",
        scale:
          "About as long as the hand of Lethiel. A small flat wooden ruler.",
      },
    ],
  ],
  [
    // The root bridge and the summoning circle are part of the scene, so no image shows them.
    "warden-saelith",
    [
      {
        item: "longbow",
        scale:
          "About four fifths of her height from tip to tip. The grip fits one fist. The string goes from one tip to the other tip.",
      },
      {
        item: "green and amber arrow",
        scale:
          "About as long as her arm, with a green shaft and an amber head.",
      },
    ],
  ],
  [
    // The wings and the vines are body parts, so they stay on the figure.
    "amberwing-dart",
    [
      {
        item: "thorn lance",
        scale:
          "About half of its body length, from the head to the tail tip. The base is about as wide as its head.",
      },
    ],
  ],
]);

/**
 * The mount of each mounted unit (ADR-0023). The mount gets its own Turnaround
 * in a neutral pose, and its rider gets a standing Turnaround. A unit that is
 * not in this table rides nothing.
 */
const MOUNTS = new Map<string, HeldItem>([
  [
    "river-knight",
    {
      item: "horse",
      scale:
        "The horse is about one and a half times as tall as he is at the top of its head, and about twice his height long from the nose to the tail. It wears the blue and gold horse cloth, the saddle, the stirrups and the bridle of the card painting.",
    },
  ],
  [
    "rocket-barrel-rider",
    {
      item: "powder barrel",
      scale:
        "The barrel and its rocket are about one and a half times as long as she is tall. The barrel diameter is about two thirds of her height.",
    },
  ],
]);

/** The pose group of a Turnaround (ADR-0023). The 3 biped sizes share one pose group. */
export type PoseGroup =
  | "biped"
  | "quadruped"
  | "flyer"
  | "machine"
  | "structure";

const POSE_GROUPS = new Map<string, PoseGroup>([
  ["biped-small", "biped"],
  ["biped-medium", "biped"],
  ["biped-large", "biped"],
  ["quadruped", "quadruped"],
  ["flyer", "flyer"],
  ["machine", "machine"],
  ["structure", "structure"],
]);

const SPEC_DIR = path.join(ROOT, "scripts/unit-model/specs");

/**
 * The Body Plan of a unit that is not a biped and has no Unit Spec yet. Its
 * Migration writes the Unit Spec, and then the Unit Spec gives the Body Plan.
 */
const PLANNED_BODY_PLANS = new Map<string, string>([
  ["town-barricade", "structure"],
  ["dawn-reliquary", "structure"],
  ["bramble-nest", "structure"],
]);

/**
 * The body of a plant spirit that stands as a biped. Its body is not the body
 * of a person, so it keeps the proportions of its card painting, and the note
 * tells how it takes the T-pose.
 */
const SPIRIT_BODIES = new Map<string, string>([
  [
    "fernwing-courier",
    "A small leaf spirit with the slim body of the card painting. The fern wings grow from its back and stay on the figure: in each view they spread wide, up and out, above the arms of the T-pose.",
  ],
  [
    "mosspitcher-lookout",
    "It has no arms, so its T-pose has no arms: do not add arms. Its body is the pitcher, with the leaf lid as a hat, on two root legs. It stands upright on the two root legs, with the root toes spread flat at shoulder width. The curled root on its back and the two seed pods at its side stay on the figure.",
  ],
]);

/** The body note of a plant spirit, or `undefined` for a unit with the body of a person. */
export const spiritBodyOf = (unit: {
  readonly name: string;
}): string | undefined => SPIRIT_BODIES.get(unit.name);

/** The palette limits of one unit, with the measures that set them. */
export interface PaletteLimit {
  /** The limit of the views, the detail sheet and the mount views. */
  readonly max: number;
  /** The limit of the Prop Sheets, if it is not `max`. */
  readonly propMax?: number;
  /** The measures that set the limits, with their date. */
  readonly calibration: string;
}

/**
 * A palette limit above the shared limit of the admission, for a unit whose
 * card painting has a strong colored light. The views have a neutral light, so
 * their true colors leave the palette of the painting. Each limit records its
 * calibration, as the Boss table does.
 */
const PALETTE_LIMITS = new Map<string, PaletteLimit>([
  [
    "ser-aldric-stonewall",
    {
      max: 0.2,
      propMax: 0.62,
      calibration:
        "The card painting is in an orange sunset light, so its steel is orange. The maintainer chose grey steel for the plate and the sword, and a unit limit. On 2026-11-19 the grey steel views and the detail sheet measured 0.142 to 0.167. The tower shield measured 0.025 to 0.078. The short steel sword measured 0.444 to 0.589, because the painting shows it in few pixels. A wrong character measures 0.355 or more against a card, so the view limit stays below that value.",
    },
  ],
]);

/**
 * The Body Plan in the Unit Spec of a unit, or the planned Body Plan of a unit
 * with no Unit Spec. `undefined` if it has neither.
 */
const bodyPlanOf = (name: string): string | undefined => {
  const file = path.join(SPEC_DIR, `${name}.json`);
  if (!existsSync(file)) {
    return PLANNED_BODY_PLANS.get(name);
  }
  // SAFETY: the Unit Spec schema requires `bodyPlan`. `poseGroupOf` rejects a
  // value that is not a Body Plan name.
  const spec = JSON.parse(readFileSync(file, "utf-8")) as {
    readonly bodyPlan?: string;
  };
  return spec.bodyPlan;
};

/**
 * The pose group from the Body Plan of the Unit Spec. The rider of a mounted
 * unit stands as a biped: the Body Plan describes the rider on the mount. A unit
 * with no Unit Spec and no planned Body Plan is a biped, because most cards are
 * bipeds; its Migration gives it a Body Plan. A Body Plan with no pose group is
 * an error.
 */
export const poseGroupOf = (unit: { readonly name: string }): PoseGroup => {
  const bodyPlan = bodyPlanOf(unit.name);
  if (MOUNTS.has(unit.name) || bodyPlan === undefined) {
    return "biped";
  }
  const group = POSE_GROUPS.get(bodyPlan);
  if (!group) {
    throw new Error(
      `${unit.name}: the Body Plan ${bodyPlan} has no pose group`
    );
  }
  return group;
};

const APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;

type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

/** The 3 views of one held item, in the same folder as the record. */
export interface PropSheet {
  /** The words of the Props row of the card. */
  readonly item: string;
  /** The file of each view. The stance of the item gives the views. */
  readonly views: Readonly<Partial<Record<PropView, string>>>;
  readonly scale: string;
}

/** The Turnaround of the mount of a mounted unit, in the same folder as the record. */
export interface MountTurnaround {
  /** The words of the Props row of the card. */
  readonly item: string;
  readonly views: Readonly<Record<View, string>>;
  readonly scale: string;
}

/** The record of one Turnaround, in `<name>/turnaround.json`. */
export interface TurnaroundRecord {
  readonly id: string;
  /** The card painting, from the repository root. */
  readonly source: string;
  /** The file of each view, in the same folder as the record. */
  readonly views: Readonly<Record<View, string>>;
  /** The person who approves lists the props, with the words of the Props row. */
  readonly props: readonly string[];
  /** One Prop Sheet for each held item. */
  readonly propSheets: readonly PropSheet[];
  /** The mount Turnaround of a mounted unit. The views above show the rider. */
  readonly mount?: MountTurnaround;
  /** The Illustration Cutout: the front figure on transparent pixels. */
  readonly cutout: string;
  readonly approval: {
    readonly status: ApprovalStatus;
    readonly by: string;
    readonly date: string;
    readonly notes: string;
  };
}

/** One Unit Model and the card that it comes from. */
export interface TurnaroundUnit {
  /** The file name of the Unit Model, such as `warden-saelith`. */
  readonly name: string;
  /** The folder of the card painting: a Race, or `token`. */
  readonly folder: string;
  readonly race: RaceArt;
  readonly concept: CreatureConcept | TokenConcept;
}

const raceOf = (races: readonly RaceArt[], id: string, race: string) => {
  const found = races.find((each) => each.race === race);
  if (!found) {
    throw new Error(`${id}: no Race ${race}`);
  }
  return found;
};

/** All Unit Models: each Creature Card and each Token has one. */
export const unitsOf = (): readonly TurnaroundUnit[] => {
  const { races, concepts, tokens } = readConcepts();
  return [
    ...concepts.map((concept) => ({ concept, folder: concept.race })),
    ...tokens.map((concept) => ({ concept, folder: "token" })),
  ].map(({ concept, folder }) => ({
    name: fileOf(concept),
    folder,
    race: raceOf(races, concept.id, concept.race),
    concept,
  }));
};

export const sourceOf = (unit: TurnaroundUnit): string =>
  `apps/web/public/creature/${unit.folder}/${unit.name}.webp`;

/** The text of the Props row of a card. */
export const propsRowOf = (unit: TurnaroundUnit): string =>
  unit.concept.brief.find(([field]) => field === "Props")?.[1] ?? "";

/** The held items of a unit, in the order of the prompt file. */
export const heldItemsOf = (unit: TurnaroundUnit): readonly HeldItem[] =>
  HELD_ITEMS.get(unit.name) ?? [];

/** The palette limits of a unit, or `undefined` for the shared limit. */
export const paletteLimitOf = (
  unit: TurnaroundUnit
): PaletteLimit | undefined => PALETTE_LIMITS.get(unit.name);

/** The mount of a unit, or `undefined` for a unit that rides nothing. */
export const mountOf = (unit: TurnaroundUnit): HeldItem | undefined =>
  MOUNTS.get(unit.name);

/** The file of one mount Turnaround view, with no extension: `mount-front`. */
export const mountFileOf = (view: View): string => `mount-${view}`;

/** The file of one Prop Sheet view, with no extension: `prop-short-sword-front`. */
export const propFileOf = (item: string, view: PropView): string =>
  `prop-${item.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "-")}-${view}`;

const mountRecordOf = (unit: TurnaroundUnit) => {
  const mount = mountOf(unit);
  return mount
    ? {
        mount: {
          ...mount,
          views: {
            front: `${mountFileOf("front")}.webp`,
            "three-quarter": `${mountFileOf("three-quarter")}.webp`,
            side: `${mountFileOf("side")}.webp`,
            back: `${mountFileOf("back")}.webp`,
            details: `${mountFileOf("details")}.webp`,
          },
        },
      }
    : {};
};

/** The record of a Turnaround that no person has approved. */
export const pendingRecordOf = (unit: TurnaroundUnit): TurnaroundRecord => ({
  id: unit.name,
  source: sourceOf(unit),
  views: {
    front: "front.webp",
    "three-quarter": "three-quarter.webp",
    side: "side.webp",
    back: "back.webp",
    details: "details.webp",
  },
  props: [],
  propSheets: heldItemsOf(unit).map((held) => ({
    item: held.item,
    views: Object.fromEntries(
      propViewsOf(held).map((view) => [
        view,
        `${propFileOf(held.item, view)}.webp`,
      ])
    ),
    scale: held.scale,
  })),
  ...mountRecordOf(unit),
  cutout: CUTOUT_FILE,
  approval: { status: "pending", by: "", date: "", notes: "" },
});

/** A record with no mount is complete. A mount must name its item and its views. */
const isMountComplete = (mount: Partial<MountTurnaround> | undefined) =>
  mount === undefined || (Boolean(mount.item) && mount.views !== undefined);

const isComplete = (record: Partial<TurnaroundRecord>): boolean =>
  record.views !== undefined &&
  Array.isArray(record.props) &&
  Array.isArray(record.propSheets) &&
  isMountComplete(record.mount) &&
  Boolean(record.cutout) &&
  APPROVAL_STATUSES.some((status) => status === record.approval?.status);

/** The record in a file. A missing or an incomplete record gives `undefined`. */
export const readRecord = (file: string): TurnaroundRecord | undefined => {
  try {
    // SAFETY: `isComplete` checks the fields that the gate reads. A person edits
    // this file, so it can be wrong, and the gate must report that and not stop.
    const record = JSON.parse(readFileSync(file, "utf-8")) as TurnaroundRecord;
    return isComplete(record) ? record : undefined;
  } catch {
    return undefined;
  }
};
