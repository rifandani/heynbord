import { LANE_LENGTH } from "@workspace/rules";

import { DAMAGE_COLORS } from "@/core/components/game/tokens";
import type { FieldEffectView } from "@/features/battle/battle-view";
import { laneZ, squareX } from "@/features/battle/scene/layout";

/** One tinted Square of a Field Effect on the Board. */
export interface FieldTile {
  readonly fieldId: number;
  readonly x: number;
  readonly z: number;
  readonly color: string;
  readonly opacity: number;
}

/** The number of hits that are left, at the front edge of the Square of a Field Effect. */
export interface FieldLabel {
  readonly fieldId: number;
  readonly text: string;
  readonly damageType: FieldEffectView["damageType"];
  readonly x: number;
  readonly z: number;
}

/**
 * The tile opacity of a Field Effect with 1 hit left, and more for each other
 * hit. The tiles must show clearly over the Battle Painting.
 */
const TILE_OPACITY = 0.5;
const TILE_OPACITY_PER_TURN = 0.12;
const MAX_TILE_OPACITY = 0.75;

/** Half the size of a Square, so the label goes past the edge of its Square. */
const HALF_SQUARE = 0.5;

/** The label is this far in front of its Square, in the gap between the Lanes, so no Unit stands on it. */
const LABEL_GAP = 0.2;

/** The space between the labels of two Field Effects on the same Square. */
const LABEL_SPACING = 0.4;

/** True when the Square of `field` is on the Board. */
export const fieldOnBoard = (field: FieldEffectView, lanes: number): boolean =>
  field.lane >= 0 &&
  field.lane < lanes &&
  field.position >= 0 &&
  field.position < LANE_LENGTH;

/** The hits that a Field Effect has left after this one. */
export const hitsLeft = (field: FieldEffectView): number =>
  Math.max(field.turns - 1, 0);

/**
 * The tinted Square of each Field Effect on the Board (GDD 4.8, ADR-0061),
 * in the color of its Damage Type. More hits left give a stronger tint, so a
 * stacked Square shows stronger. Two Field Effects on the same Square each
 * give a tile.
 */
export const fieldTiles = (
  fields: readonly FieldEffectView[],
  lanes: number
): FieldTile[] =>
  fields.flatMap((field) =>
    fieldOnBoard(field, lanes)
      ? [
          {
            fieldId: field.id,
            x: squareX(field.position),
            z: laneZ(field.lane, lanes),
            color: DAMAGE_COLORS[field.damageType],
            opacity: Math.min(
              MAX_TILE_OPACITY,
              TILE_OPACITY + TILE_OPACITY_PER_TURN * hitsLeft(field)
            ),
          },
        ]
      : []
  );

/**
 * The label of hits left of each Field Effect: at the front edge of its
 * Square, in the gap in front of it, where the Unit of the Square does not
 * cover it. The labels of two Field Effects on the same Square stand side by
 * side.
 */
export const fieldLabels = (
  fields: readonly FieldEffectView[],
  lanes: number
): FieldLabel[] => {
  const shown = fields.filter((field) => fieldOnBoard(field, lanes));
  const sameSquare = (field: FieldEffectView) =>
    shown.filter(
      (other) => other.lane === field.lane && other.position === field.position
    );
  return shown.map((field) => {
    const square = sameSquare(field);
    const offset =
      (square.indexOf(field) - (square.length - 1) / 2) * LABEL_SPACING;
    return {
      fieldId: field.id,
      text: String(field.turns),
      damageType: field.damageType,
      x: squareX(field.position) + offset,
      z: laneZ(field.lane, lanes) + HALF_SQUARE + LABEL_GAP,
    };
  });
};
