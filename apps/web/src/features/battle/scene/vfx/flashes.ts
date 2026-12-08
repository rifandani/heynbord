import {
  DAMAGE_COLORS,
  FX_ANCHORS,
  HEAL_COLOR,
} from "@/core/components/game/tokens";
import type { Fx } from "@/features/battle/scene/fx";
import { fxLifetime } from "@/features/battle/scene/fx";
import type { BurstName } from "@/features/battle/scene/particles";
import { attackFlashes } from "@/features/battle/scene/vfx/attack-prims";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

/** A short light from an effect: it lights the Units and the Heroes near it. */
export interface Flash {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: string;
  /** 0 to about 1. The layer scales it to a light intensity. */
  readonly strength: number;
}

/** The color and the strength of the light of each burst. No entry: no light. */
const LIGHT_OF: Partial<
  Readonly<Record<BurstName, readonly [string, number]>>
> = {
  burn: [VFX_COLORS.fireFlash, 1],
  "burn-tick": [VFX_COLORS.fireFlash, 0.6],
  freeze: [FX_ANCHORS.frost, 0.8],
  paralyze: [DAMAGE_COLORS.lightning, 1],
  poison: [FX_ANCHORS.poison, 0.5],
  "poison-tick": [FX_ANCHORS.poison, 0.4],
  bleed: [VFX_COLORS.bloodSlash, 0.45],
  ward: [FX_ANCHORS.holy, 0.8],
  "ward-hit": [FX_ANCHORS.holy, 0.6],
  steadfast: [FX_ANCHORS.iconSteadfast, 0.7],
  exposed: [FX_ANCHORS.iconExposed, 0.5],
  "hit:physical": [VFX_COLORS.physicalGlow, 0.55],
  "hit:fire": [VFX_COLORS.fireFlash, 1],
  "hit:frost": [FX_ANCHORS.frost, 0.8],
  "hit:holy": [FX_ANCHORS.holy, 1],
  "hit:lightning": [DAMAGE_COLORS.lightning, 1.2],
  heal: [HEAL_COLOR, 0.7],
  bulwark: [FX_ANCHORS.shield, 0.7],
};

/** Up fast and down slowly, so a hit reads as a flash. */
const envelope = (age: number): number =>
  age < 0.06 ? age / 0.06 : (1 - (age - 0.06) / 0.94) ** 2;

/**
 * The strongest flashes at `time`, at most `count` of them. With reduced
 * motion, the light is steady and soft: no flash.
 */
export const flashesAt = (
  fxs: readonly Fx[],
  time: number,
  count: number,
  reducedMotion = false
): Flash[] => {
  const flashes: Flash[] = [];
  for (const fx of fxs) {
    if (fx.kind === "attack") {
      flashes.push(...attackFlashes(fx, time, reducedMotion));
      continue;
    }
    if (fx.kind !== "particles") {
      continue;
    }
    const light = LIGHT_OF[fx.burst];
    const age = (time - fx.start) / fxLifetime(fx);
    if (!light || age < 0 || age >= 1) {
      continue;
    }
    const [color, strength] = light;
    flashes.push({
      x: fx.x,
      y: fx.height + 0.4,
      z: fx.z + 0.6,
      color,
      strength:
        strength *
        fx.scale *
        (reducedMotion ? 0.35 * (1 - age) : envelope(age)),
    });
  }
  return flashes.toSorted((a, b) => b.strength - a.strength).slice(0, count);
};
