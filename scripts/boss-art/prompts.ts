import { promptBlock } from "../art-helpers.ts";
import {
  KEEP_RULES,
  POSES,
  propSheetBriefOf,
} from "../unit-model/turnaround/prompts.ts";
import type {
  HeldItem,
  PropView,
} from "../unit-model/turnaround/turnaround.ts";
import {
  mountFileOf,
  propFileOf,
  propViewsOf,
} from "../unit-model/turnaround/turnaround.ts";
import type { BossConcept, BossTurnaround, View } from "./concepts.ts";
import { fieldOf, turnaroundOf, VIEWS } from "./concepts.ts";

const STYLE =
  "Match the attached Creature Card style references: bright, warm hand-painted fantasy, clear large shapes, painted material texture, expressive faces and a little humor. The subject must read at 128 pixels. Keep the painting rich but the background simple. Avoid photorealism, plastic 3D rendering, dark horror, gore and neon.";
const FRAME =
  "One portrait image, 3:4 aspect. Show the whole subject, including all feet, headwear and carried props, with clear space around the silhouette. The full figure fills about 85% of image height. Light from the upper left. No text, letters, labels, numbers, UI, frame, border, logo, signature or watermark.";
const identityOf = (boss: BossConcept): string =>
  [
    `Character: ${boss.name}. ${boss.role}. Race: ${boss.race}. Class: ${fieldOf(boss, "Class")}.`,
    ...["Subject", "Costume", "Props", "Palette", "Identity note"].map(
      (field) => `${field}: ${fieldOf(boss, field)}`
    ),
  ].join("\n");

const propRulesOf = (boss: BossConcept): string =>
  [
    "Prop review: every illustrated prop must look complete. Check joined shapes, hand contact and perspective. No floating pieces, missing curved sides, broken shafts or parts that merge into clothes.",
    /crossbow/iu.test(fieldOf(boss, "Props"))
      ? "Crossbow illustration: show both curved sides of the bow, with two complete tips, and both tan string lines forming a visible V toward the same point on the wooden body. The near curved side and near string must be present, not hidden or omitted. Keep the painted parts aligned in perspective and the hands clear. The detail sheet must show both curved tips and the complete V-shaped string."
      : "",
  ]
    .filter(Boolean)
    .join("\n");

export const illustrationPromptOf = (boss: BossConcept): string =>
  [
    "Use case: illustration-story. Asset type: full-body Boss Illustration for Heynbord, a fantasy card battle game.",
    "The Creature Card references control the style only. Do not copy their characters or their scenes.",
    fieldOf(boss, "Identity reference") === "none"
      ? "This is a new character. Use the written identity below."
      : `The separate identity reference is ${fieldOf(boss, "Identity reference")}. Use only the named character in that reference, as identified below. Keep its face and defining features. Do not copy other figures or the background.`,
    identityOf(boss),
    propRulesOf(boss),
    `Pose: ${fieldOf(boss, "Pose")}`,
    `Scene: ${fieldOf(boss, "Setting")}`,
    `Humor note: ${fieldOf(boss, "Humor note")}`,
    STYLE,
    FRAME,
    "Paint one new illustration of this Boss. Do not make a contact sheet or multiple views.",
  ].join("\n\n");

/** A square frame, because a T-pose is as wide as it is tall (ADR-0023). */
const SQUARE_FRAME =
  "One square image with a 1:1 aspect. Show the whole subject, including the feet and the headwear, with clear space around the silhouette. The subject fills at least three quarters of the height or the width of the image. Light from the upper left. No text, letters, labels, numbers, UI, frame, border, logo, signature or watermark.";

/** A square frame for a Prop Sheet view: only the item, and all of it. */
const PROP_FRAME =
  "One square image with a 1:1 aspect. Show the whole item with clear space around it. Keep one scale in the 3 views: in the view where the item is longest, it fills at least three quarters of the height or the width of the image. Light from the upper left. No text, letters, labels, numbers, arrows, frame, border, logo, signature or watermark.";

const BACKGROUND =
  "A flat, plain pale-grey background of one color. No scene, floor line, gradient, cast shadow or scene companions.";

/** The ADR-0023 Turnaround of a Boss. A Boss with no entry has no Turnaround prompts. */
const requireTurnaround = (boss: BossConcept): BossTurnaround => {
  const turnaround = turnaroundOf(boss);
  if (!turnaround) {
    throw new Error(
      `${boss.name}: add the Boss to BOSS_TURNAROUNDS before its Turnaround`
    );
  }
  return turnaround;
};

/** The held items are not on the figure. Each one has its own Prop Sheet. */
const heldItemsNoteOf = ({ heldItems }: BossTurnaround): string =>
  heldItems.length > 0
    ? `Do not show these held items: ${heldItems.map(({ item }) => item).join(", ")}. Each one has its own Prop Sheet. The Props row above describes the illustration, not this image.`
    : "";

/** The rider of a mounted Boss stands on the ground. The mount has its own Turnaround. */
const mountNoteOf = ({ mount }: BossTurnaround): string =>
  mount
    ? `The rider stands on the ground, with no mount under her or him. Do not show the ${mount.item}: it has its own mount Turnaround.`
    : "";

const CAMERAS: Readonly<Record<Exclude<View, "details">, string>> = {
  front:
    "View: front. An orthographic view: no perspective. The subject faces the viewer.",
  "three-quarter":
    "View: three-quarter. The same camera angle as the main illustration. The subject turns to the right of the image: the chest points right.",
  side: "View: side. An orthographic view: no perspective. The subject faces the right of the image.",
  back: "View: back. An orthographic view: no perspective. The viewer sees the back of the subject. Show the back of the clothes and the worn items.",
};

const viewBriefOf = (turnaround: BossTurnaround, view: View): string => {
  if (view === "details") {
    return "View: detail sheet. One close-up for each identity feature of the main illustration (the face, the headwear, the clothing fasteners and the worn items), in a clean grid, with space between them. Do not show a held item: each held item has its own Prop Sheet. No labels or arrows.";
  }
  const { pose, side, hold } = POSES[turnaround.pose];
  return [
    CAMERAS[view],
    pose,
    view === "side" ? side : "",
    `The figure has ${hold}.`,
  ]
    .filter(Boolean)
    .join(" ");
};

/** One Turnaround view of a Boss under ADR-0023. */
export const turnaroundPromptOf = (boss: BossConcept, view: View): string => {
  const turnaround = requireTurnaround(boss);
  return [
    view === "details"
      ? "Paint one square detail sheet, with separate close-ups of the attached fantasy character. Use at most six clear panels."
      : "Paint ONE full-body fantasy character in ONE view. Exactly one figure in the image. No lineup, no extra heads, no other angles, no inset panels, no detail sheet and no contact sheet.",
    `The attached approved main illustration of ${boss.name} is the identity and style reference. Keep the same face, body, costume, palette and proportions. Do not copy its pose, its scene or its held items.`,
    identityOf(boss),
    heldItemsNoteOf(turnaround),
    mountNoteOf(turnaround),
    viewBriefOf(turnaround, view),
    KEEP_RULES[turnaround.pose],
    BACKGROUND,
    STYLE,
    SQUARE_FRAME,
  ]
    .filter(Boolean)
    .join("\n\n");
};

/** One view of the Prop Sheet of a held item of a Boss. */
export const propPromptOf = (
  boss: BossConcept,
  held: HeldItem,
  view: PropView
): string =>
  [
    `Prop Sheet: the ${held.item} of ${boss.name}, with the materials, the colors and the ornament of the attached approved Boss Illustration. Each view of this Prop Sheet shows the item from a different camera, so no two views look the same.`,
    propSheetBriefOf(held, view),
    `Scale: ${held.scale} Keep the same scale in the 3 views of this Prop Sheet.`,
    BACKGROUND,
    STYLE,
    PROP_FRAME,
  ]
    .filter(Boolean)
    .join("\n\n");

/** The camera of each mount Turnaround view. The front of a mount is where its rider faces. */
const MOUNT_CAMERAS: Readonly<Record<View, string>> = {
  front:
    "View: front. An orthographic view: no perspective. The front of the mount faces the viewer.",
  "three-quarter":
    "View: three-quarter. The same camera angle as the main illustration. The front of the mount turns to the right of the image.",
  side: "View: side. An orthographic view: no perspective. The front of the mount points to the right of the image.",
  back: "View: back. An orthographic view: no perspective. The viewer sees the back of the mount.",
  details:
    "View: detail sheet. One close-up for each identity feature of the mount in the main illustration, in a clean grid, with space between them. No labels or arrows.",
};

/** One view of the mount Turnaround of a mounted Boss (ADR-0023). */
export const mountPromptOf = (boss: BossConcept, view: View): string => {
  const { mount } = requireTurnaround(boss);
  if (!mount) {
    throw new Error(`${boss.name}: no mount in BOSS_TURNAROUNDS`);
  }
  return [
    `Mount Turnaround: the ${mount.item} of ${boss.name}, as the attached approved main illustration shows it, with no rider. A neutral pose: the mount rests level and still. Keep each part that is built into the mount.`,
    MOUNT_CAMERAS[view],
    `Scale: ${mount.scale} Keep the same scale in the 5 views of the mount.`,
    BACKGROUND,
    STYLE,
    SQUARE_FRAME,
  ].join("\n\n");
};

/** The Illustration Cutout: the front view figure on transparent pixels (ADR-0023). */
export const cutoutPromptOf = (boss: BossConcept): string =>
  [
    "Use case: background-extraction. Asset type: Illustration Cutout.",
    `Use the attached front view of the Turnaround of ${boss.name} as the edit target.`,
    "Remove only the flat background. Do not paint the figure again: the figure, the pose, the hands and the camera stay the same, pixel for pixel. Keep a clean edge on the hair, the feathers and the cloth.",
    "Output a square PNG with genuine transparent pixels. No solid-color or checkerboard background, no cast shadow, no text and no watermark.",
  ].join("\n\n");

const turnaroundSectionsOf = (boss: BossConcept): readonly string[] => {
  const turnaround = turnaroundOf(boss);
  if (!turnaround) {
    return [
      "## Turnaround",
      "",
      "This Boss keeps its portrait Turnaround. Its ADR-0023 Turnaround waits for its entry in `BOSS_TURNAROUNDS` of `scripts/boss-art/concepts.ts`.",
      "",
    ];
  }
  return [
    ...VIEWS.flatMap((view) => [
      `## ${view} → ${view}.png`,
      "",
      promptBlock(turnaroundPromptOf(boss, view)),
      "",
    ]),
    ...turnaround.heldItems.flatMap((held) => [
      `## Prop Sheet: ${held.item}`,
      "",
      ...propViewsOf(held).flatMap((view) => [
        `### ${view} → ${propFileOf(held.item, view)}.png`,
        "",
        promptBlock(propPromptOf(boss, held, view)),
        "",
      ]),
    ]),
    ...(turnaround.mount
      ? [
          `## Mount Turnaround: ${turnaround.mount.item}`,
          "",
          ...VIEWS.flatMap((view) => [
            `### ${view} → ${mountFileOf(view)}.png`,
            "",
            promptBlock(mountPromptOf(boss, view)),
            "",
          ]),
        ]
      : []),
    "## Illustration Cutout → cutout.png",
    "",
    "Attach front.png, not the main illustration.",
    "",
    promptBlock(cutoutPromptOf(boss)),
    "",
  ];
};

export const promptFileOf = (boss: BossConcept): string =>
  [
    `# ${boss.name} image prompts`,
    "",
    "Source: docs/game/25-boss-illustrations.md. Main art approval is required before the Turnaround, the Prop Sheets and the cutout (ADR-0023).",
    "",
    `Attach the style sheet at apps/web/art/bosses/raw/style/${boss.race.toLowerCase()}.png.`,
    "",
    `Identity reference: ${fieldOf(boss, "Identity reference")}.`,
    "",
    "## Main illustration → illustration.png",
    "",
    promptBlock(illustrationPromptOf(boss)),
    "",
    ...turnaroundSectionsOf(boss),
  ].join("\n");
