import { describe, expect, test } from "bun:test";

import { PROP_VIEWS, propFileOf } from "../unit-model/turnaround/turnaround.ts";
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
    const held = turnaroundOf(brassbelly)?.heldItems ?? [];

    expect(held.map(({ item }) => item)).toEqual(["ornate crossbow"]);
    for (const { item } of held) {
      expect(file).toContain(`## Prop Sheet: ${item}`);
      for (const view of PROP_VIEWS) {
        expect(file).toContain(`${propFileOf(item, view)}.png`);
      }
    }
  });

  test("show only the item on a Prop Sheet, at true scale", () => {
    const [crossbow] = turnaroundOf(brassbelly)?.heldItems ?? [];
    if (!crossbow) {
      throw new Error("no held item");
    }
    const prompt = propPromptOf(brassbelly, crossbow, "side");

    expect(prompt).toContain("no hand, no figure");
    expect(prompt).toContain(crossbow.scale);
    expect(prompt).toContain("square image with a 1:1 aspect");
    expect(prompt).toContain("both curved sides of the bow");
  });

  test("make the Illustration Cutout from the front view, not from the Boss Illustration", () => {
    const prompt = cutoutPromptOf(brassbelly);

    expect(prompt).toContain("front view");
    expect(prompt).toContain("transparent");
    expect(prompt).not.toContain("Boss Illustration");
  });

  test("leave out the Turnaround of a Boss with no ADR-0023 entry", () => {
    const tamsin = boss("captain-tamsin-lockbolt");

    expect(turnaroundOf(tamsin)).toBeUndefined();
    expect(promptFileOf(tamsin)).not.toContain("## front");
    expect(promptFileOf(tamsin)).toContain("## Main illustration");
  });
});

describe("the assets of a Boss record", () => {
  test("add 3 Prop Sheet views for each held item of an ADR-0023 Boss", () => {
    expect(assetKeysOf(brassbelly)).toEqual([
      "illustration",
      "cutout",
      ...VIEWS,
      "prop-ornate-crossbow-front",
      "prop-ornate-crossbow-side",
      "prop-ornate-crossbow-back",
    ]);
  });

  test("stay at 7 for a Boss with no ADR-0023 entry", () => {
    expect(assetKeysOf(boss("seer-vell"))).toEqual([
      "illustration",
      "cutout",
      ...VIEWS,
    ]);
  });
});
