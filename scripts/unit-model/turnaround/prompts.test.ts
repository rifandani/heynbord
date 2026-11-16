import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";

import { ROOT } from "../../creature-art/concepts.ts";
import contracts from "../source-contracts.json";
import { promptFileOf, setupPromptOf, viewPromptOf } from "./prompts.ts";
import {
  heldItemsOf,
  PROP_VIEWS,
  propFileOf,
  sourceOf,
  unitsOf,
  VIEWS,
} from "./turnaround.ts";

const units = unitsOf();
const unit = (name: string) => {
  const found = units.find((each) => each.name === name);
  if (!found) {
    throw new Error(name);
  }
  return found;
};

describe("the Turnaround prompts", () => {
  test("cover each Unit Model and its card painting", () => {
    expect(units.map(({ name }) => `${name}.glb`).toSorted()).toEqual(
      Object.keys(contracts).toSorted()
    );
    expect(
      units.filter((each) => !existsSync(path.join(ROOT, sourceOf(each))))
    ).toEqual([]);
  });

  test("give one prompt and one file name for each of the 5 views", () => {
    const file = promptFileOf(unit("warden-saelith"));

    for (const view of VIEWS) {
      expect(file).toContain(`## ${view} → save as \`${view}.png\``);
    }
    expect(file).toContain(sourceOf(unit("warden-saelith")));
  });

  test("turn to the right only in the three-quarter view", () => {
    const turning = VIEWS.filter((view) =>
      viewPromptOf(view).includes("turns to the right")
    );

    expect(turning).toEqual(["three-quarter"]);
    expect(setupPromptOf(unit("warden-saelith"))).not.toContain(
      "turns to the right"
    );
  });

  test("ask for the proportions of a miniature, not of a painted figure", () => {
    expect(setupPromptOf(unit("warden-saelith"))).toContain(
      "- A tabletop miniature with a large head. A humanoid is about 4 to 6 heads tall."
    );
  });

  test("define the front of a fortification", () => {
    expect(viewPromptOf("front")).toContain(
      "A fortification shows its blocking face to the viewer, and its base is on the ground."
    );
  });

  test("leave out the scene of the card", () => {
    const setup = setupPromptOf(unit("bone-rampart"));

    expect(setup).not.toContain("Setting:");
    expect(setup).not.toContain("Pose:");
    expect(setup).toContain("Props: Rusted shields");
  });

  test("use the character sheet of a card that has one", () => {
    const withSheet = units.find(
      ({ concept }) =>
        "characterSheet" in concept && concept.characterSheet.length > 0
    );

    expect(withSheet && setupPromptOf(withSheet)).toContain("Character sheet:");
  });

  test.each(VIEWS.filter((view) => view !== "details"))(
    "ask for a T-pose with empty hands in the %s view",
    (view) => {
      const prompt = viewPromptOf(view);

      expect(prompt).toContain("T-pose");
      expect(prompt).toContain("palms down");
      expect(prompt).toContain("feet at shoulder width");
      expect(prompt).toContain("empty hands");
    }
  );

  test("keep worn items and take held items out of the hands", () => {
    const setup = setupPromptOf(unit("shieldbearer"));

    expect(setup).toContain(
      "Do not show these held items: short sword, large round shield."
    );
    expect(setup).toContain(
      "Armor, clothes and worn items (a quiver, a backpack, a scabbard) stay on the figure."
    );
  });

  test("give one Prop Sheet section for each held item, with 3 views", () => {
    const file = promptFileOf(unit("shieldbearer"));

    for (const { item } of heldItemsOf(unit("shieldbearer"))) {
      expect(file).toContain(`## Prop Sheet: ${item}`);
      for (const view of PROP_VIEWS) {
        expect(file).toContain(`save as \`${propFileOf(item, view)}.png\``);
      }
    }
    expect(file.match(/## Prop Sheet: /gu)).toHaveLength(2);
  });

  test("give an Illustration Cutout section: the front figure on alpha", () => {
    const file = promptFileOf(unit("shieldbearer"));

    expect(file).toContain("## Illustration Cutout → save as `cutout.png`");
    expect(file).toContain("transparent pixels");
    expect(file).toContain("Do not paint the figure again");
  });

  test("give no Prop Sheet section to a unit with no held item", () => {
    expect(heldItemsOf(unit("bone-rampart"))).toEqual([]);
    expect(promptFileOf(unit("bone-rampart"))).not.toContain("## Prop Sheet");
  });
});
