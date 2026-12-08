import type { DamageType } from "@workspace/rules";

import { DAMAGE_COLORS } from "@/core/components/game/tokens";
import type { AttackTier } from "@/features/battle/scene/attack-tiers";
import { ATTACK_TIMING } from "@/features/battle/scene/attack-tiers";
import type { AttackFx } from "@/features/battle/scene/fx";
import type { Prim } from "@/features/battle/scene/vfx/prim";
import {
  bell,
  clamp01,
  flash,
  GROUND,
  lerp,
  outCubic,
  outQuart,
  prim,
} from "@/features/battle/scene/vfx/prim";
import type { BurstRecipe } from "@/features/battle/scene/vfx/quarks-recipes";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

/**
 * The basic attacks of the Units (web ADR-0008): one look for each Range
 * tier (`attack-tiers.ts`), in the colors of the Damage Type of the
 * attacker. Each layer is a shader quad (`prim-shader.ts`); the particle
 * cues (`attackCues`) add the sparks, the motes and the debris, and the
 * flashes (`attackFlashes`) light the figures.
 *
 * All functions are pure: they give the look of the attack at a scene time,
 * so pause, speed and the Battle Log Play show the same frame.
 */

/** The colors of the Damage Type: the light, the dark end of its ramp, and its sparks. */
interface Look {
  readonly light: string;
  readonly deep: string;
  readonly spark: string;
}

const LOOK: Readonly<Record<DamageType, Look>> = {
  physical: {
    light: VFX_COLORS.steelLight,
    deep: VFX_COLORS.steelDeep,
    spark: VFX_COLORS.physicalSpark,
  },
  fire: {
    light: VFX_COLORS.fireLight,
    deep: VFX_COLORS.fireDeep,
    spark: VFX_COLORS.ember,
  },
  frost: {
    light: VFX_COLORS.frostLight,
    deep: VFX_COLORS.frostDeep,
    spark: VFX_COLORS.frostStar,
  },
  holy: {
    light: VFX_COLORS.holyLight,
    deep: VFX_COLORS.holyDeep,
    spark: VFX_COLORS.holySpark,
  },
  lightning: {
    light: DAMAGE_COLORS.lightning,
    deep: VFX_COLORS.lightningDeep,
    spark: VFX_COLORS.lightningSpark,
  },
};

/** The colors of the attack of a Damage Type. */
export const attackLook = (damageType: DamageType): Look => LOOK[damageType];

interface P3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The camera looks down at 45°, so a world height is shorter on the screen. */
const PITCH = Math.PI / 4;

/** The length and the turn on the screen of the line from `a` to `b`. */
const onScreen = (a: P3, b: P3) => {
  const across = b.x - a.x;
  const up = (b.y - a.y) * Math.cos(PITCH) - (b.z - a.z) * Math.sin(PITCH);
  return { length: Math.hypot(across, up), rot: Math.atan2(up, across) };
};

const mid = (a: P3, b: P3): P3 => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  z: (a.z + b.z) / 2,
});

const along = (a: P3, b: P3, f: number): P3 => ({
  x: lerp(a.x, b.x, f),
  y: lerp(a.y, b.y, f),
  z: lerp(a.z, b.z, f),
});

/** The weapon hand of the attacker: in front of its chest, to the target. */
const handOf = (fx: AttackFx): P3 => ({
  x: fx.from.x + fx.dir * 0.32,
  y: fx.from.height * 0.58,
  z: fx.from.z + 0.22,
});

/** The middle of the target figure, a little in front of it. */
const chestOf = (fx: AttackFx): P3 => ({
  x: fx.to.x,
  y: fx.to.height * 0.5,
  z: fx.to.z + 0.25,
});

/** Where the meteor starts: high over the target, back to the attacker. */
const skyOf = (fx: AttackFx): P3 => ({
  x: fx.to.x - fx.dir * 2.4,
  y: 7.5,
  z: fx.to.z - 0.8,
});

/** The progress of the attack event at `time`: above 1 while the impact stays. */
const progressAt = (fx: AttackFx, time: number): number =>
  (time - fx.start) / fx.event;

/**
 * The age (0 to 1) of a phase that starts at progress `from` and lasts
 * `span` of the attack event, or `null` outside it.
 */
const phase = (p: number, from: number, span: number): number | null => {
  const age = (p - from) / span;
  return age >= 0 && age < 1 ? age : null;
};

/** The span of the impact: to the end of the event and its linger. */
const impactSpan = (fx: AttackFx): number =>
  1 - ATTACK_TIMING[fx.tier].impact + fx.linger / fx.event;

/** The height of the arc of a projectile over a straight line. */
const ARC: Readonly<Partial<Record<AttackTier, number>>> = {
  thrown: 0.35,
  arrow: 1.05,
};

/** Where the projectile is at flight fraction `f` (0 to 1). */
const pathAt = (fx: AttackFx, f: number): P3 => {
  if (fx.tier === "meteor") {
    // It falls faster and faster.
    return along(skyOf(fx), chestOf(fx), f * f);
  }
  const a = handOf(fx);
  const b = chestOf(fx);
  const point = along(a, b, f);
  const distance = Math.abs(b.x - a.x) + Math.abs(b.z - a.z);
  const arc = (ARC[fx.tier] ?? 0) * Math.min(1.6, 0.6 + distance * 0.18);
  return { ...point, y: point.y + Math.sin(f * Math.PI) * arc };
};

/** The flight fraction at progress `p`, or `null` before and after the flight. */
const flightOf = (fx: AttackFx, p: number): number | null => {
  const { release, impact } = ATTACK_TIMING[fx.tier];
  const from = fx.tier === "meteor" ? 0.45 : release;
  const f = (p - from) / (impact - from);
  return f >= 0 && f <= 1 ? f : null;
};

/** The head of a projectile and the turn of its flight on the screen. */
const headAt = (fx: AttackFx, f: number) => {
  const head = pathAt(fx, f);
  const back = pathAt(fx, Math.max(f - 0.04, 0));
  const ahead = f < 0.04 ? pathAt(fx, 0.04) : head;
  return { head, rot: onScreen(f < 0.04 ? head : back, ahead).rot };
};

// The shared layers.

const glow = (at: P3, color: string, size: number, intensity: number): Prim =>
  prim("glow", "billboard", {
    ...at,
    w: size,
    h: size,
    color,
    intensity,
  });

const star = (
  at: P3,
  color: string,
  size: number,
  age: number,
  options: { readonly rot?: number; readonly strength?: number } = {}
): Prim =>
  prim("star", "billboard", {
    ...at,
    z: at.z + 0.05,
    w: size * lerp(0.6, 1.25, outQuart(age * 3)),
    h: size * 0.55 * lerp(1, 0.35, age),
    rot: options.rot ?? 0,
    color,
    intensity: flash(age, 0.04) * 1.3 * (options.strength ?? 1),
    age,
  });

const lines = (
  at: P3,
  color: string,
  size: number,
  age: number,
  seed: number,
  inward = false,
  strength = 1
): Prim =>
  prim("speedlines", "billboard", {
    ...at,
    z: at.z + 0.1,
    w: size,
    h: size,
    color,
    intensity: 1.2 * strength,
    age,
    seed,
    extra: inward ? -1 : 1,
  });

const shockwave = (
  x: number,
  z: number,
  color: string,
  size: number,
  age: number,
  seed: number,
  width = 0.08
): Prim =>
  prim("ring", "ground", {
    x,
    y: GROUND,
    z,
    w: size * lerp(0.2, 1, outQuart(age * 1.3) ** 0.6),
    h: size * lerp(0.2, 1, outQuart(age * 1.3) ** 0.6),
    color,
    color2: color,
    age,
    seed,
    extra: width,
  });

const reticle = (
  fx: AttackFx,
  look: Look,
  lock: number,
  intensity: number,
  size: number
): Prim =>
  prim("reticle", "ground", {
    x: fx.to.x,
    y: GROUND + 0.012,
    z: fx.to.z,
    w: size * lerp(1.35, 1, outCubic(lock)),
    h: size * lerp(1.35, 1, outCubic(lock)),
    rot: lock * 1.6,
    color: look.light,
    intensity,
    seed: fx.seed,
    extra: lock,
  });

const crater = (fx: AttackFx, look: Look, size: number, age: number): Prim =>
  prim("crater", "ground", {
    x: fx.to.x,
    y: GROUND + 0.006,
    z: fx.to.z + 0.05,
    w: size * lerp(0.5, 1, outQuart(age * 6)),
    h: size * lerp(0.5, 1, outQuart(age * 6)),
    rot: fx.seed,
    color: look.light,
    color2: VFX_COLORS.smokeDeep,
    intensity: (1 - clamp01((age - 0.6) / 0.4)) * 0.9,
    age,
    seed: fx.seed,
    extra: (1 - age) ** 1.5,
  });

/** A projectile and its afterimages (the thrown disc). */
const chakramAt = (
  fx: AttackFx,
  look: Look,
  f: number,
  ghost: number
): Prim[] => {
  const { head } = headAt(fx, f);
  const fade = (1 - ghost / 5) ** 1.6;
  return [
    prim("chakram", "billboard", {
      ...head,
      w: 0.78 * (1 - ghost * 0.06),
      h: 0.5 * (1 - ghost * 0.06),
      color: look.light,
      intensity: (ghost === 0 ? 1.5 : 0.55) * fade,
      seed: fx.seed + ghost * 3,
    }),
    ...(ghost === 0 ? [glow(head, look.light, 1.1, 0.55)] : []),
  ];
};

/** A curved trail of light behind a projectile, in short pieces along its path. */
const ribbon = (
  fx: AttackFx,
  look: Look,
  f: number,
  options: {
    readonly span: number;
    readonly width: number;
    readonly pieces: number;
  }
): Prim[] => {
  const tail = Math.max(f - options.span, 0);
  const prims: Prim[] = [];
  for (let index = 0; index < options.pieces; index += 1) {
    const f0 = lerp(tail, f, index / options.pieces);
    const f1 = lerp(tail, f, (index + 1) / options.pieces);
    const a = pathAt(fx, f0);
    const b = pathAt(fx, f1);
    const { length, rot } = onScreen(a, b);
    const t0 = index / options.pieces;
    const t1 = (index + 1) / options.pieces;
    prims.push(
      prim("ribbon", "billboard", {
        ...mid(a, b),
        w: length * 1.12 + 0.02,
        h: options.width * lerp(0.15, 1, t1),
        rot,
        color: look.light,
        intensity: 1.05,
        age: t1 > 0 ? (t0 / t1) ** 2 : 0,
        seed: fx.seed + index,
        extra: t1 > 0 ? t0 / t1 : 0,
      })
    );
  }
  return prims;
};

/** A beam from `a` to `b`. `reach` and `power` are 0 to 1. */
const beam = (
  fx: AttackFx,
  look: Look,
  a: P3,
  b: P3,
  options: {
    readonly reach: number;
    readonly power: number;
    readonly width: number;
  }
): Prim[] => {
  const { length, rot } = onScreen(a, b);
  const prims: Prim[] = [
    prim("beam", "billboard", {
      ...mid(a, b),
      w: length,
      h: options.width,
      rot,
      color: look.light,
      color2: look.deep,
      intensity: 0.95,
      age: options.reach,
      seed: fx.seed,
      extra: options.power,
    }),
  ];
  if (fx.damageType === "lightning" && options.power > 0.1) {
    // Lightning crawls round the beam.
    prims.push(
      prim("bolt", "billboard", {
        ...mid(a, b),
        w: options.width * 0.9,
        h: length,
        rot: rot - Math.PI / 2,
        color: look.light,
        intensity: 1.6 * options.power,
        seed: fx.seed + 5,
        extra: options.reach,
      })
    );
  }
  return prims;
};

// The tiers.

/**
 * Melee (Range 1): a gleam on the weapon in the wind-up, then two crescent
 * blades that cross at the target, impact lines, a shock ring and a flare.
 */
const meleePrims = (fx: AttackFx, look: Look, p: number): Prim[] => {
  const prims: Prim[] = [];
  const mirror = fx.dir < 0;
  const gleam = phase(p, 0.12, 0.34);
  if (gleam !== null) {
    prims.push(
      prim("star", "billboard", {
        x: fx.from.x + fx.dir * 0.22,
        y: fx.from.height * 0.82,
        z: fx.from.z + 0.35,
        w: 0.95 * bell(gleam),
        h: 0.95 * bell(gleam),
        rot: gleam * 1.4,
        color: look.light,
        intensity: bell(gleam) * 1.3,
        age: 0.5,
      })
    );
  }
  const chest = chestOf(fx);
  const span = impactSpan(fx);
  for (const [index, cut] of [
    { delay: 0, rot: -0.4, size: 2.3 },
    { delay: 0.1, rot: 0.75, size: 1.9 },
  ].entries()) {
    const age = phase(p, 0.5 + cut.delay, 0.62);
    if (age === null) {
      continue;
    }
    // The second blade comes from the other side.
    const flip = index === 0 ? mirror : !mirror;
    prims.push(
      prim("slash", "billboard", {
        ...chest,
        z: chest.z + 0.3,
        w: cut.size * (flip ? -1 : 1),
        h: cut.size,
        rot: cut.rot * (flip ? -1 : 1),
        color: index === 0 ? look.light : look.spark,
        intensity: 1.7,
        age,
        seed: fx.seed + index,
      })
    );
  }
  const hit = phase(p, 0.5, span);
  if (hit !== null) {
    prims.push(
      lines(chest, look.light, 2.7, hit * 1.6, fx.seed),
      star(chest, look.light, 2.2, hit),
      glow(chest, look.light, 1.6, flash(hit, 0.05) * 0.7),
      shockwave(fx.to.x, fx.to.z, look.light, 1.9, hit, fx.seed, 0.06)
    );
  }
  return prims;
};

/**
 * Thrown (Range 2): the disc spins up in the hand, flies on a low arc with
 * its afterimages, and shreds the target with a crossed flare.
 */
const thrownPrims = (fx: AttackFx, look: Look, p: number): Prim[] => {
  const { release } = ATTACK_TIMING.thrown;
  const prims: Prim[] = [];
  const hand = handOf(fx);
  const spin = phase(p, 0, release);
  if (spin !== null) {
    const grow = outCubic(spin * 1.3);
    prims.push(
      prim("chakram", "billboard", {
        ...hand,
        w: 0.78 * grow,
        h: 0.5 * grow,
        color: look.light,
        intensity: 0.6 + spin * 0.9,
        seed: fx.seed,
      }),
      glow(hand, look.light, 1.2 * grow, 0.35 + 0.4 * spin)
    );
  }
  const loose = phase(p, release, 0.35);
  if (loose !== null) {
    prims.push(
      star(hand, look.light, 1.3, loose, { rot: 0.3 * fx.dir }),
      shockwave(fx.from.x, fx.from.z, look.light, 1.2, loose, fx.seed, 0.05)
    );
  }
  const f = flightOf(fx, p);
  if (f !== null) {
    for (let ghost = 4; ghost >= 0; ghost -= 1) {
      const back = f - ghost * 0.055;
      if (back >= 0) {
        prims.push(...chakramAt(fx, look, back, ghost));
      }
    }
  }
  const hit = phase(p, 1, impactSpan(fx));
  if (hit !== null) {
    const chest = chestOf(fx);
    prims.push(
      lines(chest, look.light, 2.2, hit * 1.5, fx.seed),
      star(chest, look.light, 1.9, hit, { rot: 0.6 }),
      star(chest, look.spark, 1.6, hit, { rot: -0.6, strength: 0.8 }),
      glow(chest, look.light, 1.3, flash(hit, 0.05) * 0.6),
      shockwave(fx.to.x, fx.to.z, look.light, 1.5, hit, fx.seed, 0.05)
    );
  }
  return prims;
};

/**
 * Arrow (Range 3): energy rushes into a ring that draws tight in the hand;
 * the arrow looses with a flare and a kick of light at the feet, flies a high
 * arc with a ribbon trail, while a reticle locks on the target; it hits as a
 * column of light.
 */
const arrowPrims = (fx: AttackFx, look: Look, p: number): Prim[] => {
  const { release } = ATTACK_TIMING.arrow;
  const prims: Prim[] = [];
  const hand = handOf(fx);
  const draw = phase(p, 0, release);
  if (draw !== null) {
    const tight = outCubic(draw);
    prims.push(
      prim("ring", "billboard", {
        ...hand,
        w: lerp(1.7, 0.45, tight),
        h: lerp(1.7, 0.45, tight),
        color: look.light,
        color2: look.light,
        intensity: 0.4 + draw * 1.1,
        age: 0.15,
        seed: fx.seed,
        extra: 0.12,
      }),
      lines(hand, look.light, 1.7, draw, fx.seed + 2, true, 0.8),
      prim("orb", "billboard", {
        ...hand,
        w: lerp(0.15, 0.5, tight),
        h: lerp(0.15, 0.5, tight),
        color: look.light,
        intensity: 0.8 + draw,
        seed: fx.seed,
      })
    );
  }
  const loose = phase(p, release, 0.4);
  if (loose !== null) {
    prims.push(
      star(hand, look.light, 1.8, loose, { rot: 0.15 * fx.dir }),
      lines(hand, look.light, 1.5, loose * 1.4, fx.seed + 4, false, 0.7),
      shockwave(fx.from.x, fx.from.z, look.light, 1.5, loose, fx.seed, 0.06)
    );
  }
  const lockAge = phase(p, 0.3, 0.7);
  const hit = phase(p, 1, impactSpan(fx));
  if (lockAge !== null || hit !== null) {
    const fade = hit === null ? Math.min(1, (lockAge ?? 0) * 4) : 1 - hit;
    prims.push(
      reticle(
        fx,
        look,
        lockAge === null ? 1 : outCubic(lockAge),
        0.85 * fade,
        1.5
      )
    );
  }
  const f = flightOf(fx, p);
  if (f !== null) {
    const { head, rot } = headAt(fx, f);
    prims.push(
      ...ribbon(fx, look, f, { span: 0.4, width: 0.3, pieces: 7 }),
      glow(head, look.light, 1, 0.5),
      prim("dart", "billboard", {
        ...head,
        w: 1.05,
        h: 0.42,
        rot,
        color: look.light,
        intensity: 1.4,
        seed: fx.seed,
      })
    );
  }
  if (hit !== null) {
    const chest = chestOf(fx);
    prims.push(
      prim("pillar", "upright", {
        x: fx.to.x,
        y: GROUND + 1.9,
        z: fx.to.z + 0.15,
        w: 0.55 * lerp(1.6, 0.6, outCubic(hit * 2)),
        h: 3.8,
        color: look.light,
        intensity: flash(hit, 0.06) * 1.2,
        age: hit,
        seed: fx.seed,
      }),
      lines(chest, look.light, 2.3, hit * 1.6, fx.seed),
      star(chest, look.light, 2, hit),
      shockwave(fx.to.x, fx.to.z, look.light, 1.8, hit, fx.seed, 0.07)
    );
  }
  return prims;
};

/**
 * Lance (Range 4): a rune circle at the feet and a core of energy that
 * grows in the hand, while a reticle locks on the target; then a twisting
 * beam fires with a recoil ring, burns into the target, leaves a crater and
 * thins away.
 */
const lancePrims = (fx: AttackFx, look: Look, p: number): Prim[] => {
  const { release, impact } = ATTACK_TIMING.lance;
  const prims: Prim[] = [];
  const hand = handOf(fx);
  const chest = chestOf(fx);
  const charge = phase(p, 0, release);
  if (charge !== null) {
    const grow = outCubic(charge);
    const flicker = 0.85 + 0.15 * Math.sin(p * 90 + fx.seed);
    prims.push(
      prim("sigil", "ground", {
        x: fx.from.x,
        y: GROUND + 0.01,
        z: fx.from.z,
        w: 1.9,
        h: 1.9,
        rot: charge * 2.5 * fx.dir,
        color: look.light,
        intensity: Math.min(1, charge * 3) * 1.1,
        seed: fx.seed,
        extra: outCubic(charge * 1.5),
      }),
      lines(hand, look.light, 2.4, (charge * 2.2) % 1, fx.seed + 1, true),
      prim("orb", "billboard", {
        ...hand,
        w: lerp(0.2, 0.85, grow) * flicker,
        h: lerp(0.2, 0.85, grow) * flicker,
        color: look.light,
        intensity: 0.9 + charge * 1.1,
        seed: fx.seed,
      }),
      glow(hand, look.light, lerp(0.6, 2, grow), 0.25 + charge * 0.5)
    );
  }
  const lock = phase(p, 0.15, release - 0.15);
  const after = phase(p, release, 1 - release + fx.linger / fx.event);
  if (lock !== null || after !== null) {
    prims.push(
      reticle(
        fx,
        look,
        lock === null ? 1 : outCubic(lock),
        lock === null ? (1 - (after ?? 0)) ** 2 : Math.min(1, lock * 4),
        1.7
      )
    );
  }
  const fire = phase(p, release, 1 - release + fx.linger / fx.event);
  if (fire !== null) {
    const fired = p - release;
    const reach = outCubic(fired / (impact - release));
    const power =
      p < 1
        ? lerp(1.45, 1, clamp01(fired / 0.12))
        : Math.max(0, 1 - ((p - 1) * fx.event) / (fx.linger * 0.55));
    if (power > 0) {
      prims.push(...beam(fx, look, hand, chest, { reach, power, width: 0.95 }));
    }
    const kick = fired / 0.35;
    if (kick < 1) {
      prims.push(
        star(hand, look.light, 2.6, kick),
        shockwave(fx.from.x, fx.from.z, look.light, 2.1, kick, fx.seed, 0.07),
        glow(hand, look.light, 1.8, flash(kick, 0.05) * 0.9)
      );
    }
  }
  const hit = phase(p, impact, impactSpan(fx));
  if (hit !== null) {
    const pulse = 0.8 + 0.2 * Math.sin(p * 70);
    prims.push(
      crater(fx, look, 1.7, hit),
      lines(chest, look.light, 3, hit * 1.4, fx.seed),
      star(chest, look.light, 2.8, hit),
      glow(
        chest,
        look.light,
        2.2,
        (p < 1 ? 0.55 : flash(hit, 0.05) * 0.7) * pulse
      ),
      shockwave(fx.to.x, fx.to.z, look.light, 2.6, hit, fx.seed, 0.08)
    );
    const second = phase(p, impact + 0.12, impactSpan(fx));
    if (second !== null) {
      prims.push(
        shockwave(fx.to.x, fx.to.z, look.spark, 1.8, second, fx.seed + 3, 0.05)
      );
    }
  }
  return prims;
};

/**
 * Meteor (Range 5 or more): the attacker fires a beam into the sky, a
 * warning reticle locks on the target, and a comet falls on it. The impact
 * leaves a crater, two shock rings, a pillar of light and impact lines.
 */
const meteorPrims = (fx: AttackFx, look: Look, p: number): Prim[] => {
  const { release, impact } = ATTACK_TIMING.meteor;
  const prims: Prim[] = [];
  const hand = handOf(fx);
  const charge = phase(p, 0, release);
  if (charge !== null) {
    prims.push(
      prim("sigil", "ground", {
        x: fx.from.x,
        y: GROUND + 0.01,
        z: fx.from.z,
        w: 2,
        h: 2,
        rot: -charge * 3 * fx.dir,
        color: look.light,
        intensity: Math.min(1, charge * 3),
        seed: fx.seed,
        extra: outCubic(charge * 1.4),
      }),
      lines(hand, look.light, 2.2, charge, fx.seed + 1, true),
      prim("orb", "billboard", {
        ...hand,
        y: hand.y + charge * 0.35,
        w: lerp(0.2, 0.7, outCubic(charge)),
        h: lerp(0.2, 0.7, outCubic(charge)),
        color: look.light,
        intensity: 1 + charge,
        seed: fx.seed,
      })
    );
  }
  const launch = phase(p, release, 0.3);
  if (launch !== null) {
    const top = { ...hand, y: hand.y + 7 };
    prims.push(
      ...beam(fx, look, { ...hand, y: hand.y + 0.35 }, top, {
        reach: outCubic(launch * 3),
        power: (1 - launch) ** 1.5 * 1.2,
        width: 0.8,
      }),
      star(hand, look.light, 2.2, launch),
      shockwave(fx.from.x, fx.from.z, look.light, 1.8, launch, fx.seed, 0.07)
    );
  }
  const lock = phase(p, 0.25, impact - 0.25);
  const hit = phase(p, impact, impactSpan(fx));
  if (lock !== null) {
    prims.push(
      reticle(fx, look, outCubic(lock), Math.min(1, lock * 3), 2.2),
      // The ground glows more and more where it will fall.
      prim("glow", "ground", {
        x: fx.to.x,
        y: GROUND + 0.02,
        z: fx.to.z,
        w: 2.4,
        h: 2.4,
        color: look.light,
        intensity: lock ** 2 * 0.9,
      })
    );
  }
  const f = flightOf(fx, p);
  if (f !== null) {
    const { head, rot } = headAt(fx, f);
    const size = lerp(1.6, 2.6, f);
    prims.push(
      glow(head, look.light, size * 0.9, 0.7),
      prim("comet", "billboard", {
        ...head,
        // The head of the comet is at 0.62 of its half width: move it back.
        x: head.x - Math.cos(rot) * size * 0.31,
        y: head.y - Math.sin(rot) * size * 0.31 * Math.SQRT2,
        w: size * 1.1,
        h: size * 0.5,
        rot,
        color: look.light,
        color2: look.deep,
        intensity: 1.5,
        seed: fx.seed,
      })
    );
  }
  if (hit !== null) {
    const chest = chestOf(fx);
    const low = { ...chest, y: 0.45 };
    prims.push(
      crater(fx, look, 2.5, hit),
      prim("pillar", "upright", {
        x: fx.to.x,
        y: GROUND + 2.6,
        z: fx.to.z + 0.1,
        w: 1.3 * lerp(1.5, 0.5, outCubic(hit * 1.5)),
        h: 5.2,
        color: look.light,
        intensity: flash(hit, 0.05) * 1.5,
        age: hit,
        seed: fx.seed,
      }),
      lines(low, look.light, 4.2, hit * 1.3, fx.seed),
      star(low, look.light, 4, hit),
      glow(low, look.light, 3.4, flash(hit, 0.04) * 1.2),
      shockwave(fx.to.x, fx.to.z, look.light, 4.4, hit, fx.seed, 0.1),
      prim("smoke", "billboard", {
        x: fx.to.x,
        y: 0.5 + outCubic(hit) * 0.6,
        z: fx.to.z + 0.3,
        w: 2.6 * lerp(0.5, 1.3, outCubic(hit * 1.5)),
        h: 1.3 * lerp(0.5, 1.3, outCubic(hit * 1.5)),
        color: VFX_COLORS.dust,
        color2: VFX_COLORS.smokeDeep,
        intensity: bell(hit) * 0.7,
        age: hit,
        seed: fx.seed,
      })
    );
    const second = phase(p, impact + 0.1, impactSpan(fx));
    if (second !== null) {
      prims.push(
        shockwave(fx.to.x, fx.to.z, look.spark, 3, second, fx.seed + 3, 0.06)
      );
    }
  }
  return prims;
};

const TIER_PRIMS: Readonly<
  Record<AttackTier, (fx: AttackFx, look: Look, p: number) => Prim[]>
> = {
  melee: meleePrims,
  thrown: thrownPrims,
  arrow: arrowPrims,
  lance: lancePrims,
  meteor: meteorPrims,
};

/**
 * The look of an attack at `time`. With reduced motion, nothing flies: the
 * impact is a still glow at the target that fades.
 */
export const attackPrims = (
  fx: AttackFx,
  time: number,
  reducedMotion = false
): Prim[] => {
  const p = progressAt(fx, time);
  const look = LOOK[fx.damageType];
  if (p < 0 || p >= 1 + fx.linger / fx.event) {
    return [];
  }
  if (reducedMotion) {
    const hit = phase(p, ATTACK_TIMING[fx.tier].impact, impactSpan(fx));
    return hit === null
      ? []
      : [glow(chestOf(fx), look.light, 1.5, (1 - hit) * 0.5)];
  }
  return TIER_PRIMS[fx.tier](fx, look, p);
};

/** The head of a flying attack now, for its particle trail, or `null`. */
export const attackHead = (
  fx: AttackFx,
  time: number
): (P3 & { readonly color: string; readonly size: number }) | null => {
  if (fx.tier === "melee" || fx.tier === "lance") {
    return null;
  }
  const f = flightOf(fx, progressAt(fx, time));
  if (f === null || f >= 1) {
    return null;
  }
  const size = { thrown: 0.6, arrow: 0.9, meteor: 2.4 }[fx.tier];
  return { ...pathAt(fx, f), color: LOOK[fx.damageType].light, size };
};

/** Where a particle cue plays. */
type CueAt = "hand" | "chest" | "ground";

/** A burst of particles at one moment of an attack. */
export interface AttackCue {
  /** The progress of the attack event. */
  readonly at: number;
  readonly recipe: BurstRecipe;
  readonly where: CueAt;
  /** Camera shake, 0 to 1. */
  readonly shake: number;
}

const cue = (
  at: number,
  recipe: BurstRecipe,
  where: CueAt,
  shake = 0
): AttackCue => ({ at, recipe, where, shake });

const CUES: Readonly<Record<AttackTier, readonly AttackCue[]>> = {
  melee: [cue(0.5, "impact:melee", "chest", 0.18)],
  thrown: [
    cue(ATTACK_TIMING.thrown.release, "attack:release", "hand"),
    cue(1, "impact:thrown", "chest", 0.12),
  ],
  arrow: [
    cue(0, "attack:charge", "hand"),
    cue(ATTACK_TIMING.arrow.release, "attack:release", "hand", 0.05),
    cue(1, "impact:arrow", "chest", 0.16),
  ],
  lance: [
    cue(0, "attack:charge-heavy", "hand"),
    cue(ATTACK_TIMING.lance.release, "attack:release", "hand", 0.18),
    cue(ATTACK_TIMING.lance.impact, "impact:lance", "chest", 0.5),
  ],
  meteor: [
    cue(0, "attack:charge-heavy", "hand"),
    cue(ATTACK_TIMING.meteor.release, "attack:release", "hand", 0.12),
    cue(ATTACK_TIMING.meteor.impact, "impact:meteor", "ground", 0.85),
  ],
};

/** The particle cues of an attack, in order of time. */
export const attackCues = (fx: AttackFx): readonly AttackCue[] => CUES[fx.tier];

/** The place of a cue in the world. */
export const cuePlace = (fx: AttackFx, where: CueAt): P3 => {
  if (where === "hand") {
    return handOf(fx);
  }
  return where === "chest" ? chestOf(fx) : { x: fx.to.x, y: 0.2, z: fx.to.z };
};

/** The scene time of a cue. */
export const cueTime = (fx: AttackFx, each: AttackCue): number =>
  fx.start + each.at * fx.event;

/** A light from an attack: the charge, the release and the impact. */
interface AttackLight extends P3 {
  readonly color: string;
  readonly strength: number;
}

/** How bright the impact of each tier is. */
const IMPACT_LIGHT: Readonly<Record<AttackTier, number>> = {
  melee: 0.7,
  thrown: 0.6,
  arrow: 0.8,
  lance: 1.3,
  meteor: 1.9,
};

/** The lights of an attack at `time`: they light the figures near it. */
export const attackFlashes = (
  fx: AttackFx,
  time: number,
  reducedMotion = false
): AttackLight[] => {
  const p = progressAt(fx, time);
  const { release, impact } = ATTACK_TIMING[fx.tier];
  const { light } = LOOK[fx.damageType];
  const lights: AttackLight[] = [];
  const hand = handOf(fx);
  const heavy = fx.tier === "lance" || fx.tier === "meteor";
  if (heavy && p >= 0 && p < release && !reducedMotion) {
    lights.push({ ...hand, color: light, strength: (p / release) * 0.6 });
  }
  const loose = phase(p, release, 0.3);
  if (loose !== null && fx.tier !== "melee" && !reducedMotion) {
    lights.push({
      ...hand,
      color: light,
      strength: flash(loose, 0.05) * (heavy ? 1.1 : 0.5),
    });
  }
  const hit = phase(p, impact, impactSpan(fx));
  if (hit !== null) {
    const chest = chestOf(fx);
    lights.push({
      ...chest,
      y: chest.y + 0.4,
      z: chest.z + 0.4,
      color: light,
      strength:
        IMPACT_LIGHT[fx.tier] *
        (reducedMotion ? 0.35 * (1 - hit) : flash(hit, 0.04)),
    });
  }
  return lights;
};
