import type { ParticleSystem } from "three.quarks";
import {
  ConstantValue,
  IntervalValue,
  Noise,
  OrbitOverLife,
  RotationOverLife,
  SizeOverLife,
  SphereEmitter,
  Vector3,
} from "three.quarks";

import { DAMAGE_COLORS, FX_ANCHORS } from "@/core/components/game/tokens";
import {
  bubbles,
  curve,
  debris,
  drops,
  dust,
  embers,
  fadeInOut,
  fadeOut,
  flakes,
  gather,
  gravity,
  lift,
  motes,
  pop,
  rgba,
  shards,
  smoke,
  sparks,
  splinters,
  system,
} from "@/features/battle/scene/vfx/quarks-recipes";
import { SKILL_COLORS } from "@/features/battle/scene/vfx/skill/tokens";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

const WHITE = VFX_COLORS.white;

/** Feathers of light that drift down and sway. */
const feathers = (count: number): ParticleSystem =>
  system({
    tile: "feather",
    blend: "alpha",
    color: rgba(SKILL_COLORS.feather, 0.95),
    life: [1.2, 1.9],
    speed: [0.2, 0.6],
    size: [0.16, 0.26],
    rotation: [0, Math.PI * 2],
    source: new SphereEmitter({ radius: 0.9, thickness: 1 }),
    burst: count,
    behaviors: [
      gravity(0.6),
      new Noise(new ConstantValue(1.2), new ConstantValue(0.8)),
      new RotationOverLife(new IntervalValue(-1.5, 1.5)),
      fadeInOut(),
    ],
  });

/** Glowing runes that rise and turn round the caster. */
const runes = (count: number): ParticleSystem =>
  system({
    tile: "rune",
    blend: "add",
    color: rgba(WHITE, 1),
    life: [0.7, 1.1],
    speed: [0.05, 0.2],
    size: [0.18, 0.3],
    source: new SphereEmitter({ radius: 1.1, thickness: 0.2 }),
    burst: count,
    behaviors: [
      lift(1.6),
      new OrbitOverLife(new ConstantValue(3), new Vector3(0, 1, 0)),
      new SizeOverLife(curve(0.2, 1, 1, 0.3)),
      fadeInOut(),
    ],
  });

/** Leaves that a gust lifts and whirls round. Light, so a tint colors them. */
const leaves = (count: number): ParticleSystem =>
  motes(WHITE, {
    count,
    radius: 0.9,
    tile: "leaf",
    size: [0.12, 0.22],
    rise: 1.8,
    orbit: 4,
  });

/** Snow that falls hard from the cloud of a blizzard. */
const snowfall = (): ParticleSystem =>
  system({
    tile: "flake",
    blend: "add",
    color: rgba(VFX_COLORS.snowflake, 0.95),
    life: [0.7, 1.1],
    speed: [0.2, 0.6],
    size: [0.08, 0.16],
    rotation: [0, Math.PI * 2],
    source: new SphereEmitter({ radius: 1.8, thickness: 1 }),
    rate: 120,
    duration: 0.6,
    behaviors: [
      gravity(4),
      new Noise(new ConstantValue(2), new ConstantValue(1.2)),
      new RotationOverLife(new IntervalValue(-3, 3)),
      fadeOut(0.6),
    ],
  });

/**
 * The particle bursts of the Skill Card casts (`skill/prims.ts`), by name.
 * A recipe of white light takes the tint of its cue; the tint colors only the
 * light (additive) systems, so smoke, dust and rock keep their colors.
 */
export const SKILL_RECIPES = {
  "skill:shockdust": () => [dust(18, [0.45, 0.9])],
  "skill:debris": () => [debris(14)],
  "skill:embers": () => [embers(30)],
  "skill:leaves": () => [leaves(18)],
  "skill:glint": () => [
    pop(WHITE, 1.4),
    sparks(WHITE, 12, { speed: [2, 4.5] }),
  ],
  "skill:feathers": () => [feathers(14)],
  "skill:motes": () => [motes(WHITE, { count: 22, radius: 0.7, rise: 2.4 })],
  "skill:converge": () => [
    gather(WHITE, { rate: 70, seconds: 0.35, radius: 1.2 }),
  ],
  "skill:runes": () => [runes(16)],
  "skill:sparks": () => [
    sparks(WHITE, 26, { speed: [3, 8], jitter: 5 }),
    pop(WHITE, 1.6),
  ],
  "skill:snowfall": () => [snowfall()],
  "skill:blast-earth": () => [
    debris(22),
    dust(14, [0.5, 1]),
    sparks(VFX_COLORS.physicalSpark, 14),
  ],
  "skill:blast-fire": () => [
    embers(60),
    smoke(VFX_COLORS.smoke, 6, { alpha: 0.4, size: [0.8, 1.3] }),
    sparks(VFX_COLORS.ember, 24, { speed: [4, 9] }),
    pop(VFX_COLORS.fireLight, 2),
  ],
  "skill:blast-frost": () => [
    shards(26),
    flakes({ count: 34 }),
    smoke(VFX_COLORS.frostMist, 6, { alpha: 0.4, size: [0.8, 1.3] }),
    pop(VFX_COLORS.frostLight, 2.2),
  ],
  "skill:blast-lightning": () => [
    sparks(DAMAGE_COLORS.lightning, 44, { speed: [4, 10], jitter: 6 }),
    pop(DAMAGE_COLORS.lightning, 2.8),
  ],
  "skill:blast-holy": () => [
    motes(FX_ANCHORS.holy, { count: 30, radius: 0.6, rise: 3 }),
    sparks(VFX_COLORS.holySpark, 18, { speed: [2, 5] }),
    feathers(8),
    pop(VFX_COLORS.holyLight, 2.4),
  ],
  "skill:blast-poison": () => [
    bubbles(FX_ANCHORS.poison, { count: 28 }),
    drops(VFX_COLORS.poisonDrop, { count: 16 }),
    smoke(VFX_COLORS.poisonDeep, 5, { alpha: 0.5 }),
  ],
  "skill:blast-blood": () => [
    drops(VFX_COLORS.blood, { count: 28 }),
    sparks(VFX_COLORS.bloodLight, 12),
  ],
  "skill:blast-nature": () => [
    splinters(18),
    motes(VFX_COLORS.brambleThorn, {
      count: 14,
      radius: 0.6,
      tile: "leaf",
      size: [0.1, 0.2],
      rise: 1.4,
      orbit: 3,
    }),
  ],
  "skill:blast-wind": () => [
    dust(10, [0.3, 0.6]),
    motes(SKILL_COLORS.windLight, {
      count: 16,
      radius: 0.7,
      tile: "leaf",
      size: [0.1, 0.2],
      rise: 1.6,
      orbit: 5,
    }),
  ],
  "skill:blast-light": () => [
    motes(WHITE, { count: 26, radius: 0.6, rise: 2.6 }),
    sparks(WHITE, 14, { speed: [2, 4.5] }),
    pop(WHITE, 2),
  ],
  "skill:blast-war": () => [
    embers(40),
    sparks(WHITE, 18, { speed: [3, 7] }),
    pop(WHITE, 2),
  ],
} satisfies Readonly<Record<string, () => ParticleSystem[]>>;

export type SkillRecipe = keyof typeof SKILL_RECIPES;
