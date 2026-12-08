import { describe, expect, it } from "vitest";

import { DAMAGE_COLORS } from "@/core/components/game/tokens";
import type { FieldEffectView } from "@/features/battle/battle-view";
import { fieldLabels, fieldTiles } from "@/features/battle/scene/field-tiles";
import { laneZ, squareX } from "@/features/battle/scene/layout";

const blizzard: FieldEffectView = {
  id: 3,
  owner: "enemy",
  cardId: "mage.blizzard",
  lane: 0,
  position: 7,
  damageType: "frost",
  turns: 2,
};

/** A Blizzard area of 2 Squares: one Field Effect on each Square (ADR-0061). */
const area: readonly FieldEffectView[] = [
  blizzard,
  { ...blizzard, id: 4, position: 6 },
];

describe("fieldTiles", () => {
  it("tints the Square of each Field Effect in the Damage Type color", () => {
    const tiles = fieldTiles(area, 3);
    expect(tiles.map((tile) => [tile.x, tile.z])).toEqual([
      [squareX(7), laneZ(0, 3)],
      [squareX(6), laneZ(0, 3)],
    ]);
    expect(tiles.every((tile) => tile.color === DAMAGE_COLORS.frost)).toBe(
      true
    );
  });

  it("gives a weaker tint with fewer hits left, and a tile for each of two Field Effects on one Square", () => {
    const [two] = fieldTiles([blizzard], 3);
    const [one] = fieldTiles([{ ...blizzard, turns: 1 }], 3);
    expect(one?.opacity).toBeLessThan(two?.opacity ?? 0);
    expect(fieldTiles([blizzard, { ...blizzard, id: 9 }], 3)).toHaveLength(2);
  });
});

describe("fieldLabels", () => {
  it("puts the hits that are left of each Square in front of that Square, where its Unit does not stand", () => {
    const labels = fieldLabels([...area, { ...blizzard, id: 5, turns: 4 }], 3);
    expect(labels).toHaveLength(3);
    expect(labels[1]).toMatchObject({
      fieldId: 4,
      text: "2",
      damageType: "frost",
      x: squareX(6),
    });
    expect(labels[1]?.z).toBeGreaterThan(laneZ(0, 3) + 0.5);
    expect(labels[1]?.z).toBeLessThan(laneZ(1, 3) - 0.5);
  });

  it("puts the labels of two Field Effects on the same Square side by side", () => {
    const [first, second] = fieldLabels(
      [blizzard, { ...blizzard, id: 5, cardId: "mage.wildfire", turns: 4 }],
      3
    );
    expect(second?.text).toBe("4");
    expect(first?.x).toBeLessThan(squareX(7));
    expect(second?.x).toBeGreaterThan(squareX(7));
    expect(first?.z).toBe(second?.z);
  });
});

describe("a Field Effect with no Square on the Board", () => {
  const outside: FieldEffectView = { ...blizzard, lane: 5 };

  it("gives no tile and no label", () => {
    expect(fieldTiles([outside], 3)).toEqual([]);
    expect(fieldLabels([outside], 3)).toEqual([]);
  });

  it("does not change the tile and the label of another Field Effect", () => {
    expect(fieldTiles([outside, blizzard], 3)).toEqual(
      fieldTiles([blizzard], 3)
    );
    expect(fieldLabels([outside, blizzard], 3)).toEqual(
      fieldLabels([blizzard], 3)
    );
  });
});
