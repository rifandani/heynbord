import { describe, expect, test } from "bun:test";

import { bossSheetRowOf, unitSheetRowOf } from "./contact-sheet.ts";
import type { TurnaroundRecord } from "./turnaround.ts";

const VIEWS = {
  front: "front.webp",
  "three-quarter": "three-quarter.webp",
  side: "side.webp",
  back: "back.webp",
  details: "details.webp",
} as const;

const record = (more: Partial<TurnaroundRecord> = {}): TurnaroundRecord => ({
  id: "shieldbearer",
  source: "apps/web/public/creature/human/shieldbearer.webp",
  views: VIEWS,
  props: [],
  propSheets: [],
  cutout: "cutout.webp",
  approval: { status: "pending", by: "", date: "", notes: "" },
  ...more,
});

const DIR = "apps/web/art/units/reference/shieldbearer";

/** Every file exists, so a test of the row does not depend on the disk. */
const everyFileExists = () => true;

describe("the contact sheet row of a unit", () => {
  test("shows the card painting, the cutout and the 5 views", () => {
    expect(unitSheetRowOf(record(), everyFileExists)).toEqual({
      title: "shieldbearer (pending)",
      tiles: [
        {
          label: "card painting",
          file: "apps/web/public/creature/human/shieldbearer.webp",
        },
        { label: "cutout", file: `${DIR}/cutout.webp` },
        { label: "front", file: `${DIR}/front.webp` },
        { label: "three-quarter", file: `${DIR}/three-quarter.webp` },
        { label: "side", file: `${DIR}/side.webp` },
        { label: "back", file: `${DIR}/back.webp` },
        { label: "details", file: `${DIR}/details.webp` },
      ],
    });
  });

  test("adds each Prop Sheet view after the views", () => {
    const tiles = unitSheetRowOf(
      record({
        propSheets: [
          {
            item: "short sword",
            views: {
              front: "prop-short-sword-front.webp",
              side: "prop-short-sword-side.webp",
            },
            scale: "",
          },
        ],
      }),
      everyFileExists
    ).tiles.slice(7);
    expect(tiles).toEqual([
      {
        label: "short sword: front",
        file: `${DIR}/prop-short-sword-front.webp`,
      },
      { label: "short sword: side", file: `${DIR}/prop-short-sword-side.webp` },
    ]);
  });

  test("marks a missing Prop Sheet view, so that the sheet shows the gap", () => {
    const tiles = unitSheetRowOf(
      record({
        propSheets: [
          {
            item: "long crossbow",
            views: {
              side: "prop-long-crossbow-side.webp",
              top: "prop-long-crossbow-top.webp",
              front: "prop-long-crossbow-front.webp",
            },
            scale: "",
          },
        ],
      }),
      (file) => file.endsWith("front.webp")
    ).tiles.slice(7);
    expect(tiles).toEqual([
      {
        label: "long crossbow: side (missing)",
        file: `${DIR}/prop-long-crossbow-side.webp`,
        missing: true,
      },
      {
        label: "long crossbow: top (missing)",
        file: `${DIR}/prop-long-crossbow-top.webp`,
        missing: true,
      },
      {
        label: "long crossbow: front",
        file: `${DIR}/prop-long-crossbow-front.webp`,
      },
    ]);
  });

  test("adds the 5 mount views of a mounted unit", () => {
    const tiles = unitSheetRowOf(
      record({
        mount: {
          item: "powder barrel",
          views: {
            front: "mount-front.webp",
            "three-quarter": "mount-three-quarter.webp",
            side: "mount-side.webp",
            back: "mount-back.webp",
            details: "mount-details.webp",
          },
          scale: "",
        },
      }),
      everyFileExists
    ).tiles.slice(7);
    expect(tiles.map(({ label }) => label)).toEqual([
      "powder barrel: front",
      "powder barrel: three-quarter",
      "powder barrel: side",
      "powder barrel: back",
      "powder barrel: details",
    ]);
    expect(tiles[0]?.file).toBe(`${DIR}/mount-front.webp`);
  });

  test("names the approval of an approved record", () => {
    expect(
      unitSheetRowOf(
        record({
          approval: {
            status: "approved",
            by: "Maintainer",
            date: "2026-11-17",
            notes: "",
          },
        }),
        everyFileExists
      ).title
    ).toBe("shieldbearer (approved)");
  });
});

describe("the contact sheet row of a Boss", () => {
  test("shows the exported file of each asset in the order of the keys", () => {
    expect(
      bossSheetRowOf(
        "baron-brassbelly",
        {
          assets: {
            cutout: { export: "b/cutout.webp" },
            illustration: { export: "b/illustration.webp" },
          },
        },
        ["illustration", "cutout"]
      )
    ).toEqual({
      title: "baron-brassbelly (Boss)",
      tiles: [
        { label: "illustration", file: "b/illustration.webp" },
        { label: "cutout", file: "b/cutout.webp" },
      ],
    });
  });

  test("fails on an asset with no exported file", () => {
    expect(() =>
      bossSheetRowOf("baron-brassbelly", { assets: {} }, ["front"])
    ).toThrow("baron-brassbelly: no exported front");
  });
});
