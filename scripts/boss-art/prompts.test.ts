import { describe, expect, test } from "bun:test";

import {
  propFileOf,
  propViewsOf,
} from "../unit-model/turnaround/turnaround.ts";
import { assetKeysOf, readBosses, turnaroundOf, VIEWS } from "./concepts.ts";
import {
  cutoutPromptOf,
  promptFileOf,
  propPromptOf,
  turnaroundPromptOf,
} from "./prompts.ts";

const boss = (file: string) => {
  const found = readBosses().find((each) => each.file === file);
  if (!found) {
    throw new Error(file);
  }
  return found;
};

const brassbelly = boss("baron-brassbelly");

describe("the Boss Turnaround prompts of ADR-0023", () => {
  test("ask for a T-pose and empty hands in each figure view", () => {
    for (const view of VIEWS.filter((each) => each !== "details")) {
      const prompt = turnaroundPromptOf(brassbelly, view);

      expect(prompt).toContain("T-pose");
      expect(prompt).toContain("palms down");
      expect(prompt).toContain("empty hands");
      expect(prompt).toContain("Do not show these held items: ornate crossbow");
    }
  });

  test("ask for a square image in each view, not a portrait", () => {
    for (const view of VIEWS) {
      const prompt = turnaroundPromptOf(brassbelly, view);

      expect(prompt).toContain("square image with a 1:1 aspect");
      expect(prompt).not.toContain("3:4");
    }
  });

  test("keep the held items out of the detail sheet", () => {
    expect(turnaroundPromptOf(brassbelly, "details")).toContain(
      "Do not show a held item"
    );
  });

  test("give one Prop Sheet section for each held item", () => {
    const file = promptFileOf(brassbelly);
    const held = turnaroundOf(brassbelly).heldItems;

    expect(held.map(({ item }) => item)).toEqual(["ornate crossbow"]);
    for (const each of held) {
      expect(file).toContain(`## Prop Sheet: ${each.item}`);
      for (const view of propViewsOf(each)) {
        expect(file).toContain(`${propFileOf(each.item, view)}.png`);
      }
    }
  });

  test("show only the item on a Prop Sheet, at true scale", () => {
    const [crossbow] = turnaroundOf(brassbelly).heldItems;
    if (!crossbow) {
      throw new Error("no held item");
    }
    const prompt = propPromptOf(brassbelly, crossbow, "side");

    expect(prompt).toContain("no hand, no figure");
    expect(prompt).toContain(crossbow.scale);
    expect(prompt).toContain("square image with a 1:1 aspect");
    expect(prompt).toContain("lies level");
    expect(prompt).toContain("bolt");
    expect(prompt).not.toContain("stands upright");
  });

  test("show the crossbow as a level item, from the side, the top and the front", () => {
    const [crossbow] = turnaroundOf(brassbelly).heldItems;

    expect(crossbow && propViewsOf(crossbow)).toEqual(["side", "top", "front"]);
  });

  test("make the Illustration Cutout from the front view, not from the Boss Illustration", () => {
    const prompt = cutoutPromptOf(brassbelly);

    expect(prompt).toContain("front view");
    expect(prompt).toContain("transparent");
    expect(prompt).not.toContain("Boss Illustration");
  });

  test("give every Boss an ADR-0023 Turnaround", () => {
    for (const each of readBosses()) {
      expect(turnaroundOf(each)).toBeDefined();
      expect(promptFileOf(each)).toContain("## front → front.png");
    }
  });

  test("keep a Boss with no held item free of Prop Sheets", () => {
    const bramble = boss("old-bramble");

    expect(turnaroundOf(bramble).heldItems).toEqual([]);
    expect(promptFileOf(bramble)).not.toContain("## Prop Sheet");
    expect(turnaroundPromptOf(bramble, "front")).not.toContain(
      "Do not show these held items"
    );
  });

  test("give each held item of a Boss with two items its own Prop Sheet", () => {
    const file = promptFileOf(boss("rootkeeper-torv"));

    expect(file).toContain("## Prop Sheet: root shield");
    expect(file).toContain("## Prop Sheet: root-wood blade");
  });

  test("give Gilda Gleamgrab a Prop Sheet for each held item and no mount (ADR-0062)", () => {
    const gilda = boss("gilda-gleamgrab");
    const file = promptFileOf(gilda);

    expect(file).toContain("## Prop Sheet: paint brush");
    expect(file).toContain("## Prop Sheet: sling");
    expect(file).not.toContain("Mount Turnaround");
    expect(turnaroundPromptOf(gilda, "front")).not.toContain("mine-cart");
  });
});

describe("the assets of a Boss record", () => {
  test("add the Prop Sheet views of each held item of an ADR-0023 Boss", () => {
    expect(assetKeysOf(brassbelly)).toEqual([
      "illustration",
      "cutout",
      ...VIEWS,
      "prop-ornate-crossbow-side",
      "prop-ornate-crossbow-top",
      "prop-ornate-crossbow-front",
    ]);
  });

  test("make the Red Mesas Boss a new character, with no Boss Snikkit record", () => {
    const files = readBosses().map((each) => each.file);

    expect(files).toContain("gilda-gleamgrab");
    expect(files).not.toContain("boss-snikkit");
  });

  test("stay at 7 for a Boss with no held item", () => {
    expect(assetKeysOf(boss("old-bramble"))).toEqual([
      "illustration",
      "cutout",
      ...VIEWS,
    ]);
  });
});
