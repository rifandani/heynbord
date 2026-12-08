import type { DamageType } from "@workspace/rules";

import {
  BLOCKED_HIT,
  DAMAGE_COLORS,
  FX_ANCHORS,
  HEAL_COLOR,
} from "@/core/components/game/tokens";
import type { FieldEffectView } from "@/features/battle/battle-view";
import { fieldOnBoard, hitsLeft } from "@/features/battle/scene/field-tiles";
import type { Fx } from "@/features/battle/scene/fx";
import { fxLifetime } from "@/features/battle/scene/fx";
import { laneZ, squareX } from "@/features/battle/scene/layout";
import type { BurstName } from "@/features/battle/scene/particles";
import { hash } from "@/features/battle/scene/particles";
import type { Status } from "@/features/battle/scene/status-visuals";
import { attackPrims } from "@/features/battle/scene/vfx/attack-prims";
import type { Prim } from "@/features/battle/scene/vfx/prim";
import {
  clamp01,
  flash,
  GROUND,
  lerp,
  outCubic,
  outQuart,
  prim,
} from "@/features/battle/scene/vfx/prim";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

/** The dark ends of the color ramps. */
const DEEP = {
  fire: VFX_COLORS.fireDeep,
  frost: VFX_COLORS.frostDeep,
  poison: VFX_COLORS.poisonDeep,
  holy: VFX_COLORS.holyDeep,
  blood: VFX_COLORS.bloodDeep,
  bramble: VFX_COLORS.brambleDeep,
  lightning: VFX_COLORS.lightningDeep,
  dust: VFX_COLORS.dustDeep,
  shield: VFX_COLORS.shieldDeep,
  smoke: VFX_COLORS.smokeDeep,
} as const;

/** Bright, hot versions of the anchors, for light. */
const LIGHT = {
  fire: VFX_COLORS.fireLight,
  ember: VFX_COLORS.ember,
  frost: VFX_COLORS.frostLight,
  poison: VFX_COLORS.poisonLight,
  holy: VFX_COLORS.holyLight,
  lightning: DAMAGE_COLORS.lightning,
  blood: VFX_COLORS.bloodLight,
  exposed: FX_ANCHORS.iconExposed,
  steadfast: FX_ANCHORS.iconSteadfast,
  shield: VFX_COLORS.shieldLight,
} as const;

/**
 * The coils of bramble round the legs of an Entangled Unit, from the feet up.
 * `radius` is in world units, round the middle of the figure.
 */
const BRAMBLE_COILS = [
  { height: 0.16, radius: 0.46, seed: 0 },
  { height: 0.42, radius: 0.36, seed: 7 },
] as const;

/** The bramble ring is at this radius of the quad (`prim-shader.ts`). */
const BRAMBLE_RING = 0.7;

/**
 * Bramble coils round a figure with its feet at `y`. Each coil is one quad
 * that lies level through the figure, so the figure hides the back of the
 * coil and the front of the coil is in front of the figure.
 */
const brambleAt = (
  x: number,
  y: number,
  z: number,
  options: {
    readonly scale: number;
    readonly grow: number;
    readonly intensity: number;
    readonly seed: number;
  }
): Prim[] =>
  BRAMBLE_COILS.map((coil) => {
    const size = ((coil.radius * 2) / BRAMBLE_RING) * options.scale;
    return prim("bramble", "ground", {
      x,
      y: y + coil.height * options.scale,
      z,
      w: size,
      h: size,
      color: VFX_COLORS.brambleThorn,
      color2: DEEP.bramble,
      intensity: options.intensity,
      seed: options.seed + coil.seed,
      extra: options.grow,
    });
  });

/** Where a burst plays. `y` is the middle of the figure; the feet are on the ground. */
export interface BurstAt {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly age: number;
  readonly scale: number;
  readonly seed: number;
  readonly mirror: boolean;
}

const groundRing = (
  at: BurstAt,
  color: string,
  size: number,
  options: { readonly width?: number; readonly speed?: number } = {}
): Prim =>
  prim("ring", "ground", {
    x: at.x,
    y: GROUND,
    z: at.z,
    w:
      size *
      at.scale *
      lerp(0.25, 1, outQuart(at.age * (options.speed ?? 1.4)) ** 0.6),
    h:
      size *
      at.scale *
      lerp(0.25, 1, outQuart(at.age * (options.speed ?? 1.4)) ** 0.6),
    color,
    color2: color,
    age: at.age,
    seed: at.seed,
    extra: options.width ?? 0.08,
  });

const glowAt = (
  at: BurstAt,
  color: string,
  size: number,
  strength = 1,
  peak = 0.06
): Prim =>
  prim("glow", "billboard", {
    x: at.x,
    y: at.y,
    z: at.z + 0.25,
    w: size * at.scale * lerp(0.7, 1.1, outCubic(at.age * 2)),
    h: size * at.scale * lerp(0.7, 1.1, outCubic(at.age * 2)),
    color,
    intensity: flash(at.age, peak) * strength,
    age: at.age,
    seed: at.seed,
  });

const starAt = (at: BurstAt, color: string, size: number, strength = 1): Prim =>
  prim("star", "billboard", {
    x: at.x,
    y: at.y,
    z: at.z + 0.3,
    w: size * at.scale * lerp(0.6, 1.2, outQuart(at.age * 3)),
    h: size * at.scale * 0.55 * lerp(1, 0.4, at.age),
    rot: (hash(at.seed, 3, 1) - 0.5) * 0.5,
    color,
    intensity: flash(at.age, 0.04) * strength * 1.2,
    age: at.age,
    seed: at.seed,
  });

const flameAt = (
  at: BurstAt,
  size: number,
  strength = 1,
  rise = 0.4,
  offset: {
    readonly dx?: number;
    readonly tilt?: number;
    readonly seed?: number;
  } = {}
): Prim => {
  const h = size * at.scale * lerp(0.6, 1.2, outQuart(at.age * 2.5));
  return prim("flame", "upright", {
    x: at.x + (offset.dx ?? 0) * at.scale,
    // The foot of the flame stays at the feet of the figure, and lifts at the end.
    y: GROUND + h * 0.42 + outCubic(at.age) * rise,
    z: at.z + 0.25 + Math.abs(offset.dx ?? 0) * 0.2,
    w: size * 1.05 * at.scale * lerp(0.55, 1.1, outQuart(at.age * 3)),
    h,
    rot: offset.tilt ?? 0,
    color: LIGHT.fire,
    color2: DEEP.fire,
    intensity: flash(at.age, 0.1) * strength,
    age: at.age,
    seed: at.seed + (offset.seed ?? 0),
    extra: 0.6,
  });
};

/** A fire with body: a tall middle flame and two lower ones that lean out. */
const fireAt = (
  at: BurstAt,
  size: number,
  strength: number,
  rise: number
): Prim[] => [
  flameAt(at, size * 0.75, strength * 0.8, rise, {
    dx: -0.28,
    tilt: 0.28,
    seed: 3,
  }),
  flameAt(at, size * 0.7, strength * 0.8, rise, {
    dx: 0.3,
    tilt: -0.3,
    seed: 7,
  }),
  flameAt(at, size, strength, rise),
];

/** A fast, uneven flicker round 1, as a fire breathes: never a clean sine. */
const fireFlicker = (time: number, seed: number): number =>
  0.82 +
  0.1 * Math.sin(time * 11.3 + seed) +
  0.06 * Math.sin(time * 17.9 + seed * 2.3) +
  0.05 * Math.sin(time * 5.1 + seed * 0.7);

/** A sheet of fire that stands on the ground at `x`, `z`: its foot stays at `foot`. */
const blazeAt = (input: {
  readonly x: number;
  readonly foot: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly reach: number;
  readonly intensity: number;
  readonly seed: number;
  readonly rot?: number;
  readonly age?: number;
}): Prim =>
  prim("blaze", "upright", {
    x: input.x,
    y: input.foot + input.h / 2,
    z: input.z,
    w: input.w,
    h: input.h,
    rot: input.rot ?? 0,
    color: LIGHT.fire,
    color2: DEEP.fire,
    intensity: input.intensity,
    age: input.age ?? 0,
    seed: input.seed,
    extra: input.reach,
  });

/** Burning ground round the feet: soot, molten veins and licks on the rim. */
const pyreAt = (
  x: number,
  z: number,
  size: number,
  spread: number,
  intensity: number,
  seed: number
): Prim =>
  prim("pyre", "ground", {
    x,
    y: GROUND,
    z,
    w: size,
    h: size,
    color: LIGHT.fire,
    color2: DEEP.fire,
    intensity,
    seed,
    extra: spread,
  });

/**
 * A figure on fire, with its feet at `x`, `y`, `z`. The body hides the middle
 * of the tall back sheet, so its flames frame the outline of the figure; two
 * side tongues lick up its flanks, and a low sheet in front burns at its legs.
 */
const engulfAt = (
  x: number,
  y: number,
  z: number,
  options: {
    readonly scale: number;
    readonly time: number;
    readonly seed: number;
    readonly strength: number;
    readonly reach: number;
    /** How tall the fire stands, as a part of its full height. */
    readonly height?: number;
  }
): Prim[] => {
  const { scale, time, seed, strength, reach } = options;
  const tall = scale * (options.height ?? 1);
  const f = (offset: number) => fireFlicker(time, seed + offset);
  return [
    blazeAt({
      x,
      foot: y,
      z: z - 0.14 * scale,
      w: 1.5 * scale,
      h: 2.3 * tall,
      reach: reach * (0.9 + 0.1 * f(1)),
      intensity: 1.05 * strength * f(2),
      seed,
    }),
    ...([-1, 1] as const).map((side, index) =>
      blazeAt({
        x: x + side * 0.3 * scale,
        foot: y,
        z: z + 0.12 * scale,
        w: 0.62 * scale,
        h: 1.35 * tall,
        rot: -side * 0.1,
        reach: reach * (0.6 + 0.3 * f(5 + index * 3)),
        intensity: 0.85 * strength * f(7 + index * 3),
        seed: seed + 11 + index * 7,
      })
    ),
    blazeAt({
      x,
      foot: y,
      z: z + 0.42 * scale,
      w: 1.05 * scale,
      h: 0.95 * tall,
      reach: reach * (0.55 + 0.2 * f(13)),
      intensity: 0.7 * strength * f(17),
      seed: seed + 29,
    }),
  ];
};

const pillarAt = (
  at: BurstAt,
  color: string,
  height: number,
  width: number,
  strength = 1
): Prim =>
  prim("pillar", "upright", {
    x: at.x,
    y: GROUND + height / 2,
    z: at.z + 0.1,
    w: width * at.scale * lerp(1.4, 0.7, outCubic(at.age * 2)),
    h: height,
    color,
    intensity: flash(at.age, 0.12) * strength,
    age: at.age,
    seed: at.seed,
  });

const boltAt = (
  at: BurstAt,
  color: string,
  height: number,
  strength = 1
): Prim =>
  prim("bolt", "upright", {
    x: at.x + (hash(at.seed, 5, 2) - 0.5) * 0.3,
    y: at.y + height / 2 - 0.15,
    z: at.z + 0.2,
    w: 0.9 * at.scale,
    h: height,
    color,
    intensity: strength * (1 - at.age) ** 1.5,
    age: at.age,
    seed: at.seed,
    extra: outQuart(at.age * 8),
  });

/** A dome of light on a Unit. `ripple` > 0 shows a hit ring that runs across it. */
const domeAt = (
  at: BurstAt,
  color: string,
  intensity: number,
  grow: number,
  ripple = 0
): Prim =>
  prim("dome", "billboard", {
    x: at.x,
    y: at.y,
    z: at.z + 0.1,
    w: 1.35 * at.scale * grow,
    h: 1.55 * at.scale * grow,
    color,
    intensity,
    age: at.age,
    seed: at.seed,
    extra: ripple,
  });

const sigilAt = (
  at: BurstAt,
  color: string,
  size: number,
  reveal: number,
  intensity: number,
  spin = 0
): Prim =>
  prim("sigil", "ground", {
    x: at.x,
    y: GROUND + 0.01,
    z: at.z,
    w: size * at.scale,
    h: size * at.scale,
    rot: spin,
    color,
    intensity,
    age: at.age,
    seed: at.seed,
    extra: reveal,
  });

/** The figure of a burst grows in fast and fades at the end. */
/** The cursed chains that bind a Hobbled Unit. `x`, `y` and `z` are its feet. */
interface Shackles {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly seed: number;
  /** 1 is tight on the figure; more is loose. */
  readonly slack: number;
  /** 0 to 1: how far each tether has dropped to its stake, and how much shadow is on the ground. */
  readonly reveal: number;
  readonly intensity: number;
  /** A twist of the chains, in radians: a rattle, or the spin as they close. */
  readonly twist: number;
  /** The strength of the cold light on the links. */
  readonly glow: number;
  /** The turn of the ground shadow, in radians. */
  readonly spin: number;
}

/** The two chains round the figure: across the chest and across the legs. */
const WRAPS = [
  { height: 0.68, size: 0.74, tilt: 0.24 },
  { height: 0.3, size: 0.7, tilt: -0.2 },
] as const;

/**
 * An upright quad this far in front of the feet is lifted by the same
 * amount, so it lines up on the screen with a quad through the feet (the
 * camera looks down at 45°).
 */
const FRONT = 0.3;
const BACK = -0.02;

/**
 * The Hobbled look: two chains wrap the figure (the figure hides the back
 * half of each), two tethers pull it down to iron stakes in a dark shadow,
 * and a cold light glints along the links.
 */
const shacklePrims = (s: Shackles): Prim[] => {
  const iron = VFX_COLORS.chainIron;
  const spirit = VFX_COLORS.chainSpirit;
  const wrap = (front: boolean) =>
    WRAPS.map((each, index) => {
      const dz = front ? FRONT : BACK;
      const size = each.size * s.slack;
      return prim("chain", "upright", {
        x: s.x,
        y: s.y + each.height + dz,
        z: s.z + dz,
        w: size,
        h: size,
        rot: each.tilt + s.twist * (index === 0 ? 1 : -1),
        color: spirit,
        color2: iron,
        intensity: s.intensity * s.glow,
        seed: s.seed + index * 7,
        extra: front ? 1 : 0,
      });
    });
  const tethers = [-1, 1].map((side) =>
    prim("tether", "upright", {
      x: s.x + side * 0.3 * s.slack,
      y: s.y + GROUND + 0.31,
      z: s.z + FRONT,
      w: side * 0.62,
      h: 0.62,
      rot: s.twist * 0.25 * side,
      color: spirit,
      color2: iron,
      intensity: s.intensity * s.glow,
      seed: s.seed + side * 3,
      extra: s.reveal,
    })
  );
  return [
    // A dark, smoky shadow on the ground under the chains.
    prim("smoke", "ground", {
      x: s.x,
      y: GROUND + 0.01,
      z: s.z + 0.08,
      w: 1.25 * (0.6 + 0.4 * s.reveal),
      h: 1.25 * (0.6 + 0.4 * s.reveal),
      rot: s.spin,
      color: iron,
      color2: VFX_COLORS.black,
      intensity: 0.6 * s.intensity * s.reveal,
      seed: s.seed,
    }),
    // The back halves first, so the tethers and the front halves draw over them.
    ...wrap(false),
    ...tethers,
    ...wrap(true),
  ];
};

/** A pool of venom round the feet at `x`, `z`. */
const venomAt = (
  x: number,
  z: number,
  size: number,
  spread: number,
  intensity: number,
  seed: number
): Prim =>
  prim("venom", "ground", {
    x,
    y: GROUND,
    z,
    w: size,
    h: size,
    color: LIGHT.poison,
    color2: DEEP.poison,
    intensity,
    seed,
    extra: spread,
  });

/** A sheet of toxic fumes that stands on the ground: its foot stays at `foot`. */
const fumeAt = (input: {
  readonly x: number;
  readonly foot: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly reach: number;
  readonly intensity: number;
  readonly seed: number;
  readonly rot?: number;
}): Prim =>
  prim("fume", "upright", {
    x: input.x,
    y: input.foot + input.h / 2,
    z: input.z,
    w: input.w,
    h: input.h,
    rot: input.rot ?? 0,
    color: LIGHT.poison,
    color2: VFX_COLORS.poisonFume,
    intensity: input.intensity,
    seed: input.seed,
    extra: input.reach,
  });

/**
 * The fumes round a poisoned figure with its feet at `x`, `y`, `z`: a wide
 * sheet behind it (the figure hides its middle, so the fumes frame the
 * outline) and a low sheet in front of its legs.
 */
const fumesAt = (
  x: number,
  y: number,
  z: number,
  options: {
    readonly scale: number;
    readonly reach: number;
    readonly strength: number;
    readonly seed: number;
  }
): Prim[] => [
  fumeAt({
    x,
    foot: y,
    z: z - 0.16 * options.scale,
    w: 1.6 * options.scale,
    h: 2.1 * options.scale,
    reach: options.reach,
    intensity: options.strength,
    seed: options.seed,
  }),
  fumeAt({
    x: x + 0.05,
    foot: y,
    z: z + 0.4 * options.scale,
    w: 1.2 * options.scale,
    h: 1.05 * options.scale,
    reach: options.reach * 0.85,
    intensity: options.strength * 0.7,
    seed: options.seed + 17,
  }),
];

/** Veins of venom on a figure with its middle at `x`, `y`, `z`. */
const blightAt = (
  x: number,
  y: number,
  z: number,
  options: {
    readonly scale: number;
    readonly creep: number;
    readonly intensity: number;
    readonly seed: number;
  }
): Prim =>
  prim("blight", "billboard", {
    x,
    y,
    z: z + 0.32,
    w: 0.95 * options.scale,
    h: 1.5 * options.scale,
    color: LIGHT.poison,
    color2: VFX_COLORS.poisonMurk,
    intensity: options.intensity,
    seed: options.seed,
    extra: options.creep,
  });

/** A skull of toxic fumes over a figure. `presence` 1 is whole; less tears it apart. */
const skullAt = (
  at: BurstAt,
  options: {
    readonly size: number;
    readonly rise: number;
    readonly presence: number;
    readonly intensity: number;
  }
): Prim =>
  prim("skull", "billboard", {
    x: at.x,
    y: at.y + 1.2 + options.rise,
    z: at.z + 0.45,
    w: options.size * at.scale,
    h: options.size * at.scale,
    color: VFX_COLORS.poisonBile,
    color2: VFX_COLORS.poisonFume,
    intensity: options.intensity,
    age: at.age,
    seed: at.seed,
    extra: options.presence,
  });

/** The two fangs of the bite, which strike down into the figure. */
const fangsAt = (at: BurstAt, strike: number, intensity: number): Prim =>
  prim("fang", "billboard", {
    x: at.x,
    y: at.y + 0.15,
    z: at.z + 0.5,
    w: 1.15 * at.scale,
    h: 1.25 * at.scale,
    color: VFX_COLORS.poisonBile,
    color2: VFX_COLORS.poisonFang,
    intensity,
    age: at.age,
    seed: at.seed,
    extra: strike,
  });

/** A slow, sick pulse round 1: a heartbeat, two thumps and a rest. */
const sickPulse = (time: number, seed: number): number => {
  const beat = (time * 0.85 + seed * 0.37) % 1;
  return (
    0.88 +
    0.14 * Math.exp(-(((beat - 0.08) / 0.05) ** 2)) +
    0.09 * Math.exp(-(((beat - 0.22) / 0.05) ** 2))
  );
};

const lifeFade = (age: number, from = 0.6): number =>
  Math.min(age * 8, 1) * (age < from ? 1 : 1 - (age - from) / (1 - from));

/** The time of one heartbeat of a Bleeding Unit, in seconds. */
export const HEARTBEAT = 1.5;

/** The time of the flight of a spurt (`blood-shader.ts`), in seconds. */
const SPURT_FLIGHT = 0.8;

/**
 * The heartbeat of a Bleeding Unit at `time`: which beat it is, the seconds
 * into it, and the pulse, 0 to 1. Each beat is a "lub" and a softer "dub".
 */
export const heartbeat = (time: number, seed: number) => {
  const beats = time / HEARTBEAT + seed * 0.37;
  const index = Math.floor(beats);
  const seconds = (beats - index) * HEARTBEAT;
  const lub = Math.exp(-seconds * 9);
  const dub = seconds > 0.28 ? 0.65 * Math.exp(-(seconds - 0.28) * 9) : 0;
  return { index, seconds, pulse: Math.min(lub + dub, 1) };
};

/**
 * A spurt of blood from a wound at the middle of a figure on `x`, `z`, to
 * +x (`side` 1) or to -x (`side` -1). The quad stands on the ground, in
 * front of the figure.
 */
const spurtAt = (
  x: number,
  z: number,
  s: {
    readonly scale: number;
    readonly side: number;
    readonly age: number;
    readonly power: number;
    readonly intensity: number;
    readonly seed: number;
  }
): Prim =>
  prim("spurt", "upright", {
    x,
    y: GROUND + 0.8 * s.scale,
    z: z + 0.24,
    w: 2.8 * s.scale * s.side,
    h: 1.6 * s.scale,
    color: LIGHT.blood,
    color2: DEEP.blood,
    intensity: s.intensity,
    age: s.age,
    seed: s.seed,
    extra: s.power,
  });

/**
 * The steady look of a Bleeding Unit: a wet gash that throbs and runs, a
 * pool round the feet that swells with each heartbeat, and on most beats a
 * spurt of blood to one side. With `still`, there is no spurt.
 */
const bleedLoop = (
  unit: LoopUnit,
  time: number,
  seed: number,
  still: boolean
): Prim[] => {
  const { x, y, z } = unit;
  const beat = heartbeat(time, seed);
  const flight = beat.seconds / SPURT_FLIGHT;
  const spurts = !still && flight < 1 && hash(seed, beat.index, 9) > 0.3;
  return [
    prim("pool", "ground", {
      x,
      y: GROUND,
      z: z + 0.12,
      w: 1.3,
      h: 1.3,
      color: LIGHT.blood,
      color2: DEEP.blood,
      intensity: 1,
      age: beat.pulse,
      seed,
      extra: 1,
    }),
    // Higher than the middle and only a little in front: a billboard nearer
    // to the camera shows lower on the screen.
    prim("wound", "billboard", {
      x,
      y: y + 0.85,
      z: z + 0.22,
      w: 0.9,
      h: 1.1,
      color: LIGHT.blood,
      color2: DEEP.blood,
      intensity: 1,
      age: beat.pulse,
      seed,
      extra: 1,
    }),
    ...(spurts
      ? [
          spurtAt(x, z, {
            scale: 1,
            side: hash(seed, beat.index, 5) > 0.5 ? 1 : -1,
            age: flight,
            power: 0.35 + 0.3 * hash(seed, beat.index, 7),
            intensity: 1 - clamp01((flight - 0.85) / 0.15),
            seed: seed + beat.index * 3,
          }),
        ]
      : []),
  ];
};

/**
 * The primitives of each burst over its life. They carry the shape and the
 * light of the burst; the particle simulation (`quarks-recipes.ts`) adds the
 * embers, the sparks, the smoke and the shards.
 */
const BURST_PRIMS: Readonly<Record<BurstName, (at: BurstAt) => Prim[]>> = {
  burn: (at) => {
    // Ignition: the ground catches, a column of fire roars up over the
    // figure and falls back to a steady burn.
    const surge = flash(at.age, 0.14);
    const time = at.age * 1.6;
    return [
      pyreAt(
        at.x,
        at.z,
        1.5 * at.scale,
        outCubic(at.age * 3.5),
        lifeFade(at.age, 0.55),
        at.seed
      ),
      groundRing(at, LIGHT.fire, 1.8, { width: 0.08, speed: 1.6 }),
      blazeAt({
        x: at.x,
        foot: GROUND,
        z: at.z - 0.12,
        w: 1.3 * at.scale * lerp(0.6, 1, outQuart(at.age * 4)),
        h: 1.9 * at.scale,
        reach: lerp(0.2, 1, outQuart(at.age * 5)) * lerp(1, 0.55, at.age),
        intensity: 0.9 * surge,
        seed: at.seed,
        age: at.age,
      }),
      ...engulfAt(at.x, GROUND, at.z, {
        time,
        seed: at.seed + 3,
        scale: at.scale * 0.9,
        height: 0.6,
        strength: 0.9 * lifeFade(at.age, 0.5),
        reach: outCubic(at.age * 4),
      }),
      glowAt(at, LIGHT.fire, 1.7, 0.28, 0.1),
    ];
  },
  "burn-tick": (at) => {
    // A flare: the fire breathes in, flares up high, and settles.
    const surge = flash(at.age, 0.18);
    return [
      pyreAt(
        at.x,
        at.z,
        1.4 * at.scale,
        0.9,
        0.7 * lifeFade(at.age, 0.4),
        at.seed
      ),
      blazeAt({
        x: at.x,
        foot: GROUND,
        z: at.z - 0.1,
        w: 1.1 * at.scale,
        h: 1.5 * at.scale,
        reach: lerp(0.45, 1, outQuart(at.age * 5)) * lerp(1, 0.6, at.age),
        intensity: 0.8 * surge,
        seed: at.seed,
        age: at.age,
      }),
      glowAt(at, LIGHT.fire, 1.3, 0.22, 0.12),
      groundRing(at, LIGHT.fire, 1.3, { width: 0.05, speed: 2 }),
    ];
  },
  freeze: (at) => [
    glowAt(at, LIGHT.frost, 1.6, 0.6),
    starAt(at, LIGHT.frost, 2, 0.5),
    groundRing(at, LIGHT.frost, 2.2, { width: 0.08 }),
    prim("frost", "ground", {
      x: at.x,
      y: GROUND,
      z: at.z,
      w: 1.9 * at.scale * outCubic(at.age * 2.5),
      h: 1.9 * at.scale * outCubic(at.age * 2.5),
      color: VFX_COLORS.frostCover,
      color2: LIGHT.frost,
      intensity: 1,
      age: at.age,
      seed: at.seed,
      extra: lifeFade(at.age, 0.5),
    }),
  ],
  paralyze: (at) => [
    boltAt(at, LIGHT.lightning, 4.5, 2.2),
    starAt(at, LIGHT.lightning, 1.9, 0.7),
    glowAt(at, LIGHT.lightning, 1.5, 0.6),
    groundRing(at, LIGHT.lightning, 2),
  ],
  poison: (at) => {
    // The bite: two venom fangs strike down into the figure. The venom
    // floods out of the wound: a pool spreads round the feet, veins crawl up
    // the body, the fumes boil up, and a skull of fumes forms over the head,
    // glares, and tears apart.
    const strike = outQuart(at.age * 5.5);
    const bitten = clamp01((at.age - 0.16) / 0.84);
    const skull = clamp01((at.age - 0.2) / 0.8);
    return [
      venomAt(
        at.x,
        at.z + 0.06,
        1.7 * at.scale,
        outCubic(bitten * 2.6),
        lifeFade(at.age, 0.6),
        at.seed
      ),
      ...fumesAt(at.x, GROUND, at.z, {
        scale: at.scale,
        reach: lerp(0.15, 1, outQuart(bitten * 2.2)) * lerp(1, 0.75, at.age),
        strength: 1.2 * lifeFade(at.age, 0.5),
        seed: at.seed + 5,
      }),
      blightAt(at.x, at.y, at.z, {
        scale: at.scale,
        creep: outCubic(bitten * 1.9),
        intensity: 1.15 * lifeFade(at.age, 0.65),
        seed: at.seed + 9,
      }),
      fangsAt(
        at,
        strike,
        at.age < 0.3 ? 1.2 * (1 - clamp01((at.age - 0.18) / 0.12)) : 0
      ),
      skullAt(at, {
        size: lerp(0.75, 1.05, outCubic(skull * 2)),
        rise: outCubic(skull) * 0.3,
        presence:
          skull < 0.3
            ? outCubic(skull / 0.3)
            : 1 - ((skull - 0.3) / 0.7) ** 1.6,
        intensity: skull > 0 ? 1 : 0,
      }),
      glowAt(at, LIGHT.poison, 1.5, 0.3, 0.2),
    ];
  },
  "poison-tick": (at) => {
    // The venom convulses: the veins flare on a heartbeat, the pool boils,
    // the fumes gush up, and the skull glares for an instant.
    const surge = flash(at.age, 0.14);
    return [
      venomAt(
        at.x,
        at.z + 0.06,
        1.6 * at.scale,
        lerp(0.75, 1, outQuart(at.age * 4)),
        0.95 * lifeFade(at.age, 0.45),
        at.seed
      ),
      ...fumesAt(at.x, GROUND, at.z, {
        scale: at.scale,
        reach: lerp(0.45, 1, outQuart(at.age * 3.5)) * lerp(1, 0.7, at.age),
        strength: 1.1 * lifeFade(at.age, 0.4),
        seed: at.seed + 5,
      }),
      blightAt(at.x, at.y, at.z, {
        scale: at.scale,
        creep: lerp(0.5, 1, outQuart(at.age * 5)),
        intensity: 0.5 * lifeFade(at.age, 0.5) + 1.3 * surge,
        seed: at.seed + 9,
      }),
      skullAt(at, {
        size: 0.8 * lerp(0.85, 1.05, outCubic(at.age * 3)),
        rise: outCubic(at.age) * 0.25,
        presence:
          at.age < 0.18
            ? outCubic(at.age / 0.18)
            : 1 - ((at.age - 0.18) / 0.82) ** 1.3,
        intensity: 0.85,
      }),
      glowAt(at, LIGHT.poison, 1.2, 0.28, 0.12),
    ];
  },
  entangle: (at) => [
    ...brambleAt(at.x, GROUND, at.z, {
      scale: at.scale,
      grow: outCubic(at.age * 2.2),
      intensity: lifeFade(at.age, 0.8),
      seed: at.seed,
    }),
    groundRing(at, VFX_COLORS.brambleSplinter, 1.6),
  ],
  // The cut: a crimson slash rips across the figure, blood gushes out of
  // both sides in arcs that splat round the feet, and the pool spreads with
  // spikes of splatter. The steady wound and heartbeat take over after.
  bleed: (at) => {
    const tail = 1 - clamp01((at.age - 0.85) / 0.15);
    return [
      prim("pool", "ground", {
        x: at.x,
        y: GROUND,
        z: at.z + 0.12,
        w: 1.5 * at.scale,
        h: 1.5 * at.scale,
        color: LIGHT.blood,
        color2: DEEP.blood,
        intensity: lifeFade(at.age, 0.55),
        age: flash(at.age, 0.12),
        seed: at.seed,
        extra: outCubic(clamp01((at.age - 0.1) * 2.2)),
      }),
      ...[1, -1].map((side) =>
        spurtAt(at.x, at.z, {
          scale: at.scale,
          side,
          age: clamp01(at.age * 1.1),
          power: 1,
          intensity: tail,
          seed: at.seed + (side > 0 ? 0 : 7),
        })
      ),
      prim("slash", "billboard", {
        x: at.x,
        y: at.y,
        z: at.z + 0.4,
        w: 1.15 * at.scale,
        h: 1.15 * at.scale,
        rot: (at.mirror ? Math.PI : 0) + (hash(at.seed, 5, 1) - 0.5) * 0.6,
        color: VFX_COLORS.bloodSlash,
        intensity: 0.9,
        age: clamp01(at.age * 2.4),
        seed: at.seed,
      }),
    ];
  },
  ward: (at) => [
    domeAt(
      at,
      LIGHT.holy,
      0.9 * flash(at.age, 0.15) + 0.4 * lifeFade(at.age),
      lerp(0.55, 1, outQuart(at.age * 2.5)),
      1
    ),
    pillarAt(at, LIGHT.holy, 3.5, 0.7, 0.6),
    groundRing(at, LIGHT.holy, 2.2),
  ],
  "ward-hit": (at) => [
    domeAt(at, LIGHT.holy, 0.9 * flash(at.age, 0.05) + 0.2, 1.05, 1.4),
    starAt(at, LIGHT.holy, 1.8, 0.8),
  ],
  steadfast: (at) => [
    sigilAt(
      at,
      LIGHT.steadfast,
      2,
      outCubic(at.age * 2),
      lifeFade(at.age, 0.7) * 1.4,
      at.age * 0.8
    ),
    pillarAt(at, LIGHT.steadfast, 3, 0.8, 0.7),
    groundRing(at, LIGHT.steadfast, 2.2),
  ],
  exposed: (at) => [
    prim("crack", "billboard", {
      x: at.x,
      y: at.y,
      z: at.z + 0.3,
      w: 1.1 * at.scale,
      h: 1.3 * at.scale,
      color: LIGHT.exposed,
      intensity: flash(at.age, 0.1) * 1.8 + 0.2 * lifeFade(at.age),
      age: at.age,
      seed: at.seed,
    }),
    starAt(at, LIGHT.exposed, 2, 1),
  ],
  grounded: (at) => [
    groundRing(at, FX_ANCHORS.iconGrounded, 2.6, { width: 0.16, speed: 2 }),
    prim("smoke", "billboard", {
      x: at.x,
      y: 0.3,
      z: at.z + 0.2,
      w: 1.8 * at.scale * lerp(0.5, 1.2, outCubic(at.age * 2)),
      h: 0.8 * at.scale * lerp(0.5, 1.2, outCubic(at.age * 2)),
      color: VFX_COLORS.groundedDust,
      color2: DEEP.dust,
      intensity: lifeFade(at.age, 0.3) * 0.8,
      age: at.age,
      seed: at.seed,
    }),
  ],
  // Loose chains whip in and lock tight with a flash; the steady loop takes over.
  hobble: (at) => [
    ...shacklePrims({
      x: at.x,
      y: 0,
      z: at.z,
      seed: at.seed,
      slack: lerp(2, 1, outQuart(at.age * 3.2)),
      reveal: outCubic(at.age * 3.5),
      intensity: lifeFade(at.age, 0.4),
      twist: (1 - outCubic(at.age * 3.2)) * 1.4,
      glow: 1 + 1.5 * flash(clamp01(at.age - 0.22) / 0.78, 0.05),
      spin: at.age * 2,
    }),
    starAt(
      { ...at, age: clamp01((at.age - 0.22) / 0.78) },
      VFX_COLORS.chainSpirit,
      2,
      at.age > 0.22 ? 1.1 : 0
    ),
    glowAt(at, VFX_COLORS.chainSpirit, 1.3, 0.4, 0.3),
  ],
  "hit:physical": (at) => [
    starAt(at, VFX_COLORS.physicalStar, 2.1, 1.1),
    glowAt(at, VFX_COLORS.physicalGlow, 1, 0.45, 0.04),
    groundRing(at, VFX_COLORS.physicalRing, 1.3, { width: 0.06, speed: 2.2 }),
  ],
  "hit:fire": (at) => [
    ...fireAt(at, 1.5, 1.4, 0.25),
    glowAt(at, LIGHT.fire, 1.7, 0.55, 0.05),
    starAt(at, LIGHT.ember, 1.4, 0.5),
    groundRing(at, LIGHT.fire, 1.6, { speed: 2 }),
  ],
  "hit:frost": (at) => [
    glowAt(at, LIGHT.frost, 1.4, 0.55, 0.05),
    starAt(at, VFX_COLORS.frostStar, 1.7, 0.6),
    groundRing(at, LIGHT.frost, 1.7, { width: 0.1, speed: 2 }),
  ],
  "hit:holy": (at) => [
    pillarAt(at, LIGHT.holy, 4.5, 0.8, 1.1),
    starAt(at, LIGHT.holy, 1.9, 0.7),
    glowAt(at, LIGHT.holy, 1.4, 0.6),
    groundRing(at, LIGHT.holy, 1.9, { speed: 2 }),
  ],
  "hit:lightning": (at) => [
    boltAt(at, LIGHT.lightning, 5, 2.6),
    starAt(at, LIGHT.lightning, 1.9, 0.7),
    glowAt(at, LIGHT.lightning, 1.5, 0.6, 0.03),
    groundRing(at, LIGHT.lightning, 1.8, { speed: 2.2 }),
  ],
  "hit:blocked": (at) => [
    starAt(at, BLOCKED_HIT, 1.1, 0.8),
    glowAt(at, VFX_COLORS.blockedGlow, 0.9, 0.5, 0.04),
  ],
  move: () => [],
  push: (at) => [
    prim("smoke", "billboard", {
      x: at.x - (at.mirror ? -0.35 : 0.35),
      y: 0.22,
      z: at.z + 0.2,
      w: 1.2 * lerp(0.5, 1.3, outCubic(at.age * 2)),
      h: 0.55 * lerp(0.5, 1.3, outCubic(at.age * 2)),
      color: VFX_COLORS.pushDust,
      color2: DEEP.dust,
      intensity: lifeFade(at.age, 0.25) * 0.75,
      age: at.age,
      seed: at.seed,
    }),
  ],
  heal: (at) => [
    pillarAt(at, HEAL_COLOR, 3.2, 0.75, 0.9),
    glowAt(at, HEAL_COLOR, 1.4, 0.5, 0.15),
    groundRing(at, HEAL_COLOR, 1.9, { speed: 1.2 }),
    sigilAt(
      at,
      HEAL_COLOR,
      1.4,
      outCubic(at.age * 2.5),
      lifeFade(at.age, 0.6) * 0.9,
      at.age
    ),
  ],
  bulwark: (at) => [
    domeAt(
      at,
      LIGHT.shield,
      1 * flash(at.age, 0.12) + 0.3 * lifeFade(at.age),
      lerp(0.7, 1.05, outQuart(at.age * 3)),
      1.2
    ),
    starAt(at, LIGHT.shield, 1.6, 0.8),
    groundRing(at, LIGHT.shield, 1.9),
  ],
};

/** The primitives of a burst at `age`. */
export const burstPrims = (burst: BurstName, at: BurstAt): Prim[] =>
  BURST_PRIMS[burst](at);

/** A Unit on the Board with its Status loops: `x`, `y` and `z` are its feet. */
export interface LoopUnit {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly statuses: readonly Status[];
  /** The scene seconds since the Unit became Frozen, while it is Frozen. */
  readonly frozenFor?: number;
}

/** The height of the middle of a Unit figure over its feet. */
const MID = 0.7;

const loopPrimsOf = (
  status: Status,
  unit: LoopUnit,
  time: number,
  still: boolean
): Prim[] => {
  const seed = unit.id * 13 + 1;
  const { x, y, z } = unit;
  const pulse = 0.85 + 0.15 * Math.sin(time * 3 + seed);
  switch (status) {
    case "burn": {
      const glow = fireFlicker(time, seed + 41);
      return [
        // A steady, low fire that licks round the legs: a Status that
        // hurts a little each Turn, not a blaze that ends the Unit.
        pyreAt(x, z + 0.08, 1.5, 0.9, 0.75, seed),
        ...engulfAt(x, y, z, {
          scale: 0.9,
          height: 0.68,
          time,
          seed,
          strength: 0.88,
          reach: 0.88,
        }),
        prim("glow", "billboard", {
          x,
          y: y + 0.35,
          z: z + 0.35,
          w: 1.3,
          h: 1.3,
          color: LIGHT.fire,
          intensity: 0.16 * glow,
          seed,
        }),
        prim("glow", "billboard", {
          x,
          y: y + 0.12,
          z: z + 0.45,
          w: 0.9,
          h: 0.55,
          color: LIGHT.ember,
          intensity: 0.22 * glow,
          seed: seed + 3,
        }),
      ];
    }
    case "freeze": {
      // The ice spreads out as the crystals erupt (`crystals.ts`).
      const grow = outCubic((unit.frozenFor ?? Number.POSITIVE_INFINITY) / 0.6);
      return [
        prim("icefloor", "ground", {
          x,
          y: GROUND,
          z,
          w: 2.7,
          h: 2.7,
          color: LIGHT.frost,
          color2: DEEP.frost,
          intensity: 1,
          seed,
          extra: grow,
        }),
        prim("chill", "billboard", {
          x,
          y: y + 0.42,
          z: z + 0.4,
          w: 1.9,
          h: 0.95,
          color: LIGHT.frost,
          intensity: 1,
          seed,
          extra: grow,
        }),
        prim("glow", "billboard", {
          x,
          y: y + MID,
          z: z + 0.3,
          w: 1.8,
          h: 2,
          color: LIGHT.frost,
          intensity: 0.16 * pulse * grow,
          seed,
        }),
        // The flash of the ice as it erupts.
        prim("glow", "billboard", {
          x,
          y: y + 0.3,
          z: z + 0.35,
          w: 2.4,
          h: 1.4,
          color: VFX_COLORS.frostStar,
          intensity: 0.9 * (1 - grow),
          seed: seed + 1,
        }),
      ];
    }
    case "paralyze": {
      // Short arcs jump over the figure, a new place a few times a second.
      const beat = Math.floor(time * 7 + seed);
      return [0, 1].flatMap((index) => {
        const on = hash(seed, beat, index) > 0.35;
        return on
          ? [
              prim("bolt", "billboard", {
                x: x + (hash(seed, beat, index + 4) - 0.5) * 0.5,
                y: y + 0.35 + hash(seed, beat, index + 8) * 0.7,
                z: z + 0.3,
                w: 0.32,
                h: 0.6,
                rot: (hash(seed, beat, index + 12) - 0.5) * 3,
                color: LIGHT.lightning,
                intensity: 1.6,
                seed: seed + beat + index,
                extra: 1,
              }),
            ]
          : [];
      });
    }
    case "poison": {
      // A steady sickness: the pool bubbles at the feet, thin fumes curl up
      // round the figure, and the veins pulse on a slow heartbeat.
      const sick = sickPulse(time, seed);
      return [
        venomAt(x, z + 0.08, 1.95, 0.85, 0.95, seed),
        ...fumesAt(x, y, z, {
          scale: 0.92,
          reach: 0.8,
          strength: 0.75 * sick,
          seed,
        }),
        blightAt(x, y + MID, z, {
          scale: 1,
          creep: 0.66,
          intensity: 0.7 * sick,
          seed: seed + 9,
        }),
      ];
    }
    case "entangle": {
      return brambleAt(x, y, z, { scale: 1, grow: 1, intensity: 1, seed });
    }
    case "bleed": {
      return bleedLoop(unit, time, seed, still);
    }
    case "ward": {
      return [
        prim("dome", "billboard", {
          x,
          y: y + MID,
          z: z + 0.1,
          w: 1.35,
          h: 1.55,
          color: LIGHT.holy,
          intensity: 0.5 * pulse,
          seed,
        }),
      ];
    }
    case "steadfast": {
      return [
        prim("sigil", "ground", {
          x,
          y: GROUND + 0.01,
          z,
          w: 1.4,
          h: 1.4,
          rot: time * 0.4,
          color: LIGHT.steadfast,
          intensity: 0.7 * pulse,
          seed,
          extra: 1,
        }),
      ];
    }
    case "exposed": {
      return [
        prim("crack", "billboard", {
          x,
          y: y + MID,
          z: z + 0.3,
          w: 0.9,
          h: 1.1,
          color: LIGHT.exposed,
          intensity: 0.55 + 0.35 * Math.max(0, Math.sin(time * 4 + seed)),
          seed,
        }),
      ];
    }
    case "grounded": {
      return [
        prim("ring", "ground", {
          x,
          y: GROUND,
          z,
          w: 1.3,
          h: 1.3,
          color: FX_ANCHORS.iconGrounded,
          color2: DEEP.dust,
          intensity: 0.45 * pulse,
          age: 0.25,
          seed,
          extra: 0.12,
        }),
      ];
    }
    case "hobble": {
      // Every few seconds the Unit strains: the chains pull tight, rattle
      // and flare, then settle.
      const phase = (time / 3.2 + seed * 0.13) % 1;
      const strain = phase < 0.2 ? Math.sin((phase / 0.2) * Math.PI) : 0;
      return shacklePrims({
        x,
        y,
        z,
        seed,
        slack: 1 - 0.04 * strain,
        reveal: 1,
        intensity: 1,
        twist: strain * 0.07 * Math.sin(time * 42),
        glow: 0.8 + 0.6 * strain,
        spin: time * 0.25,
      });
    }
    default: {
      return [];
    }
  }
};

/**
 * The steady look of each Status on each Unit. With reduced motion, the
 * motion stops (the time is fixed), and the look stays as a still tint.
 */
export const loopPrims = (
  units: readonly LoopUnit[],
  time: number,
  reducedMotion = false
): Prim[] =>
  units.flatMap((unit) =>
    unit.statuses.flatMap((status) =>
      loopPrimsOf(status, unit, reducedMotion ? 0 : time, reducedMotion)
    )
  );

/** A projectile now: a ranged attack or the spell bolt of a cast. */
export interface Flight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: string;
  readonly size: number;
}

/** The camera looks down at 45°, so a world height is shorter on the screen. */
const PITCH = Math.PI / 4;

/** The head of a projectile, and its trail back to `tail`. */
export const flightPrims = (head: Flight, tail: Flight | null): Prim[] => {
  const { size } = head;
  const orb = prim("orb", "billboard", {
    x: head.x,
    y: head.y,
    z: head.z,
    w: 0.55 * size,
    h: 0.55 * size,
    color: head.color,
    intensity: 1.4,
    seed: 7,
  });
  const glow = prim("glow", "billboard", {
    x: head.x,
    y: head.y,
    z: head.z,
    w: 1.1 * size,
    h: 1.1 * size,
    color: head.color,
    intensity: 0.6,
    seed: 3,
  });
  if (!tail) {
    return [glow, orb];
  }
  const across = head.x - tail.x;
  const up =
    (head.y - tail.y) * Math.cos(PITCH) - (head.z - tail.z) * Math.sin(PITCH);
  const length = Math.hypot(across, up) + 0.3 * size;
  return [
    prim("streak", "billboard", {
      x: (head.x + tail.x) / 2,
      y: (head.y + tail.y) / 2,
      z: (head.z + tail.z) / 2,
      w: length,
      h: 0.32 * size,
      rot: Math.atan2(up, across),
      color: head.color,
      intensity: 1.1,
      seed: 11,
    }),
    glow,
    orb,
  ];
};

const fieldLook = (
  damageType: DamageType,
  at: {
    readonly x: number;
    readonly z: number;
    readonly seed: number;
    readonly strength: number;
    readonly time: number;
    readonly reducedMotion: boolean;
  }
): Prim[] => {
  const { x, z, seed, strength } = at;
  if (damageType === "fire") {
    const flicker = at.reducedMotion
      ? 1
      : 0.85 + 0.15 * Math.sin(at.time * 6 + seed);
    return [
      prim("scorch", "ground", {
        x,
        y: 0.105,
        z,
        w: 0.98,
        h: 0.98,
        color: LIGHT.fire,
        color2: DEEP.fire,
        intensity: 1,
        seed,
        extra: strength * flicker,
      }),
      prim("flame", "upright", {
        x: x + (hash(seed, 1, 0) - 0.5) * 0.4,
        y: 0.32,
        z: z + (hash(seed, 2, 0) - 0.5) * 0.4,
        w: 0.42,
        h: 0.6,
        color: LIGHT.fire,
        color2: DEEP.fire,
        intensity: 0.7 * strength,
        seed,
        extra: 0.3,
      }),
    ];
  }
  if (damageType === "frost") {
    return [
      prim("frost", "ground", {
        x,
        y: 0.105,
        z,
        w: 1.1,
        h: 1.1,
        color: VFX_COLORS.frostField,
        color2: LIGHT.frost,
        intensity: 1,
        seed,
        extra: 0.85 * strength,
      }),
    ];
  }
  return [];
};

/** The burning or frozen ground of each Field Effect, over its tinted Square (ADR-0061). */
export const fieldPrims = (
  fields: readonly FieldEffectView[],
  lanes: number,
  time: number,
  reducedMotion = false
): Prim[] =>
  fields.flatMap((field) =>
    fieldOnBoard(field, lanes)
      ? fieldLook(field.damageType, {
          x: squareX(field.position),
          z: laneZ(field.lane, lanes),
          seed: field.id * 64,
          strength: Math.min(1, 0.75 + 0.12 * hitsLeft(field)),
          time,
          reducedMotion,
        })
      : []
  );

/** The rings (a summon, a Rally, a Cleanse, a Rebirth, a Field Effect): a ring, a quick sigil and light. */
const ringPrims = (
  fx: Extract<Fx, { readonly kind: "ring" }>,
  age: number
): Prim[] => {
  const at: BurstAt = {
    x: fx.x,
    y: 0.6,
    z: fx.z,
    age,
    scale: 1,
    seed: Math.round(fx.start * 97 + fx.x * 31 + fx.z * 7),
    mirror: false,
  };
  return [
    groundRing(at, fx.color, 1.9, { width: 0.1, speed: 1.6 }),
    sigilAt(
      at,
      fx.color,
      1.25,
      outCubic(age * 3),
      lifeFade(age, 0.55) * 0.9,
      age
    ),
    prim("pillar", "upright", {
      x: fx.x,
      y: GROUND + 1,
      z: fx.z + 0.05,
      w: 0.9,
      h: 2,
      color: fx.color,
      intensity: flash(age, 0.15) * 0.7,
      age,
      seed: at.seed,
    }),
  ];
};

/** A fixed seed for a burst, from its start and its place. */
export const burstSeed = (start: number, x: number, z: number): number =>
  Math.round(start * 997 + x * 31 + z * 17);

/**
 * The primitives of the effects list at `time`. With reduced motion, each
 * burst is still: its key look at the middle of its life, which fades.
 */
export const fxPrims = (
  fxs: readonly Fx[],
  time: number,
  reducedMotion = false
): Prim[] =>
  fxs.flatMap((fx): Prim[] => {
    // A Skill Card cast draws in its own module (`skill/prims.ts`).
    if (fx.kind === "number" || fx.kind === "plate" || fx.kind === "skill") {
      return [];
    }
    if (fx.kind === "attack") {
      return attackPrims(fx, time, reducedMotion);
    }
    const age = (time - fx.start) / fxLifetime(fx);
    if (age < 0 || age >= 1) {
      return [];
    }
    const shown = reducedMotion ? 0.35 : age;
    if (fx.kind === "ring") {
      return ringPrims(fx, shown);
    }
    if (reducedMotion && (fx.burst === "move" || fx.burst === "push")) {
      return [];
    }
    return burstPrims(fx.burst, {
      x: fx.x,
      y: fx.height,
      z: fx.z,
      age: shown,
      scale: fx.scale,
      seed: burstSeed(fx.start, fx.x, fx.z),
      mirror: fx.mirror ?? false,
    }).map((each) =>
      reducedMotion ? { ...each, intensity: each.intensity * (1 - age) } : each
    );
  });
