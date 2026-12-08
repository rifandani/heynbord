import { describe, expect, it } from "vitest";

import {
  arcPlace,
  CEREMONY_MS,
  faceAt,
  FLIP_MS,
  hasCeremony,
  heroTravel,
  REVEAL_STEP_MS,
  revealAllDelays,
  settleMs,
} from "@/features/packs/ceremony";

describe("the turn of a card", () => {
  it("is slower for a better Rank, and the face shows at half of it", () => {
    expect(FLIP_MS.common).toBeLessThan(FLIP_MS.rare);
    expect(FLIP_MS.rare).toBeLessThan(FLIP_MS.epic);
    expect(FLIP_MS.epic).toBeLessThan(FLIP_MS.legendary);
    expect(faceAt("legendary")).toBe(800);
  });

  it("has a ceremony only for Rare, Epic and Legendary cards", () => {
    expect(hasCeremony("common")).toBe(false);
    expect(hasCeremony("uncommon")).toBe(false);
    expect(hasCeremony("rare")).toBe(true);
    expect(hasCeremony("legendary")).toBe(true);
  });
});

describe("revealAllDelays", () => {
  it("turns the face-down cards one after the other", () => {
    expect(
      revealAllDelays(["common", "common", "uncommon"], new Set())
    ).toEqual([0, REVEAL_STEP_MS, REVEAL_STEP_MS * 2]);
  });

  it("gives no delay to a card that shows its face already", () => {
    expect(revealAllDelays(["common", "common", "rare"], new Set([0]))).toEqual(
      [0, 0, REVEAL_STEP_MS]
    );
  });

  it("waits for the ceremony of a Rare+ card before the next card", () => {
    const [, second = 0, third = 0] = revealAllDelays(
      ["common", "rare", "epic"],
      new Set()
    );
    expect(third - second).toBe((CEREMONY_MS.rare ?? 0) - 400);
  });
});

describe("settleMs", () => {
  it("is 0 when no card turns", () => {
    expect(settleMs([])).toBe(0);
  });

  it("waits for the full ceremony of a Rare+ card, and only the turn of a Common card", () => {
    expect(settleMs([{ rank: "common", delay: 0 }])).toBe(FLIP_MS.common);
    expect(
      settleMs([
        { rank: "legendary", delay: 0 },
        { rank: "common", delay: 3200 },
      ])
    ).toBe(Math.max(CEREMONY_MS.legendary ?? 0, 3200 + FLIP_MS.common));
  });
});

describe("heroTravel", () => {
  const view = { width: 1000, height: 800 };
  const card = { x: 800, y: 300, width: 150, height: 210 };

  it("grows a Rare card in its place", () => {
    const travel = heroTravel(card, view, 8, "rare");
    expect(travel.x).toBe(0);
    expect(travel.y).toBe(0);
    expect(travel.scale).toBeGreaterThan(1);
  });

  it("moves an Epic card to the center and stands it up", () => {
    const travel = heroTravel(card, view, 0, "epic");
    expect(travel.x).toBe(500 - 875);
    expect(travel.y).toBeCloseTo(368 - 405);
    expect(travel.rotate).toBe(-0);
  });

  it("turns the move back into the frame of a tilted place", () => {
    const flat = heroTravel(card, view, 0, "legendary");
    const tilted = heroTravel(card, view, 8, "legendary");
    expect(Math.hypot(tilted.x, tilted.y)).toBeCloseTo(
      Math.hypot(flat.x, flat.y)
    );
    expect(tilted.rotate).toBe(-8);
  });

  it("never grows a card past 60% of the screen height", () => {
    const small = { width: 1000, height: 500 };
    const travel = heroTravel(card, small, 0, "legendary");
    expect(travel.scale * card.height).toBeLessThanOrEqual(300.001);
  });
});

describe("arcPlace", () => {
  it("puts the middle card highest, and turns the end cards out", () => {
    const places = [0, 1, 2, 3, 4].map((index) => arcPlace(index, 5));
    expect(places[2]?.y).toBe(0);
    expect(places[0]?.y).toBeGreaterThan(places[1]?.y ?? 0);
    expect(places[0]?.tilt).toBeLessThan(0);
    expect(places[4]?.tilt).toBeGreaterThan(0);
  });
});
