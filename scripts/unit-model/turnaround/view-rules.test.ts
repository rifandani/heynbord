import { describe, expect, test } from "bun:test";

import { cutoutProblemsOf, viewFileProblemsOf } from "./check.ts";
import { VIEW_SIZE } from "./turnaround.ts";

describe("the view file rule of the Turnaround admission", () => {
  test("passes a view of the Turnaround size", () => {
    expect(viewFileProblemsOf("front", { size: VIEW_SIZE })).toEqual([]);
  });

  test("fails on a missing view", () => {
    expect(viewFileProblemsOf("back")).toEqual([
      { view: "back", code: "missing", detail: "No back view." },
    ]);
  });

  test("fails on a view of the wrong size", () => {
    expect(
      viewFileProblemsOf("side", { size: { width: 800, height: 800 } })
    ).toEqual([
      {
        view: "side",
        code: "size",
        detail: `800 × 800. Required: ${VIEW_SIZE.width} × ${VIEW_SIZE.height}.`,
      },
    ]);
  });
});

describe("the Illustration Cutout rule of the shared admission", () => {
  test("passes an Illustration Cutout with transparent pixels", () => {
    expect(cutoutProblemsOf({ hasAlpha: true, isOpaque: false })).toEqual([]);
  });

  test.each([
    { hasAlpha: false, isOpaque: true },
    { hasAlpha: true, isOpaque: true },
  ])(
    "fails on an Illustration Cutout with no transparent pixels: %o",
    (alpha) => {
      expect(cutoutProblemsOf(alpha).map(({ code }) => code)).toEqual([
        "alpha",
      ]);
    }
  );
});
