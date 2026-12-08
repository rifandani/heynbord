import { FX_PRESETS } from "@/features/battle/scene/fx-presets";

/**
 * The look of a basic attack, from the Range of the attacker. Each tier has
 * its own shape; the Damage Type of the attacker gives its colors.
 *
 * - `melee` (Range 1): two blades cross at the target.
 * - `thrown` (Range 2): a spinning bladed disc on a low arc.
 * - `arrow` (Range 3): a drawn arrow of light on a high arc.
 * - `lance` (Range 4): a charged beam.
 * - `meteor` (Range 5 or more): a shot into the sky that falls on the target.
 */
export type AttackTier = "melee" | "thrown" | "arrow" | "lance" | "meteor";

/** The tier of an attack. A ranged attack always flies, also at Range 1. */
export const attackTier = (ranged: boolean, range: number): AttackTier => {
  if (!ranged) {
    return "melee";
  }
  if (range <= 2) {
    return "thrown";
  }
  if (range === 3) {
    return "arrow";
  }
  return range === 4 ? "lance" : "meteor";
};

/**
 * The time of an attack of each tier at speed ×1, and its phases. `base` and
 * `perUnit` are in ms: the attack needs `base` plus `perUnit` for each world
 * unit to the target. `release` is the progress of the attack when the
 * attack leaves the attacker, and `impact` the progress when it hits. The
 * hit (`DamageDealt`) follows the attack, so `impact` is at most 1.
 */
export const ATTACK_TIMING: Readonly<
  Record<
    AttackTier,
    {
      readonly base: number;
      readonly perUnit: number;
      readonly release: number;
      readonly impact: number;
    }
  >
> = {
  melee: { base: FX_PRESETS.melee.time, perUnit: 0, release: 0.5, impact: 0.5 },
  thrown: { base: 300, perUnit: 50, release: 0.3, impact: 1 },
  arrow: { base: 420, perUnit: 55, release: 0.4, impact: 1 },
  lance: { base: 600, perUnit: 15, release: 0.68, impact: 0.74 },
  meteor: { base: 780, perUnit: 12, release: 0.3, impact: 0.9 },
};

/** The time that an attack effect needs at speed ×1, in ms. */
export const attackNeed = (tier: AttackTier, distance: number): number =>
  ATTACK_TIMING[tier].base + ATTACK_TIMING[tier].perUnit * distance;
