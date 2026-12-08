import type {
  DustPresetKey,
  HitPresetKey,
  ImpactPresetKey,
} from "@/features/battle/scene/fx-presets";
import type { Status } from "@/features/battle/scene/status-visuals";

/** How long a Status burst plays at speed ×1, in scene seconds. */
export const BURST_DURATION = 0.7;

/**
 * A burst when a Status starts, when Burn or Poison deals damage, when a Ward
 * absorbs damage, when an attack hits, when a Unit moves or is Pushed onto a
 * Square, or when a Unit is healed or gets Bulwark. The effect layer (`vfx/`) gives each one its look.
 */
export type BurstName =
  | Status
  | "burn-tick"
  | "poison-tick"
  | "ward-hit"
  | HitPresetKey
  | DustPresetKey
  | ImpactPresetKey;

/**
 * A fixed number from 0 to 1 for three integers. The effects are only a
 * look, so this hash does not need the exact integer math of the rules.
 */
export const hash = (a: number, b: number, c: number): number => {
  const value = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43_758.5453;
  return value - Math.floor(value);
};
