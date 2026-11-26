/**
 * Writes one prompt file for each Unit Model:
 *
 *   bun unit-model:turnaround:prompts
 *   bun unit-model:turnaround:prompts warden-saelith
 *
 * Each file goes to `apps/web/art/units/raw/turnaround/<name>/prompts.md`, and
 * the PNG files of that unit go next to it. Git ignores that folder.
 *
 * The rules come from `scripts/creature-art/prompts.ts`, with these changes.
 * The card painting is the subject as well as the style. Only the three-quarter
 * view advances to the right: an orthographic view has its own camera. The
 * figure takes the pose of its Body Plan with empty hands: a T-pose for a biped,
 * a neutral stance for a quadruped, spread wings for a flyer, and the card pose
 * for a machine or a structure. Each held item gets a Prop Sheet,
 * and the Illustration Cutout is the front figure on transparent pixels
 * (ADR-0023). The rider of a mounted unit stands on the ground, and the mount
 * gets its own Turnaround in a neutral pose.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { promptBlock } from "../../art-helpers.ts";
import { rowsOf } from "../../creature-art/prompts.ts";
import type {
  HeldItem,
  PoseGroup,
  PropStance,
  PropView,
  TurnaroundUnit,
  View,
} from "./turnaround.ts";
import {
  heldItemsOf,
  mountFileOf,
  mountOf,
  poseGroupOf,
  propFileOf,
  propViewsOf,
  RAW_DIR,
  sourceOf,
  cardBodyOf,
  unitsOf,
  VIEWS,
} from "./turnaround.ts";

/** What a Turnaround keeps on the figure and what it leaves out, by pose group. The Boss prompts use it too. */
export const KEEP_RULES: Readonly<Record<PoseGroup, string>> = {
  biped:
    "- Empty hands: the figure holds nothing and stands on nothing. Armor, clothes and worn items (a quiver, a backpack, a scabbard) stay on the figure.",
  quadruped:
    "- The figure holds nothing in its paws and stands on nothing. Body parts (horns, tails, manes) and worn items stay on the figure. An item that the Props row puts in its mouth stays.",
  flyer:
    "- The figure holds nothing and stands on nothing. Body parts (wings, horns, tails, vines) stay on the figure.",
  machine:
    "- The machine stands on nothing. A weapon or a tool that is built into the machine is part of it and stays.",
  structure:
    "- The structure stands on nothing. A weapon or a part that is built into the structure is part of it and stays.",
};

/**
 * The head and body proportions of a Turnaround. A "large head" rule gave
 * chibi figures (Ser Aldric, #213), so only a goblin gets a large head.
 */
export const PROPORTION_RULES = {
  heroic:
    "- Heroic proportions, not a toy: a Human, Elf, Orc or Undead figure is about 7 heads tall, with a small head on broad shoulders. Do not make a large head, a chibi or a tabletop miniature.",
  goblin:
    "- Goblin proportions, not a toy: a goblin is about 5 heads tall, with a large head on a thin body and long arms and legs. Do not make a chibi or a baby.",
  card: "- Keep the body proportions of the card painting. Do not make a large head, a chibi or a toy.",
} as const;

const proportionRuleOf = (unit: TurnaroundUnit): string => {
  if (
    poseGroupOf(unit) !== "biped" ||
    unit.race.race === "feral" ||
    cardBodyOf(unit) !== undefined
  ) {
    return PROPORTION_RULES.card;
  }
  const rule =
    unit.race.race === "goblin"
      ? PROPORTION_RULES.goblin
      : PROPORTION_RULES.heroic;
  return mountOf(unit) === undefined
    ? rule
    : `${rule}\n- The mount keeps the body proportions of the card painting.`;
};

const imageRulesOf = (unit: TurnaroundUnit): string =>
  [
    "Rules for each image:",
    "- A square image with a 1:1 aspect.",
    "- Light from the upper left.",
    "- A flat, plain, pale grey background of one color. No floor, no scene, no shadow on the background and no gradient.",
    "- One subject with a clean silhouette. It fills at least three quarters of the height or the width of the image.",
    "- No text, no letters, no arrows, no logo, no signature, no frame, no border and no gore.",
    "- The same palette, the same costume and the same proportions in every image. Do not add a prop.",
    KEEP_RULES[poseGroupOf(unit)],
    proportionRuleOf(unit),
  ].join("\n");

/** The pose of a Turnaround by pose group (ADR-0023), for a clean mesh and rig. */
export const POSES: Readonly<
  Record<
    PoseGroup,
    { readonly pose: string; readonly side: string; readonly hold: string }
  >
> = {
  biped: {
    pose: "Pose: a T-pose. The arms go straight out to the sides at shoulder height, palms down, with empty hands and open fingers. The legs are straight, with the feet at shoulder width, flat on the ground.",
    side: "The near arm hides the far arm.",
    hold: "empty hands",
  },
  quadruped: {
    pose: "Pose: a neutral stance on four straight legs. The legs are apart, with the feet flat on the ground. The back is level, and the head points forward.",
    side: "The near legs hide the far legs.",
    hold: "nothing in the paws",
  },
  flyer: {
    pose: "Pose: the wings fully spread out to the sides, flat and open, with no fold. The body is level, the head points forward and the legs hang down.",
    side: "The spread wings point toward the viewer and away from the viewer: show them short and foreshortened above the body. The near wings hide the far wings.",
    hold: "nothing held",
  },
  machine: {
    pose: "Pose: the pose of the card painting, at rest, with each part where the card painting shows it. Each built-in weapon or tool stays on the machine.",
    side: "",
    hold: "built-in parts kept",
  },
  structure: {
    pose: "Pose: the pose of the card painting, at rest, with each part where the card painting shows it. Each built-in weapon or part stays on the structure.",
    side: "",
    hold: "built-in parts kept",
  },
};

const DETAILS_BRIEF =
  "View: detail sheet. One close-up for each identity feature of the card painting, in a clean grid. Show the close-ups on the same flat background, with space between them. Show one feature in each close-up. Do not show a held item: each held item has its own Prop Sheet. Do not use words or arrows.";

/** The camera of each view. Only the three-quarter view uses the card camera. */
const viewBriefOf = (group: PoseGroup, view: View): string => {
  const { pose, side } = POSES[group];
  return {
    front: `View: front. An orthographic view: no perspective. The subject faces the viewer. ${pose} A fortification shows its blocking face to the viewer, and its base is on the ground.`,
    "three-quarter": `View: three-quarter. The same camera angle as the card painting. The subject turns to the right of the image: the chest points right. ${pose} A fortification shows its blocking face to the right.`,
    side: [
      `View: side. An orthographic view: no perspective. The subject faces the right of the image. ${pose}`,
      side,
    ]
      .filter(Boolean)
      .join(" "),
    back: `View: back. An orthographic view: no perspective. The viewer sees the back of the subject. ${pose}`,
    details: DETAILS_BRIEF,
  }[view];
};

/** The camera of each mount Turnaround view. The front of a mount is where its rider faces. */
const MOUNT_VIEW_BRIEFS: Readonly<Record<View, string>> = {
  front:
    "View: front. An orthographic view: no perspective. The front of the mount faces the viewer.",
  "three-quarter":
    "View: three-quarter. The same camera angle as the card painting. The front of the mount turns to the right of the image.",
  side: "View: side. An orthographic view: no perspective. The front of the mount points to the right of the image.",
  back: "View: back. An orthographic view: no perspective. The viewer sees the back of the mount.",
  details:
    "View: detail sheet. One close-up for each identity feature of the mount in the card painting, in a clean grid. Show the close-ups on the same flat background, with space between them. Show one feature in each close-up. Do not use words or arrows.",
};

/** How the item lies on its Prop Sheet, with no hand and no figure. */
const PROP_LAYOUTS: Readonly<Record<PropStance, string>> = {
  upright: "The item stands upright in the center.",
  level:
    "The item lies level, as it is held to shoot, with its front (the bow end) forward. Build it as a real crossbow: the bow is fixed across the front end of the stock, at a right angle to it. The bow bends back toward the shooter: its center is at the front, and the string pulls both tips back toward the latch. The tips are behind the center of the bow, never in front of it. The string goes from one bow tip to the other bow tip and is drawn back to the latch on top of the stock. The bolt lies in the groove on top of the stock, in front of the latch. The trigger is under the stock.",
};

/** The camera of each Prop Sheet view, by the stance of the item. */
const PROP_CAMERAS: Readonly<
  Record<PropStance, Readonly<Partial<Record<PropView, string>>>>
> = {
  upright: {
    front:
      "View: front. The viewer sees the face of the item: the blade face of a weapon, the painted face of a shield.",
    side: "View: side. The item turns 90 degrees to the right: the viewer sees its edge and its depth.",
    back: "View: back. The item turns 180 degrees: the viewer sees its back, such as the straps and the handle of a shield.",
  },
  level: {
    side: "View: side. A profile from the right side. The front of the item points to the right of the image. The viewer sees the full length of the stock, the bolt on top of it and the trigger under it. The bow lies flat, level with the stock, so the viewer sees it end-on. The near limb is a band at the height of the stock, in front of the stock: it runs back from the front of the stock to its tip and hides that part of the stock. The far limb is behind the stock and does not show. The bow does not rise above the stock or hang below it. The bolt rests in its groove and touches the top of the stock along its length. From the side, the string lies flat on top of the stock, behind the bolt, so do not paint a separate string line.",
    top: "View: top. The camera looks from directly above. The front of the item points to the top of the image. The viewer sees the full curve of both bow limbs, with the center of the bow at the front and both tips swept back toward the latch, the string drawn back in a V to the latch, the bolt in its groove and the full length of the stock.",
    front:
      "View: front. The camera looks at the front of the item, along the line of the bolt. The bow limbs make one horizontal bar across the image. The head of the bolt points at the viewer: a small round head with its point at the center, resting on the rail at the top of the stock, not standing up from it. The end of the stock is a short block under the bolt, with the trigger below it. The length of the stock does not show.",
  },
};

/**
 * The layout and the camera of one Prop Sheet view. The unit and the Boss
 * prompt writers use it, so that a Prop Sheet has one rule.
 */
export const propSheetBriefOf = (
  { stance = "upright", detail }: HeldItem,
  view: PropView
): string => {
  const camera = PROP_CAMERAS[stance][view];
  if (!camera) {
    throw new Error(`A ${stance} Prop Sheet has no ${view} view`);
  }
  return [
    `Show only the item: no hand, no figure. An orthographic view: no perspective. ${PROP_LAYOUTS[stance]}`,
    detail ?? "",
    camera,
  ]
    .filter(Boolean)
    .join("\n\n");
};

/** The rows that describe a scene or an action have no use in a Turnaround. */
const SCENE_ROWS = new Set(["Pose", "Setting", "Humor note", "Gameplay cues"]);

const briefOf = (unit: TurnaroundUnit): string =>
  rowsOf(unit.concept.brief.filter(([field]) => !SCENE_ROWS.has(field)));

/** The held items are not in the hands of the figure. Each has its own Prop Sheet. */
const heldItemsNoteOf = (unit: TurnaroundUnit): string => {
  const items = heldItemsOf(unit).map(({ item }) => item);
  return items.length > 0
    ? `Do not show these held items: ${items.join(", ")}. Each one has its own Prop Sheet later in this conversation.`
    : "";
};

/** The rider of a mounted unit stands on the ground. The mount has its own Turnaround. */
const mountNoteOf = (unit: TurnaroundUnit): string => {
  const mount = mountOf(unit);
  return mount
    ? `The rider stands on the ground in a T-pose, with no mount under her or him. The ${mount.item} has its own mount Turnaround later in this conversation.`
    : "";
};

/** A plant spirit or a child takes the T-pose with its own body. An adult person has no body note. */
const cardBodyNoteOf = (unit: TurnaroundUnit): string => {
  const body = cardBodyOf(unit);
  return body ? `Body: ${body}` : "";
};

const characterSheetOf = (unit: TurnaroundUnit): string =>
  "characterSheet" in unit.concept && unit.concept.characterSheet.length > 0
    ? `Character sheet:\n${rowsOf(unit.concept.characterSheet)}`
    : "";

/** The first message of the conversation, with the card painting attached. */
export const setupPromptOf = (unit: TurnaroundUnit): string =>
  [
    `In this conversation, you will paint the Turnaround of ${unit.concept.name}, a figure of a fantasy card battle game: four views and one detail sheet, then ${mountOf(unit) ? "a mount Turnaround, " : ""}a Prop Sheet for each held item and an Illustration Cutout, one image in each message. A 3D model will use these images as its target, so every image must show the same subject.`,
    "The attached card painting is the subject reference and the style reference. Keep its hand-painted fantasy look, and use the same subject, palette, costume and proportions. Do not copy its background, its scene, its other figures or its pose.",
    [
      `Race: ${unit.race.name}.`,
      ...unit.race.artNotes,
      `Palette: ${unit.race.palette}.`,
    ].join("\n"),
    briefOf(unit),
    characterSheetOf(unit),
    cardBodyNoteOf(unit),
    "The brief can name items of the scene. Show only what the subject wears or is built from.",
    heldItemsNoteOf(unit),
    mountNoteOf(unit),
    imageRulesOf(unit),
    'Reply to this message with "Ready" only. Do not make an image yet.',
  ]
    .filter(Boolean)
    .join("\n\n");

/** The message for one view, after the setup message. */
export const viewPromptOf = (unit: TurnaroundUnit, view: View): string => {
  const group = poseGroupOf(unit);
  return [
    viewBriefOf(group, view),
    `Keep the rules of this conversation: the same subject as the card painting, no new prop, ${POSES[group].hold}, a flat pale grey background, a square 1:1 image, no text.`,
  ].join("\n\n");
};

/** The message for one view of the mount Turnaround of a mounted unit. */
export const mountViewPromptOf = (
  unit: TurnaroundUnit,
  { item, scale }: HeldItem,
  view: View
): string =>
  [
    `Mount Turnaround: the ${item} of ${unit.concept.name}, as the card painting shows it, with no rider. A neutral pose: the mount rests level and still. Keep each part that is built into the mount, as the card painting shows it.`,
    MOUNT_VIEW_BRIEFS[view],
    `Scale: ${scale} Keep the same scale in the 5 views of the mount.`,
    "Keep the rules of this conversation: the same palette and wear as the card painting, no new prop, a flat pale grey background, a square 1:1 image, no text.",
  ].join("\n\n");

/** The message for one view of the Prop Sheet of a held item. */
export const propViewPromptOf = (
  unit: TurnaroundUnit,
  held: HeldItem,
  view: PropView
): string =>
  [
    `Prop Sheet: the ${held.item} of ${unit.concept.name}, as the card painting shows it.`,
    propSheetBriefOf(held, view),
    `Scale: ${held.scale} Keep the same scale in the 3 views of this Prop Sheet.`,
    "Keep the rules of this conversation: the same palette and wear as the card painting, a flat pale grey background, a square 1:1 image, no text.",
  ].join("\n\n");

/** The message for the Illustration Cutout: the front figure on transparent pixels. */
export const cutoutPromptOf = (): string =>
  [
    "Illustration Cutout: the image of the front view, with only the background removed. Do not paint the figure again: the figure, the pose, the hands and the camera stay the same, pixel for pixel.",
    "Put the figure on transparent pixels: no background color, no floor, no shadow. Keep a clean edge on the hair and the cloth.",
    "Keep the rules of this conversation: the same subject as the card painting, no new prop, a square 1:1 image, no text.",
  ].join("\n\n");

const mountSectionOf = (unit: TurnaroundUnit): readonly string[] => {
  const mount = mountOf(unit);
  return mount
    ? [
        "",
        `## Mount Turnaround: ${mount.item}`,
        ...VIEWS.flatMap((view) => [
          "",
          `### ${view} → save as \`${mountFileOf(view)}.png\``,
          "",
          promptBlock(mountViewPromptOf(unit, mount, view)),
        ]),
      ]
    : [];
};

export const promptFileOf = (unit: TurnaroundUnit): string =>
  [
    `# ${unit.concept.name} Turnaround prompts`,
    "",
    `1. Open a new image conversation. Attach \`${sourceOf(unit)}\` and send the setup message.`,
    "2. Send each prompt below in its own message. Save each image in this folder, with the name in its heading.",
    "3. Upscale each PNG with Real-ESRGAN to 2048 × 2048, as ADR-0022 and ADR-0023 say: WebP quality 90, and lossless WebP with alpha for the cutout. Keep the PNG files in this folder.",
    `4. Put the WebP files in \`apps/web/art/units/reference/${unit.name}/\` and run \`bun unit-model:turnaround:check ${unit.name}\`.`,
    "",
    "## Setup message",
    "",
    promptBlock(setupPromptOf(unit)),
    ...VIEWS.flatMap((view) => [
      "",
      `## ${view} → save as \`${view}.png\``,
      "",
      promptBlock(viewPromptOf(unit, view)),
    ]),
    ...mountSectionOf(unit),
    ...heldItemsOf(unit).flatMap((held) => [
      "",
      `## Prop Sheet: ${held.item}`,
      ...propViewsOf(held).flatMap((view) => [
        "",
        `### ${view} → save as \`${propFileOf(held.item, view)}.png\``,
        "",
        promptBlock(propViewPromptOf(unit, held, view)),
      ]),
    ]),
    "",
    "## Illustration Cutout → save as `cutout.png`",
    "",
    promptBlock(cutoutPromptOf()),
    "",
  ].join("\n");

const main = () => {
  const asked = new Set(Bun.argv.slice(2));
  const units = unitsOf().filter(
    (unit) => asked.size === 0 || asked.has(unit.name)
  );
  if (units.length === 0) {
    throw new Error(`No Unit Model has the name: ${[...asked].join(", ")}`);
  }
  for (const unit of units) {
    const folder = path.join(RAW_DIR, unit.name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, "prompts.md"), promptFileOf(unit));
  }
  console.log(`Wrote ${units.length} prompt files to ${RAW_DIR}`);
};

if (import.meta.main) {
  main();
}
