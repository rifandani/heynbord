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
 * figure stands in a T-pose with empty hands, each held item gets a Prop Sheet,
 * and the Illustration Cutout is the front figure on transparent pixels
 * (ADR-0023).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { promptBlock } from "../../art-helpers.ts";
import { rowsOf } from "../../creature-art/prompts.ts";
import type { HeldItem, PropView, TurnaroundUnit, View } from "./turnaround.ts";
import {
  heldItemsOf,
  PROP_VIEWS,
  propFileOf,
  RAW_DIR,
  sourceOf,
  unitsOf,
  VIEWS,
} from "./turnaround.ts";

const IMAGE_RULES = [
  "Rules for each image:",
  "- A square image with a 1:1 aspect.",
  "- Light from the upper left.",
  "- A flat, plain, pale grey background of one color. No floor, no scene, no shadow on the background and no gradient.",
  "- One subject with a clean silhouette. It fills at least three quarters of the height or the width of the image.",
  "- No text, no letters, no arrows, no logo, no signature, no frame, no border and no gore.",
  "- The same palette, the same costume and the same proportions in every image. Do not add a prop.",
  "- Empty hands: the figure holds nothing and stands on nothing. Armor, clothes and worn items (a quiver, a backpack, a scabbard) stay on the figure.",
  "- A tabletop miniature with a large head. A humanoid is about 4 to 6 heads tall.",
].join("\n");

/** The pose of a biped Turnaround (ADR-0023), for a clean mesh and rig. */
const T_POSE =
  "Pose: a T-pose. The arms go straight out to the sides at shoulder height, palms down, with empty hands and open fingers. The legs are straight, with the feet at shoulder width, flat on the ground.";

/** The camera of each view. Only the three-quarter view uses the card camera. */
const VIEW_BRIEFS: Readonly<Record<View, string>> = {
  front: `View: front. An orthographic view: no perspective. The subject faces the viewer. ${T_POSE} A fortification shows its blocking face to the viewer, and its base is on the ground.`,
  "three-quarter": `View: three-quarter. The same camera angle as the card painting. The subject turns to the right of the image: the chest points right. ${T_POSE} A fortification shows its blocking face to the right.`,
  side: `View: side. An orthographic view: no perspective. The subject faces the right of the image. ${T_POSE} The near arm hides the far arm.`,
  back: `View: back. An orthographic view: no perspective. The viewer sees the back of the subject. ${T_POSE}`,
  details:
    "View: detail sheet. One close-up for each identity feature of the card painting, in a clean grid. Show the close-ups on the same flat background, with space between them. Show one feature in each close-up. Do not show a held item: each held item has its own Prop Sheet. Do not use words or arrows.",
};

/** The camera of each Prop Sheet view. The item stands upright, with no hand. */
const PROP_VIEW_BRIEFS: Readonly<Record<PropView, string>> = {
  front:
    "View: front. The viewer sees the face of the item: the blade face of a weapon, the painted face of a shield.",
  side: "View: side. The item turns 90 degrees to the right: the viewer sees its edge and its depth.",
  back: "View: back. The item turns 180 degrees: the viewer sees its back, such as the straps and the handle of a shield.",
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

const characterSheetOf = (unit: TurnaroundUnit): string =>
  "characterSheet" in unit.concept && unit.concept.characterSheet.length > 0
    ? `Character sheet:\n${rowsOf(unit.concept.characterSheet)}`
    : "";

/** The first message of the conversation, with the card painting attached. */
export const setupPromptOf = (unit: TurnaroundUnit): string =>
  [
    `In this conversation, you will paint the Turnaround of ${unit.concept.name}, a figure of a fantasy card battle game: four views and one detail sheet, then a Prop Sheet for each held item and an Illustration Cutout, one image in each message. A 3D model will use these images as its target, so every image must show the same subject.`,
    "The attached card painting is the subject reference and the style reference. Keep its hand-painted fantasy look, and use the same subject, palette, costume and proportions. Do not copy its background, its scene, its other figures or its pose.",
    [
      `Race: ${unit.race.name}.`,
      ...unit.race.artNotes,
      `Palette: ${unit.race.palette}.`,
    ].join("\n"),
    briefOf(unit),
    characterSheetOf(unit),
    "The brief can name items of the scene. Show only what the subject wears or is built from.",
    heldItemsNoteOf(unit),
    IMAGE_RULES,
    'Reply to this message with "Ready" only. Do not make an image yet.',
  ]
    .filter(Boolean)
    .join("\n\n");

/** The message for one view, after the setup message. */
export const viewPromptOf = (view: View): string =>
  [
    VIEW_BRIEFS[view],
    "Keep the rules of this conversation: the same subject as the card painting, no new prop, empty hands, a flat pale grey background, a square 1:1 image, no text.",
  ].join("\n\n");

/** The message for one view of the Prop Sheet of a held item. */
export const propViewPromptOf = (
  unit: TurnaroundUnit,
  { item, scale }: HeldItem,
  view: PropView
): string =>
  [
    `Prop Sheet: the ${item} of ${unit.concept.name}, as the card painting shows it. Show only the item: no hand, no figure. An orthographic view: no perspective. The item stands upright in the center.`,
    PROP_VIEW_BRIEFS[view],
    `Scale: ${scale} Keep the same scale in the 3 views of this Prop Sheet.`,
    "Keep the rules of this conversation: the same palette and wear as the card painting, a flat pale grey background, a square 1:1 image, no text.",
  ].join("\n\n");

/** The message for the Illustration Cutout: the front figure on transparent pixels. */
export const cutoutPromptOf = (): string =>
  [
    "Illustration Cutout: the image of the front view, with only the background removed. Do not paint the figure again: the figure, the T-pose, the empty hands and the camera stay the same, pixel for pixel.",
    "Put the figure on transparent pixels: no background color, no floor, no shadow. Keep a clean edge on the hair and the cloth.",
    "Keep the rules of this conversation: the same subject as the card painting, no new prop, a square 1:1 image, no text.",
  ].join("\n\n");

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
      promptBlock(viewPromptOf(view)),
    ]),
    ...heldItemsOf(unit).flatMap((held) => [
      "",
      `## Prop Sheet: ${held.item}`,
      ...PROP_VIEWS.flatMap((view) => [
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
