import type { ModeName, StyleName } from "@/features/battle/scene/vfx/styles";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

/**
 * One procedural effect quad (`prim-shader.ts`). It is a pure value: the
 * scene draws what the effect functions give for the playback time, so
 * pause, speed and the Battle Log Play all show the same effect at the same
 * time.
 */
export interface Prim {
  readonly style: StyleName;
  readonly mode: ModeName;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** In world units. A negative width mirrors the quad. */
  readonly w: number;
  readonly h: number;
  /** In radians: around the view axis, or around the vertical axis on the ground. */
  readonly rot: number;
  /** The main color. */
  readonly color: string;
  /** The second color: the dark end of a ramp, or the shade. */
  readonly color2: string;
  /** The strength: it multiplies the light, or the coverage of an alpha style. */
  readonly intensity: number;
  /** 0 to 1 over the life of the effect. */
  readonly age: number;
  readonly seed: number;
  /** A value of the style: a reveal, a growth, a ring width or a ripple. */
  readonly extra: number;
}

type PrimInput = Partial<Omit<Prim, "style" | "mode" | "x" | "y" | "z">> &
  Pick<Prim, "x" | "y" | "z">;

export const prim = (
  style: StyleName,
  mode: ModeName,
  input: PrimInput
): Prim => ({
  w: 1,
  h: 1,
  rot: 0,
  color: VFX_COLORS.white,
  color2: VFX_COLORS.black,
  intensity: 1,
  age: 0,
  seed: 0,
  extra: 0,
  ...input,
  style,
  mode,
});

export const clamp01 = (value: number): number =>
  Math.min(Math.max(value, 0), 1);
export const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;
export const outCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
export const outQuart = (t: number): number => 1 - (1 - clamp01(t)) ** 4;
/** Fast up, slow down: a flash that peaks at `peak` of the life. */
export const flash = (age: number, peak = 0.08): number =>
  age < peak ? age / peak : (1 - (age - peak) / (1 - peak)) ** 2;
/** In, then out: 0 at the two ends. */
export const bell = (age: number): number => Math.sin(clamp01(age) * Math.PI);

/** The ground under a figure: just over the Board, so it does not flicker. */
export const GROUND = 0.03;
