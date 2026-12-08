import type { Material } from "three";
import {
  AdditiveBlending,
  Color,
  MeshBasicMaterial,
  NormalBlending,
} from "three";
import type { Behavior, ParticleSystemParameters } from "three.quarks";
import {
  ApplyForce,
  Bezier,
  ColorOverLife,
  ConeEmitter,
  ConstantColor,
  ConstantValue,
  Gradient,
  IntervalValue,
  Noise,
  OrbitOverLife,
  ParticleSystem,
  PiecewiseBezier,
  PointEmitter,
  RenderMode,
  RotationOverLife,
  SizeOverLife,
  SpeedOverLife,
  SphereEmitter,
  Vector3,
  Vector4,
} from "three.quarks";

import {
  BLOCKED_HIT,
  DAMAGE_COLORS,
  FX_ANCHORS,
  HEAL_COLOR,
} from "@/core/components/game/tokens";
import type { TileName } from "@/features/battle/scene/vfx/quarks-atlas";
import {
  quarksAtlas,
  TILE_COUNT,
  TILES,
} from "@/features/battle/scene/vfx/quarks-atlas";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

type Blend = "add" | "alpha";

const materials = new Map<Blend, Material>();

/** One shared material for each blend mode, so the systems batch into few draws. */
const materialOf = (blend: Blend): Material => {
  const hit = materials.get(blend);
  if (hit) {
    return hit;
  }
  const material = new MeshBasicMaterial({
    map: quarksAtlas(),
    transparent: true,
    depthWrite: false,
    blending: blend === "add" ? AdditiveBlending : NormalBlending,
  });
  materials.set(blend, material);
  return material;
};

/** A linear RGBA color for a hex string. */
export const rgba = (hex: string, alpha = 1): Vector4 => {
  const color = new Color(hex);
  return new Vector4(color.r, color.g, color.b, alpha);
};

export const curve = (a: number, b: number, c: number, d: number) =>
  new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]);

/** White to clear over the life. The start color gives the tint. */
export const fadeOut = (hold = 0.5) =>
  new ColorOverLife(
    new Gradient(
      [
        [new Vector3(1, 1, 1), 0],
        [new Vector3(1, 1, 1), 1],
      ],
      [
        [1, 0],
        [1, hold],
        [0, 1],
      ]
    )
  );

/** In, then out. */
export const fadeInOut = () =>
  new ColorOverLife(
    new Gradient(
      [
        [new Vector3(1, 1, 1), 0],
        [new Vector3(1, 1, 1), 1],
      ],
      [
        [0, 0],
        [1, 0.15],
        [1, 0.6],
        [0, 1],
      ]
    )
  );

/** Hot white, to the start color, to a dark end: an ember that cools. */
const cools = (end: string) => {
  const dark = new Color(end);
  return new ColorOverLife(
    new Gradient(
      [
        [new Vector3(1.6, 1.5, 1.3), 0],
        [new Vector3(1, 1, 1), 0.3],
        [new Vector3(dark.r * 3, dark.g * 3, dark.b * 3), 1],
      ],
      [
        [1, 0],
        [1, 0.6],
        [0, 1],
      ]
    )
  );
};

export const gravity = (amount: number) =>
  new ApplyForce(new Vector3(0, -1, 0), new ConstantValue(amount));
export const lift = (amount: number) =>
  new ApplyForce(new Vector3(0, 1, 0), new ConstantValue(amount));

interface SystemOptions {
  readonly tile: TileName;
  readonly blend: Blend;
  readonly color: Vector4;
  readonly life: readonly [number, number];
  readonly speed: readonly [number, number];
  readonly size: readonly [number, number];
  /** Where the particles start, and their direction. */
  readonly source: NonNullable<ParticleSystemParameters["shape"]>;
  readonly behaviors: readonly Behavior[];
  /** A one-shot burst count, or a rate for a loop. */
  readonly burst?: number;
  readonly rate?: number;
  /** How long a loop or a stream emits, in seconds. */
  readonly duration?: number;
  readonly looping?: boolean;
  readonly stretched?: number;
  readonly rotation?: readonly [number, number];
  /** Points the emitter shape up (+y), for cones and circles. */
  readonly up?: boolean;
}

export const system = (options: SystemOptions): ParticleSystem => {
  const made = new ParticleSystem({
    duration: options.duration ?? 1,
    looping: options.looping ?? false,
    worldSpace: true,
    startLife: new IntervalValue(...options.life),
    startSpeed: new IntervalValue(...options.speed),
    startSize: new IntervalValue(...options.size),
    startRotation: options.rotation
      ? new IntervalValue(...options.rotation)
      : new ConstantValue(0),
    startColor: new ConstantColor(options.color),
    emissionOverTime: new ConstantValue(options.rate ?? 0),
    emissionBursts: options.burst
      ? [
          {
            time: 0,
            count: new ConstantValue(options.burst),
            cycle: 1,
            interval: 0.01,
            probability: 1,
          },
        ]
      : [],
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- three.quarks names this parameter `shape`.
    shape: options.source,
    material: materialOf(options.blend),
    renderMode: options.stretched
      ? RenderMode.StretchedBillBoard
      : RenderMode.BillBoard,
    rendererEmitterSettings: options.stretched
      ? { speedFactor: options.stretched, lengthFactor: 1 }
      : undefined,
    startTileIndex: new ConstantValue(TILES[options.tile]),
    uTileCount: TILE_COUNT,
    vTileCount: TILE_COUNT,
    // Smoke and dust draw before the light, so a flame shines through its smoke.
    renderOrder: options.blend === "add" ? 6 : 3,
    behaviors: [...options.behaviors],
  });
  if (options.up) {
    made.emitter.rotation.x = -Math.PI / 2;
  }
  return made;
};

/** The height of an emitter over the place where it plays (`quarks-fx.ts`). */
export const EMIT_LIFT = new WeakMap<ParticleSystem, number>();

/** Moves the emitter of `made` up by `height` over the place where it plays. */
const raised = (made: ParticleSystem, height: number): ParticleSystem => {
  EMIT_LIFT.set(made, height);
  return made;
};

const sphere = (radius: number) => new SphereEmitter({ radius, thickness: 1 });
const cone = (radius: number, angle: number) =>
  new ConeEmitter({ radius, angle, thickness: 1 });

/** Fast sparks that fly out, streak and fall. */
export const sparks = (
  color: string,
  count: number,
  options: {
    readonly speed?: readonly [number, number];
    readonly jitter?: number;
  } = {}
): ParticleSystem =>
  system({
    tile: "spark",
    blend: "add",
    color: rgba(color, 1),
    life: [0.25, 0.5],
    speed: options.speed ?? [3.5, 7.5],
    size: [0.07, 0.13],
    source: sphere(0.12),
    burst: count,
    stretched: 0.12,
    behaviors: [
      gravity(9),
      new SpeedOverLife(curve(1, 0.7, 0.4, 0.2)),
      fadeOut(0.4),
      ...(options.jitter
        ? [new Noise(new ConstantValue(6), new ConstantValue(options.jitter))]
        : []),
    ],
  });

/** Embers that burst out, cool, and rise on the heat. */
export const embers = (
  count: number,
  rate = 0,
  looping = false
): ParticleSystem =>
  system({
    tile: "ember",
    blend: "add",
    color: rgba(VFX_COLORS.ember, 1),
    life: looping ? [0.8, 1.5] : [0.6, 1.3],
    speed: looping ? [0.3, 0.8] : [1.8, 4.2],
    size: looping ? [0.07, 0.13] : [0.08, 0.17],
    source: looping ? cone(0.25, 0.4) : sphere(0.2),
    up: looping,
    burst: count,
    rate,
    looping,
    stretched: looping ? 0.04 : 0.05,
    behaviors: [
      lift(looping ? 1.2 : 2.5),
      new SpeedOverLife(curve(1, 0.6, 0.45, 0.4)),
      new Noise(new ConstantValue(2.5), new ConstantValue(0.9)),
      cools(VFX_COLORS.fireDeep),
    ],
  });

/** Dark smoke that rolls up. */
export const smoke = (
  color: string,
  count: number,
  options: {
    readonly rate?: number;
    readonly looping?: boolean;
    readonly alpha?: number;
    readonly size?: readonly [number, number];
  } = {}
): ParticleSystem =>
  system({
    tile: "smoke",
    blend: "alpha",
    color: rgba(color, options.alpha ?? 0.7),
    life: [0.9, 1.6],
    speed: [0.25, 0.7],
    size: options.size ?? [0.55, 0.95],
    rotation: [0, Math.PI * 2],
    source: cone(0.2, 0.5),
    up: true,
    burst: count,
    rate: options.rate,
    looping: options.looping,
    behaviors: [
      lift(0.4),
      new SizeOverLife(curve(0.5, 1, 1.4, 1.8)),
      new RotationOverLife(new IntervalValue(-0.6, 0.6)),
      fadeInOut(),
    ],
  });

/** Dust that rolls out low along the ground. */
export const dust = (
  count: number,
  size: readonly [number, number]
): ParticleSystem =>
  system({
    tile: "dust",
    blend: "alpha",
    color: rgba(VFX_COLORS.dust, 0.75),
    life: [0.5, 0.9],
    speed: [0.6, 1.5],
    size,
    rotation: [0, Math.PI * 2],
    source: cone(0.15, 1.4),
    up: true,
    burst: count,
    behaviors: [
      gravity(1.5),
      new SpeedOverLife(curve(1, 0.4, 0.15, 0)),
      new SizeOverLife(curve(0.6, 1, 1.3, 1.5)),
      fadeOut(0.3),
    ],
  });

/** Motes of light that rise and turn round the middle. */
export const motes = (
  color: string,
  options: {
    readonly count?: number;
    readonly rate?: number;
    readonly looping?: boolean;
    readonly duration?: number;
    readonly radius?: number;
    readonly tile?: TileName;
    readonly size?: readonly [number, number];
    readonly rise?: number;
    readonly orbit?: number;
  } = {}
): ParticleSystem =>
  system({
    tile: options.tile ?? "mote",
    blend: "add",
    color: rgba(color, 1),
    life: [0.8, 1.4],
    speed: [0.05, 0.3],
    size: options.size ?? [0.1, 0.2],
    source: new ConeEmitter({
      radius: options.radius ?? 0.5,
      angle: 0.05,
      thickness: 0.3,
    }),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.looping,
    duration: options.duration,
    behaviors: [
      lift(options.rise ?? 1.4),
      new OrbitOverLife(
        new ConstantValue(options.orbit ?? 2.2),
        new Vector3(0, 1, 0)
      ),
      new SizeOverLife(curve(0.3, 1, 1, 0)),
      fadeInOut(),
    ],
  });

/** Particles that fall from the figure under gravity (blood, poison). */
export const drops = (
  color: string,
  options: {
    readonly count?: number;
    readonly rate?: number;
    readonly looping?: boolean;
  }
): ParticleSystem =>
  system({
    tile: "drop",
    blend: "alpha",
    color: rgba(color, 1),
    life: options.looping ? [0.5, 0.8] : [0.5, 0.9],
    speed: options.looping ? [0.05, 0.2] : [1.5, 3.2],
    size: [0.07, 0.13],
    source: sphere(options.looping ? 0.25 : 0.15),
    burst: options.count,
    rate: options.rate,
    looping: options.looping,
    stretched: 0.03,
    behaviors: [gravity(9), fadeOut(0.75)],
  });

export const bubbles = (
  color: string,
  options: {
    readonly count?: number;
    readonly rate?: number;
    readonly looping?: boolean;
  }
): ParticleSystem =>
  system({
    tile: "bubble",
    blend: "add",
    color: rgba(color, 1),
    life: [0.8, 1.5],
    speed: options.looping ? [0.2, 0.5] : [0.6, 1.4],
    size: [0.07, 0.18],
    source: options.looping ? cone(0.3, 0.3) : sphere(0.25),
    up: options.looping,
    burst: options.count,
    rate: options.rate,
    looping: options.looping,
    behaviors: [
      lift(0.6),
      new Noise(new ConstantValue(3), new ConstantValue(0.4)),
      new SizeOverLife(curve(0.4, 1, 1.1, 1.3)),
      fadeOut(0.7),
    ],
  });

export const flakes = (options: {
  readonly count?: number;
  readonly rate?: number;
  readonly looping?: boolean;
}): ParticleSystem =>
  system({
    tile: "flake",
    blend: "add",
    color: rgba(VFX_COLORS.snowflake, 0.9),
    life: options.looping ? [1.4, 2.2] : [0.8, 1.4],
    speed: options.looping ? [0.05, 0.2] : [1, 2.6],
    size: [0.09, 0.17],
    rotation: [0, Math.PI * 2],
    source: sphere(options.looping ? 0.45 : 0.25),
    burst: options.count,
    rate: options.rate,
    looping: options.looping,
    behaviors: [
      gravity(options.looping ? 0.4 : 1.8),
      new SpeedOverLife(curve(1, 0.5, 0.3, 0.2)),
      new RotationOverLife(new IntervalValue(-2, 2)),
      new Noise(new ConstantValue(1.5), new ConstantValue(0.3)),
      fadeInOut(),
    ],
  });

/** Star glints that wink on and off over the ice. */
const glints = (options: {
  readonly count?: number;
  readonly rate?: number;
  readonly looping?: boolean;
}): ParticleSystem =>
  system({
    tile: "star",
    blend: "add",
    color: rgba(VFX_COLORS.frostStar, 1),
    life: options.looping ? [0.25, 0.55] : [0.3, 0.7],
    speed: options.looping ? [0, 0.05] : [0.6, 1.8],
    size: options.looping ? [0.1, 0.26] : [0.12, 0.3],
    rotation: [0, Math.PI / 4],
    source: sphere(options.looping ? 0.5 : 0.3),
    burst: options.count,
    rate: options.rate,
    looping: options.looping,
    behaviors: [new SizeOverLife(curve(0, 1, 0.8, 0)), fadeInOut()],
  });

/** Cold vapor that rolls off the ice, sinks and spreads over the ground. */
const coldVapor = (options: {
  readonly rate: number;
  readonly looping: boolean;
}): ParticleSystem =>
  system({
    tile: "smoke",
    blend: "alpha",
    color: rgba(VFX_COLORS.frostLight, 0.09),
    life: [1.6, 2.6],
    speed: [0.2, 0.4],
    size: [0.3, 0.5],
    rotation: [0, Math.PI * 2],
    source: new ConeEmitter({ radius: 0.3, angle: 1.4, thickness: 1 }),
    up: true,
    rate: options.rate,
    looping: options.looping,
    behaviors: [
      gravity(0.25),
      new SpeedOverLife(curve(1, 0.6, 0.3, 0.1)),
      new SizeOverLife(curve(0.6, 1, 1.4, 1.8)),
      new RotationOverLife(new IntervalValue(-0.4, 0.4)),
      fadeInOut(),
    ],
  });

export const shards = (count: number): ParticleSystem =>
  system({
    tile: "shard",
    blend: "add",
    color: rgba(VFX_COLORS.frostLight, 1),
    life: [0.35, 0.7],
    speed: [2.5, 5],
    size: [0.12, 0.24],
    rotation: [0, Math.PI * 2],
    source: sphere(0.15),
    burst: count,
    behaviors: [
      gravity(7),
      new RotationOverLife(new IntervalValue(-9, 9)),
      fadeOut(0.5),
    ],
  });

/** Splinters of bark and thorn that the bramble throws up as it grows. */
export const splinters = (count: number): ParticleSystem =>
  system({
    tile: "shard",
    blend: "alpha",
    color: rgba(VFX_COLORS.brambleSplinter, 1),
    life: [0.45, 0.8],
    speed: [1.4, 2.8],
    size: [0.05, 0.09],
    rotation: [0, Math.PI * 2],
    source: cone(0.4, 0.7),
    up: true,
    burst: count,
    behaviors: [
      gravity(6),
      new RotationOverLife(new IntervalValue(-8, 8)),
      fadeOut(0.5),
    ],
  });

/** A short flash of light: one big glow particle, as a light kick in a burst. */
export const pop = (color: string, size: number): ParticleSystem =>
  system({
    tile: "glow",
    blend: "add",
    color: rgba(color, 1),
    life: [0.18, 0.22],
    speed: [0, 0],
    size: [size, size],
    source: new PointEmitter(),
    burst: 1,
    behaviors: [new SizeOverLife(curve(0.6, 1.1, 1.2, 1.3)), fadeOut(0.1)],
  });

/**
 * Motes of light that rush in from all round to the middle: energy that
 * gathers before an attack. `seconds` is how long they keep coming.
 */
export const gather = (
  color: string,
  options: {
    readonly rate: number;
    readonly seconds: number;
    readonly radius: number;
  }
): ParticleSystem =>
  system({
    tile: "glow",
    blend: "add",
    color: rgba(color, 1),
    life: [0.32, 0.4],
    speed: [-options.radius * 2.8, -options.radius * 2.4],
    size: [0.06, 0.14],
    source: new SphereEmitter({ radius: options.radius, thickness: 0.2 }),
    rate: options.rate,
    duration: options.seconds,
    stretched: 0.05,
    behaviors: [new SizeOverLife(curve(0.4, 1, 1, 0.2)), fadeInOut()],
  });

/** Rock and earth that a heavy impact throws up, and that falls back. */
export const debris = (count: number): ParticleSystem =>
  system({
    tile: "shard",
    blend: "alpha",
    color: rgba(VFX_COLORS.debris, 1),
    life: [0.6, 1.1],
    speed: [3, 6.5],
    size: [0.08, 0.2],
    rotation: [0, Math.PI * 2],
    source: cone(0.4, 0.6),
    up: true,
    burst: count,
    behaviors: [
      gravity(11),
      new RotationOverLife(new IntervalValue(-10, 10)),
      fadeOut(0.7),
    ],
  });

/**
 * A storm of embers round a burning figure: they rise on the heat, spiral in
 * the turbulence, and cool from white to a dull red before they go out.
 */
const emberStorm = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "ember",
    blend: "add",
    color: rgba(VFX_COLORS.ember, 1),
    life: [0.6, 1.3],
    speed: [0.4, 1.2],
    size: [0.03, 0.08],
    source: cone(0.38, 0.35),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    stretched: 0.06,
    behaviors: [
      lift(1.8),
      new SpeedOverLife(curve(1, 0.75, 0.6, 0.5)),
      new Noise(new ConstantValue(3.2), new ConstantValue(1.8)),
      new SizeOverLife(curve(1, 1, 0.75, 0.2)),
      cools(VFX_COLORS.fireDeep),
    ],
  });

/** Hot sparks that crack out of the fire, arc and fall. */
const crackle = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "spark",
    blend: "add",
    color: rgba(VFX_COLORS.ember, 1),
    life: [0.25, 0.55],
    speed: [2.2, 4.8],
    size: [0.025, 0.055],
    source: cone(0.25, 0.75),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    stretched: 0.1,
    behaviors: [gravity(6), cools(VFX_COLORS.fireDeep)],
  });

/** Tongues of flame that peel off the fire and burn out as they rise. */
const flameLicks = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "glow",
    blend: "add",
    color: rgba(VFX_COLORS.fireLight, 0.85),
    life: [0.3, 0.55],
    speed: [0.6, 1.3],
    size: [0.15, 0.28],
    source: cone(0.3, 0.25),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    stretched: 0.18,
    behaviors: [
      lift(1.4),
      new SizeOverLife(curve(0.6, 1, 0.7, 0)),
      new Noise(new ConstantValue(2), new ConstantValue(0.8)),
      cools(VFX_COLORS.fireDeep),
    ],
  });

/** Black ash that flutters up out of the smoke and tumbles. */
const ash = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "shard",
    blend: "alpha",
    color: rgba(VFX_COLORS.smokeDeep, 0.9),
    life: [1.2, 2.2],
    speed: [0.4, 1],
    size: [0.03, 0.06],
    rotation: [0, Math.PI * 2],
    source: cone(0.3, 0.4),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    behaviors: [
      lift(0.5),
      new Noise(new ConstantValue(2.2), new ConstantValue(1.2)),
      new RotationOverLife(new IntervalValue(-8, 8)),
      fadeInOut(),
    ],
  });

/** A thick plume of smoke that rolls up over the fire and spreads. */
const plume = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "smoke",
    blend: "alpha",
    color: rgba(VFX_COLORS.smoke, 0.5),
    life: [1.4, 2.4],
    speed: [0.35, 0.75],
    size: [0.35, 0.6],
    rotation: [0, Math.PI * 2],
    source: cone(0.18, 0.3),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    behaviors: [
      lift(0.55),
      new SizeOverLife(curve(0.45, 1, 1.6, 2.2)),
      new RotationOverLife(new IntervalValue(-0.5, 0.5)),
      new Noise(new ConstantValue(0.8), new ConstantValue(0.35)),
      fadeInOut(),
    ],
  });

/**
 * Venom that sprays out of the bite in thick, stretched globs: it arcs up,
 * falls under gravity and darkens as it falls.
 */
const venomSpray = (count: number): ParticleSystem =>
  system({
    tile: "drop",
    blend: "alpha",
    color: rgba(VFX_COLORS.poisonLight, 1),
    life: [0.45, 0.85],
    speed: [1.6, 3.6],
    size: [0.06, 0.13],
    source: cone(0.12, 0.85),
    up: true,
    burst: count,
    stretched: 0.06,
    behaviors: [
      gravity(8),
      new ColorOverLife(
        new Gradient(
          [
            [new Vector3(1.3, 1.3, 1), 0],
            [new Vector3(0.8, 0.9, 0.6), 0.5],
            [new Vector3(0.35, 0.5, 0.25), 1],
          ],
          [
            [1, 0],
            [1, 0.7],
            [0, 1],
          ]
        )
      ),
    ],
  });

/**
 * Spores of light that drift up out of the venom and wander in the air:
 * small, slow, and always turning a little.
 */
const spores = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "mote",
    blend: "add",
    color: rgba(VFX_COLORS.poisonSpore, 1),
    life: [1.1, 2],
    speed: [0.15, 0.55],
    size: [0.035, 0.08],
    source: cone(0.45, 0.6),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    behaviors: [
      lift(0.35),
      new SpeedOverLife(curve(1, 0.5, 0.35, 0.3)),
      new Noise(new ConstantValue(1.6), new ConstantValue(0.6)),
      new OrbitOverLife(new ConstantValue(0.8), new Vector3(0, 1, 0)),
      new SizeOverLife(curve(0.2, 1, 1, 0)),
      fadeInOut(),
    ],
  });

/** Acid that hisses: tiny, hot specks that jump up from the pool and go out. */
const sizzle = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "spark",
    blend: "add",
    color: rgba(VFX_COLORS.poisonDrop, 1),
    life: [0.18, 0.4],
    speed: [0.6, 1.6],
    size: [0.02, 0.04],
    source: cone(0.5, 0.45),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    stretched: 0.06,
    behaviors: [
      gravity(3),
      new Noise(new ConstantValue(7), new ConstantValue(1.2)),
      fadeOut(0.3),
    ],
  });

/** Thick, green fumes that roll up from the venom and spread. */
const toxicFumes = (
  options: { readonly count?: number; readonly rate?: number } = {}
): ParticleSystem =>
  system({
    tile: "smoke",
    blend: "alpha",
    color: rgba(VFX_COLORS.poisonFume, 0.42),
    life: [1.1, 1.9],
    speed: [0.3, 0.75],
    size: [0.3, 0.55],
    rotation: [0, Math.PI * 2],
    source: cone(0.3, 0.45),
    up: true,
    burst: options.count,
    rate: options.rate,
    looping: options.rate !== undefined,
    behaviors: [
      lift(0.45),
      new SizeOverLife(curve(0.4, 1, 1.5, 2)),
      new RotationOverLife(new IntervalValue(-0.7, 0.7)),
      new Noise(new ConstantValue(0.9), new ConstantValue(0.4)),
      fadeInOut(),
    ],
  });

/** Venom that drips off the figure, slow at first, then falls. */
const venomDrips = (rate: number): ParticleSystem =>
  system({
    tile: "drop",
    blend: "alpha",
    color: rgba(VFX_COLORS.poisonLight, 0.95),
    life: [0.5, 0.75],
    speed: [0, 0.1],
    size: [0.05, 0.09],
    source: new SphereEmitter({ radius: 0.28, thickness: 0.4 }),
    rate,
    looping: true,
    stretched: 0.03,
    behaviors: [
      gravity(6),
      new SizeOverLife(curve(0.5, 1, 1, 0.9)),
      fadeOut(0.8),
    ],
  });

/** A fine spray of blood that a cut throws out: fast, stretched, it falls hard. */
const bloodSpray = (count: number): ParticleSystem =>
  system({
    tile: "drop",
    blend: "alpha",
    color: rgba(VFX_COLORS.bloodLight, 1),
    life: [0.45, 0.85],
    speed: [2.4, 5.2],
    size: [0.035, 0.08],
    source: cone(0.12, 1.15),
    up: true,
    burst: count,
    stretched: 0.06,
    behaviors: [
      gravity(10),
      new SpeedOverLife(curve(1, 0.85, 0.7, 0.6)),
      fadeOut(0.8),
    ],
  });

/** Heavy globs of blood that arc out slowly and drop. */
const bloodGlobs = (count: number): ParticleSystem =>
  system({
    tile: "drop",
    blend: "alpha",
    color: rgba(VFX_COLORS.blood, 1),
    life: [0.6, 1],
    speed: [1.4, 2.8],
    size: [0.09, 0.16],
    source: cone(0.1, 0.9),
    up: true,
    burst: count,
    stretched: 0.025,
    behaviors: [gravity(9), fadeOut(0.85)],
  });

/** A red mist that hangs in the air after the cut and sinks. */
const bloodMist = (count: number): ParticleSystem =>
  system({
    tile: "smoke",
    blend: "alpha",
    color: rgba(VFX_COLORS.bloodMist, 0.4),
    life: [0.6, 1.1],
    speed: [0.3, 0.9],
    size: [0.3, 0.55],
    rotation: [0, Math.PI * 2],
    source: sphere(0.15),
    burst: count,
    behaviors: [
      gravity(0.4),
      new SpeedOverLife(curve(1, 0.4, 0.2, 0.1)),
      new SizeOverLife(curve(0.5, 1, 1.4, 1.7)),
      new RotationOverLife(new IntervalValue(-0.8, 0.8)),
      fadeInOut(),
    ],
  });

/** Dim red motes that leave a Bleeding Unit and rise: its life seeps away. */
const lifeSeep = (rate: number): ParticleSystem =>
  system({
    tile: "glow",
    blend: "add",
    color: rgba(VFX_COLORS.bloodEssence, 0.9),
    life: [1, 1.6],
    speed: [0.1, 0.3],
    size: [0.05, 0.1],
    source: sphere(0.3),
    rate,
    looping: true,
    stretched: 0.08,
    behaviors: [
      lift(0.7),
      new Noise(new ConstantValue(1.6), new ConstantValue(0.5)),
      new SizeOverLife(curve(0.3, 1, 0.8, 0)),
      fadeInOut(),
    ],
  });

/** The one-shot particle bursts, by the name of the effect. */
export const BURST_RECIPES = {
  burn: () => [
    embers(18),
    emberStorm({ count: 18 }),
    crackle({ count: 10 }),
    flameLicks({ count: 6 }),
    raised(plume({ count: 3 }), 0.3),
    ash({ count: 5 }),
    pop(VFX_COLORS.fireLight, 1.1),
  ],
  "burn-tick": () => [
    emberStorm({ count: 12 }),
    crackle({ count: 5 }),
    flameLicks({ count: 4 }),
    raised(plume({ count: 1 }), 0.3),
  ],
  freeze: () => [
    shards(16),
    flakes({ count: 22 }),
    smoke(VFX_COLORS.frostMist, 4, { alpha: 0.35 }),
  ],
  thaw: () => [
    shards(26),
    glints({ count: 14 }),
    flakes({ count: 20 }),
    smoke(VFX_COLORS.frostMist, 5, { alpha: 0.4 }),
  ],
  paralyze: () => [
    sparks(DAMAGE_COLORS.lightning, 26, { jitter: 4 }),
    pop(DAMAGE_COLORS.lightning, 1.2),
  ],
  poison: () => [
    raised(venomSpray(26), 0.1),
    raised(bubbles(FX_ANCHORS.poison, { count: 16 }), -0.45),
    raised(spores({ count: 22 }), -0.3),
    raised(sizzle({ count: 10 }), -0.5),
    raised(toxicFumes({ count: 5 }), -0.35),
    pop(VFX_COLORS.poisonDrop, 0.8),
  ],
  "poison-tick": () => [
    raised(venomSpray(14), 0.05),
    raised(bubbles(FX_ANCHORS.poison, { count: 10 }), -0.45),
    raised(sizzle({ count: 6 }), -0.5),
    raised(toxicFumes({ count: 3 }), -0.35),
    pop(VFX_COLORS.poisonDrop, 0.6),
  ],
  entangle: () => [splinters(12), dust(8, [0.25, 0.45])],
  bleed: () => [
    bloodSpray(34),
    bloodGlobs(9),
    bloodMist(5),
    pop(VFX_COLORS.bloodSlash, 0.9),
  ],
  ward: () => [motes(FX_ANCHORS.holy, { count: 22, radius: 0.55 })],
  "ward-hit": () => [sparks(FX_ANCHORS.holy, 14, { speed: [2, 4.5] })],
  steadfast: () => [
    motes(FX_ANCHORS.iconSteadfast, { count: 18, radius: 0.6 }),
  ],
  exposed: () => [sparks(FX_ANCHORS.iconExposed, 18, { speed: [2.5, 5] })],
  grounded: () => [dust(12, [0.35, 0.7])],
  hobble: () => [
    sparks(VFX_COLORS.chainSpark, 22, { speed: [2, 4.5] }),
    dust(10, [0.25, 0.45]),
  ],
  "hit:physical": () => [
    sparks(VFX_COLORS.physicalSpark, 22),
    dust(4, [0.2, 0.35]),
  ],
  "hit:fire": () => [
    embers(24),
    smoke(VFX_COLORS.smoke, 3),
    sparks(VFX_COLORS.ember, 10),
  ],
  "hit:frost": () => [shards(12), flakes({ count: 14 })],
  "hit:holy": () => [
    motes(FX_ANCHORS.holy, { count: 16, radius: 0.4, rise: 2.4 }),
    sparks(VFX_COLORS.holySpark, 12, { speed: [2, 4] }),
  ],
  "hit:lightning": () => [
    sparks(DAMAGE_COLORS.lightning, 30, { speed: [4, 9], jitter: 6 }),
  ],
  "hit:blocked": () => [sparks(BLOCKED_HIT, 10, { speed: [2.5, 5] })],
  move: () => [dust(5, [0.2, 0.35])],
  push: () => [dust(12, [0.3, 0.55])],
  heal: () => [
    motes(HEAL_COLOR, {
      count: 14,
      radius: 0.5,
      tile: "cross",
      size: [0.1, 0.18],
    }),
    motes(VFX_COLORS.healMote, { count: 10, radius: 0.45 }),
  ],
  bulwark: () => [
    motes(FX_ANCHORS.shield, { count: 16, radius: 0.55 }),
    sparks(VFX_COLORS.shieldSpark, 10, { speed: [2, 4] }),
  ],
  crit: () => [
    sparks(VFX_COLORS.white, 26, { speed: [5, 10] }),
    pop(VFX_COLORS.white, 1.8),
  ],
  ring: () => [motes(VFX_COLORS.white, { count: 18, radius: 0.7 })],
  // The basic attacks (`attack-prims.ts`). The attack tints the light; the
  // smoke, the dust and the debris keep their colors.
  "attack:charge": () => [
    gather(VFX_COLORS.white, { rate: 40, seconds: 0.3, radius: 0.85 }),
  ],
  "attack:charge-heavy": () => [
    gather(VFX_COLORS.white, { rate: 80, seconds: 0.5, radius: 1.3 }),
    motes(VFX_COLORS.white, {
      rate: 30,
      duration: 0.5,
      radius: 0.9,
      rise: 1.6,
      orbit: 4,
      tile: "glow",
      size: [0.06, 0.12],
    }),
  ],
  "attack:release": () => [
    sparks(VFX_COLORS.white, 14, { speed: [2.5, 5] }),
    pop(VFX_COLORS.white, 1),
  ],
  "impact:melee": () => [
    sparks(VFX_COLORS.white, 24, { speed: [3.5, 8] }),
    pop(VFX_COLORS.white, 1.3),
    dust(4, [0.2, 0.35]),
  ],
  "impact:thrown": () => [
    sparks(VFX_COLORS.white, 20, { speed: [3, 7], jitter: 3 }),
    pop(VFX_COLORS.white, 1.1),
  ],
  "impact:arrow": () => [
    sparks(VFX_COLORS.white, 16, { speed: [3, 6.5] }),
    motes(VFX_COLORS.white, { count: 14, radius: 0.35, rise: 3, orbit: 1 }),
    pop(VFX_COLORS.white, 1.4),
  ],
  "impact:lance": () => [
    sparks(VFX_COLORS.white, 34, { speed: [4, 10], jitter: 2 }),
    embers(18),
    pop(VFX_COLORS.white, 2.2),
    smoke(VFX_COLORS.smoke, 4, { alpha: 0.5 }),
    debris(8),
  ],
  "impact:meteor": () => [
    sparks(VFX_COLORS.white, 44, { speed: [5, 12] }),
    embers(30),
    pop(VFX_COLORS.white, 3),
    debris(22),
    dust(16, [0.5, 0.95]),
    smoke(VFX_COLORS.smoke, 8, { alpha: 0.6, size: [0.8, 1.3] }),
  ],
} satisfies Readonly<Record<string, () => ParticleSystem[]>>;

export type BurstRecipe = keyof typeof BURST_RECIPES;

/** The steady particle loops on a Unit, by Status. */
export const LOOP_RECIPES = {
  burn: () => [
    raised(emberStorm({ rate: 11 }), -0.35),
    raised(crackle({ rate: 2 }), -0.3),
    raised(flameLicks({ rate: 4 }), -0.4),
    raised(plume({ rate: 1.8 }), 0.2),
    raised(ash({ rate: 1.2 }), 0),
  ],
  freeze: () => [
    flakes({ rate: 4, looping: true }),
    raised(glints({ rate: 7, looping: true }), -0.1),
    raised(coldVapor({ rate: 1.6, looping: true }), -0.4),
  ],
  paralyze: () => [
    system({
      tile: "spark",
      blend: "add",
      color: rgba(DAMAGE_COLORS.lightning, 1),
      life: [0.08, 0.18],
      speed: [1.5, 3.5],
      size: [0.03, 0.06],
      source: sphere(0.35),
      rate: 14,
      looping: true,
      stretched: 0.05,
      behaviors: [
        new Noise(new ConstantValue(8), new ConstantValue(3)),
        fadeOut(0.5),
      ],
    }),
  ],
  poison: () => [
    raised(bubbles(FX_ANCHORS.poison, { rate: 4, looping: true }), -0.5),
    raised(spores({ rate: 3.5 }), -0.35),
    raised(sizzle({ rate: 5 }), -0.55),
    raised(toxicFumes({ rate: 1.2 }), -0.4),
    raised(venomDrips(1.6), 0.05),
  ],
  // The bramble coil is the look; floating particles only make it messy.
  entangle: () => [],
  bleed: () => [
    drops(VFX_COLORS.blood, { rate: 2.5, looping: true }),
    lifeSeep(2.5),
  ],
  ward: () => [
    motes(FX_ANCHORS.holy, {
      rate: 5,
      looping: true,
      radius: 0.5,
      rise: 0.6,
      size: [0.05, 0.1],
    }),
  ],
  steadfast: () => [
    motes(FX_ANCHORS.iconSteadfast, {
      rate: 3,
      looping: true,
      radius: 0.55,
      rise: 0.8,
      size: [0.05, 0.1],
    }),
  ],
  exposed: () => [sparks(FX_ANCHORS.iconExposed, 0)],
  grounded: () => [],
  hobble: () => [],
} satisfies Readonly<Record<string, () => ParticleSystem[]>>;

/** The sparks behind a projectile: the layer moves the emitter with the head. */
export const trailRecipe = (): ParticleSystem =>
  system({
    tile: "glow",
    blend: "add",
    color: rgba(VFX_COLORS.white, 1),
    life: [0.25, 0.45],
    speed: [0.1, 0.5],
    size: [0.06, 0.14],
    source: sphere(0.06),
    rate: 0,
    looping: true,
    behaviors: [new SizeOverLife(curve(1, 0.7, 0.4, 0)), fadeOut(0.2)],
  });
