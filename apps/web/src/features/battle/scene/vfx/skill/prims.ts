import {
  DAMAGE_COLORS,
  FX_ANCHORS,
  HEAL_COLOR,
} from "@/core/components/game/tokens";
import { hash } from "@/features/battle/scene/particles";
import type {
  SkillElement,
  SkillFx,
  SkillGround,
  SkillPoint,
} from "@/features/battle/scene/skill-cast";
import { IMPACT_AT, IMPACT_TIME } from "@/features/battle/scene/skill-cast";
import type { Crystal } from "@/features/battle/scene/vfx/crystals";
import type { Flash } from "@/features/battle/scene/vfx/flashes";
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
import type { TrailHead } from "@/features/battle/scene/vfx/quarks-fx";
import type { SkillRecipe } from "@/features/battle/scene/vfx/skill/recipes";
import { SKILL_COLORS } from "@/features/battle/scene/vfx/skill/tokens";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";

/** The colors of one element: the light, the dark end of its ramp, and its sparks. */
interface Palette {
  readonly main: string;
  readonly deep: string;
  readonly spark: string;
}

const PALETTE: Readonly<Record<SkillElement, Palette>> = {
  physical: {
    main: VFX_COLORS.physicalStar,
    deep: VFX_COLORS.dustDeep,
    spark: VFX_COLORS.physicalSpark,
  },
  fire: {
    main: VFX_COLORS.fireLight,
    deep: VFX_COLORS.fireDeep,
    spark: VFX_COLORS.ember,
  },
  frost: {
    main: VFX_COLORS.frostLight,
    deep: VFX_COLORS.frostDeep,
    spark: VFX_COLORS.frostStar,
  },
  lightning: {
    main: DAMAGE_COLORS.lightning,
    deep: VFX_COLORS.lightningDeep,
    spark: SKILL_COLORS.lightningCore,
  },
  holy: {
    main: VFX_COLORS.holyLight,
    deep: VFX_COLORS.holyDeep,
    spark: VFX_COLORS.holySpark,
  },
  earth: {
    main: SKILL_COLORS.earthGlow,
    deep: SKILL_COLORS.earthDeep,
    spark: VFX_COLORS.physicalSpark,
  },
  wind: {
    main: SKILL_COLORS.windLight,
    deep: SKILL_COLORS.windDeep,
    spark: VFX_COLORS.white,
  },
  bramble: {
    main: VFX_COLORS.brambleThorn,
    deep: VFX_COLORS.brambleDeep,
    spark: SKILL_COLORS.leafLight,
  },
  blood: {
    main: VFX_COLORS.bloodLight,
    deep: VFX_COLORS.bloodDeep,
    spark: FX_ANCHORS.iconBleed,
  },
  poison: {
    main: VFX_COLORS.poisonLight,
    deep: VFX_COLORS.poisonDeep,
    spark: VFX_COLORS.poisonDrop,
  },
  shield: {
    main: VFX_COLORS.shieldLight,
    deep: VFX_COLORS.shieldDeep,
    spark: VFX_COLORS.shieldSpark,
  },
  heal: {
    main: HEAL_COLOR,
    deep: SKILL_COLORS.healDeep,
    spark: VFX_COLORS.healMote,
  },
  ward: {
    main: VFX_COLORS.holyLight,
    deep: VFX_COLORS.holyDeep,
    spark: VFX_COLORS.holySpark,
  },
  steadfast: {
    main: FX_ANCHORS.iconSteadfast,
    deep: VFX_COLORS.holyDeep,
    spark: VFX_COLORS.holySpark,
  },
  cleanse: {
    main: SKILL_COLORS.cleanseLight,
    deep: SKILL_COLORS.cleanseDeep,
    spark: VFX_COLORS.white,
  },
  hunt: {
    main: SKILL_COLORS.huntLight,
    deep: SKILL_COLORS.windDeep,
    spark: VFX_COLORS.white,
  },
  war: {
    main: SKILL_COLORS.warFlame,
    deep: SKILL_COLORS.warDeep,
    spark: SKILL_COLORS.warGold,
  },
  exposed: {
    main: FX_ANCHORS.iconExposed,
    deep: SKILL_COLORS.exposedDeep,
    spark: SKILL_COLORS.exposedSpark,
  },
};

/** The Mage charge shows the color of its element; an element with no Damage Type is arcane. */
const ARCANE: Palette = {
  main: SKILL_COLORS.arcane,
  deep: SKILL_COLORS.arcaneDeep,
  spark: VFX_COLORS.white,
};

const DAMAGE_ELEMENTS: ReadonlySet<SkillElement> = new Set<SkillElement>([
  "fire",
  "frost",
  "lightning",
  "holy",
]);

/** The palette of the charge of each Class. */
const chargePalette = (fx: SkillFx): Palette => {
  switch (fx.caster) {
    case "warrior": {
      return PALETTE.war;
    }
    case "ranger": {
      return PALETTE.wind;
    }
    case "priest": {
      return PALETTE.holy;
    }
    default: {
      return DAMAGE_ELEMENTS.has(fx.look.element)
        ? PALETTE[fx.look.element]
        : ARCANE;
    }
  }
};

/** The charge fills the reveal up to here. */
const CHARGE_END = 0.55;
/** The delivery leaves the caster here, and arrives at `IMPACT_AT`. */
const FLIGHT_START = 0.4;
/** A Square of a sweep or a rain plays this long at speed ×1, in seconds. */
const SQUARE_LIFE = 0.75;
/** Decals on the ground: just over the field tiles. */
const DECAL = 0.08;
/** The camera looks down at 45°. */
const PITCH = Math.PI / 4;

/** The 3 beats of a cast at a time, each 0 to 1, or `null` outside it. */
interface Beats {
  /** Seconds since the start. */
  readonly t: number;
  /** The progress of the reveal (more than 1 after it). */
  readonly r: number;
  readonly charge: number | null;
  readonly flight: number | null;
  readonly impact: number | null;
}

const window01 = (value: number, from: number, to: number): number | null =>
  value < from || value >= to ? null : (value - from) / (to - from);

const beatsAt = (fx: SkillFx, time: number): Beats => {
  const t = time - fx.start;
  const r = t / fx.reveal;
  const impactStart = fx.reveal * IMPACT_AT;
  return {
    t,
    r,
    charge: window01(r, 0, CHARGE_END),
    flight: window01(r, FLIGHT_START, IMPACT_AT),
    impact: window01(t, impactStart, fx.duration),
  };
};

/** 1 at speed ×1 and 0.5 at speed ×2: the impact time of the cast over its time at speed ×1. */
const pace = (fx: SkillFx): number =>
  (fx.duration - fx.reveal * IMPACT_AT) / IMPACT_TIME;

const fade = (age: number, from = 0.6): number =>
  Math.min(age * 8, 1) * (age < from ? 1 : 1 - (age - from) / (1 - from));

const point = (x: number, y: number, z: number): SkillPoint => ({ x, y, z });

/** A point on the arc from `a` to `b`: `lift` is the height of the arc. */
const along = (
  a: SkillPoint,
  b: SkillPoint,
  f: number,
  lift: number
): SkillPoint =>
  point(
    lerp(a.x, b.x, f),
    lerp(a.y, b.y, f) + Math.sin(clamp01(f) * Math.PI) * lift,
    lerp(a.z, b.z, f)
  );

/** The angle and the length on the screen of the line from `a` to `b` (the camera has no yaw). */
const screenLine = (a: SkillPoint, b: SkillPoint) => {
  const across = b.x - a.x;
  const up = (b.y - a.y) * Math.cos(PITCH) - (b.z - a.z) * Math.sin(PITCH);
  return { angle: Math.atan2(up, across), length: Math.hypot(across, up) };
};

const middle = (a: SkillPoint, b: SkillPoint): SkillPoint =>
  point((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);

/**
 * The center of a quad whose bright point is `off` (in world units, along the
 * screen angle) in front of its middle: the head of a missile or an arrow.
 */
const behind = (head: SkillPoint, angle: number, off: number): SkillPoint =>
  point(
    head.x - Math.cos(angle) * off,
    head.y - (Math.sin(angle) * off) / Math.cos(PITCH),
    head.z
  );

const lifted = (spot: SkillGround, y: number): SkillPoint =>
  point(spot.x, y, spot.z);

// ── small shapes ────────────────────────────────────────────────────────────

const ring = (
  at: SkillPoint,
  color: string,
  size: number,
  age: number,
  options: { readonly width?: number; readonly seed?: number } = {}
): Prim =>
  prim("ring", "ground", {
    x: at.x,
    y: Math.max(at.y, GROUND),
    z: at.z,
    w: size * lerp(0.25, 1, outQuart(age * 1.4) ** 0.6),
    h: size * lerp(0.25, 1, outQuart(age * 1.4) ** 0.6),
    color,
    color2: color,
    age,
    seed: options.seed ?? 0,
    extra: options.width ?? 0.08,
  });

const glow = (
  at: SkillPoint,
  color: string,
  size: number,
  intensity: number
): Prim =>
  prim("glow", "billboard", {
    ...at,
    z: at.z + 0.25,
    w: size,
    h: size,
    color,
    intensity,
  });

const star = (
  at: SkillPoint,
  color: string,
  size: number,
  age: number,
  strength = 1,
  seed = 0
): Prim =>
  prim("star", "billboard", {
    ...at,
    z: at.z + 0.3,
    w: size * lerp(0.6, 1.2, outQuart(age * 3)),
    h: size * 0.55 * lerp(1, 0.4, age),
    rot: (hash(seed, 3, 1) - 0.5) * 0.5,
    color,
    intensity: flash(age, 0.04) * strength * 1.2,
    age,
    seed,
  });

/** A tall flame on the ground at `at`, in the colors of a palette. */
const flame = (
  at: SkillGround,
  pal: Palette,
  height: number,
  intensity: number,
  options: { readonly tilt?: number; readonly seed?: number } = {}
): Prim =>
  prim("flame", "upright", {
    x: at.x,
    y: GROUND + height * 0.42,
    z: at.z + 0.25,
    w: height * 0.7,
    h: height,
    rot: options.tilt ?? 0,
    color: pal.main,
    color2: pal.deep,
    intensity,
    seed: options.seed ?? 0,
    extra: 0.8,
  });

/** A fire with body: a tall middle flame and two that lean out. */
const blaze = (
  at: SkillGround,
  pal: Palette,
  height: number,
  intensity: number,
  seed: number
): Prim[] => [
  flame({ x: at.x - 0.28, z: at.z }, pal, height * 0.75, intensity * 0.8, {
    tilt: 0.28,
    seed: seed + 3,
  }),
  flame({ x: at.x + 0.3, z: at.z }, pal, height * 0.7, intensity * 0.8, {
    tilt: -0.3,
    seed: seed + 7,
  }),
  flame(at, pal, height, intensity, { seed }),
];

const pillar = (
  at: SkillGround,
  color: string,
  height: number,
  width: number,
  intensity: number,
  seed = 0
): Prim =>
  prim("pillar", "upright", {
    x: at.x,
    y: GROUND + height / 2,
    z: at.z + 0.1,
    w: width,
    h: height,
    color,
    intensity,
    seed,
  });

const sigil = (
  at: SkillGround,
  color: string,
  size: number,
  reveal: number,
  intensity: number,
  spin: number,
  seed = 0
): Prim =>
  prim("sigil", "ground", {
    x: at.x,
    y: DECAL,
    z: at.z,
    w: size,
    h: size,
    rot: spin,
    color,
    intensity,
    seed,
    extra: reveal,
  });

/** A lightning bolt between two points on the screen. `reveal` grows it from `a`. */
const arc = (
  a: SkillPoint,
  b: SkillPoint,
  color: string,
  width: number,
  intensity: number,
  reveal: number,
  seed: number
): Prim => {
  const line = screenLine(a, b);
  return prim("bolt", "billboard", {
    ...middle(a, b),
    z: middle(a, b).z + 0.2,
    w: width,
    h: line.length,
    rot: line.angle + Math.PI / 2,
    color,
    intensity,
    seed,
    extra: reveal,
  });
};

/** A bolt from the sky onto `at`. */
const strike = (
  at: SkillGround,
  pal: Palette,
  height: number,
  age: number,
  strength: number,
  seed: number
): Prim =>
  prim("bolt", "upright", {
    x: at.x + (hash(seed, 5, 2) - 0.5) * 0.3,
    y: GROUND + height / 2,
    z: at.z + 0.2,
    w: 1,
    h: height,
    color: pal.main,
    intensity: strength * (1 - age) ** 1.5,
    age,
    seed,
    extra: outQuart(age * 8),
  });

/** A streak from `tail` to `head`. */
const streak = (
  tail: SkillPoint,
  head: SkillPoint,
  color: string,
  width: number,
  intensity: number,
  seed = 11
): Prim => {
  const line = screenLine(tail, head);
  return prim("streak", "billboard", {
    ...middle(tail, head),
    w: line.length + 0.2,
    h: width,
    rot: line.angle,
    color,
    intensity,
    seed,
  });
};

const missile = (
  head: SkillPoint,
  angle: number,
  pal: Palette,
  size: number,
  variant: number,
  seed: number
): Prim[] => [
  glow(head, pal.main, 1.6 * size, 0.75),
  prim("missile", "billboard", {
    ...behind(head, angle, 0.45 * size),
    w: 2 * size,
    h: 0.9 * size,
    rot: angle,
    color: pal.main,
    color2: pal.deep,
    intensity: 1.4,
    seed,
    extra: variant,
  }),
];

/** The look of a missile: fire licks, frost is a crystal, the others are smooth plasma. */
const variantOf = (element: SkillElement): number => {
  if (element === "fire") {
    return 0;
  }
  return element === "frost" ? 1 : 2;
};

// ── the charge of each Class ───────────────────────────────────────────────

const warriorCharge = (fx: SkillFx, c: number, pal: Palette): Prim[] => {
  const s = fx.scale;
  const { feet } = fx;
  const life = fade(c, 0.7);
  return [
    // The ground cracks under the Hero, molten.
    prim("quake", "ground", {
      x: feet.x,
      y: DECAL,
      z: feet.z,
      w: 3.2 * s,
      h: 3.2 * s,
      rot: fx.seed,
      color: pal.main,
      color2: pal.deep,
      intensity: life * 1.4,
      seed: fx.seed,
      extra: outCubic(c * 1.8),
    }),
    // A war aura of tall flames roars up round the Hero.
    ...[-1, 0, 1].map((side) =>
      flame(
        { x: feet.x + side * 0.4 * s, z: feet.z - Math.abs(side) * 0.1 },
        pal,
        (side === 0 ? 2.3 : 1.7) * s * lerp(0.4, 1, outCubic(c * 2.5)),
        bell(c) * 1.3,
        { tilt: -side * 0.25, seed: fx.seed + side * 5 }
      )
    ),
    ring(lifted(feet, GROUND), pal.spark, 3 * s, clamp01(c * 1.6), {
      width: 0.12,
      seed: fx.seed,
    }),
    glow(point(feet.x, 1.1 * s, feet.z), pal.main, 2.6 * s, 0.5 * bell(c)),
  ];
};

const rangerCharge = (fx: SkillFx, c: number, pal: Palette): Prim[] => {
  const s = fx.scale;
  const { feet, hand } = fx;
  const life = fade(c, 0.75);
  const draw = clamp01((c - 0.55) / 0.45);
  return [
    prim("vortex", "ground", {
      x: feet.x,
      y: DECAL,
      z: feet.z,
      w: 2.8 * s,
      h: 2.8 * s,
      color: pal.main,
      color2: pal.deep,
      intensity: life * 1.1,
      seed: fx.seed,
      extra: fx.dir,
    }),
    // Rings of wind coil up round the Hero.
    ...[0, 1, 2].map((index) => {
      const a = (c * 1.6 + index / 3) % 1;
      return prim("ring", "ground", {
        x: feet.x,
        y: 0.2 + a * 2.4 * s,
        z: feet.z,
        w: lerp(1.7, 0.7, a) * s,
        h: lerp(1.7, 0.7, a) * s,
        color: pal.main,
        color2: pal.deep,
        intensity: life * bell(a) * 1.3,
        age: 0.15,
        seed: fx.seed + index,
        extra: 0.06,
      });
    }),
    // The bow is drawn: a glint at the hand.
    star(hand, pal.spark, 2 * s, draw, c > 0.55 ? 1.4 : 0, fx.seed),
    glow(hand, PALETTE.hunt.main, 1.3 * s, bell(c) * 0.6),
  ];
};

const mageCharge = (fx: SkillFx, c: number, pal: Palette): Prim[] => {
  const s = fx.scale;
  const { feet, hand } = fx;
  const life = fade(c, 0.8);
  const circle = 1.6 * s * outQuart(c * 2.2);
  return [
    sigil(
      feet,
      pal.main,
      3 * s,
      outCubic(c * 1.8),
      life * 1.2,
      c * 1.5,
      fx.seed
    ),
    sigil(
      feet,
      pal.spark,
      1.7 * s,
      outCubic(c * 2.4 - 0.2),
      life,
      -c * 2.6,
      fx.seed + 1
    ),
    // A magic circle stands in front of the Hero, toward the target.
    prim("sigil", "upright", {
      x: hand.x + fx.dir * 0.4 * s,
      y: hand.y,
      z: hand.z + 0.15,
      w: circle,
      h: circle,
      rot: c * 3 * fx.dir,
      color: pal.main,
      intensity: life * 1.3,
      seed: fx.seed + 2,
      extra: outCubic(c * 2),
    }),
    // Power gathers into an orb at the hand.
    prim("vortex", "billboard", {
      ...hand,
      z: hand.z + 0.2,
      w: 1.7 * s * (1 - c * 0.5),
      h: 1.7 * s * (1 - c * 0.5),
      color: pal.main,
      color2: pal.deep,
      intensity: bell(c) * 0.9,
      seed: fx.seed,
      extra: -fx.dir,
    }),
    prim("orb", "billboard", {
      ...hand,
      z: hand.z + 0.3,
      w: 0.65 * s * lerp(0.3, 1.2, outCubic(c)),
      h: 0.65 * s * lerp(0.3, 1.2, outCubic(c)),
      color: pal.main,
      intensity: 1.6 * life,
      seed: fx.seed,
    }),
    glow(hand, pal.main, 1.8 * s, 0.8 * bell(c)),
    pillar(feet, pal.main, 3.4 * s, 1.4 * s, bell(c) * 0.45, fx.seed),
  ];
};

const priestCharge = (fx: SkillFx, c: number, pal: Palette): Prim[] => {
  const s = fx.scale;
  const { feet } = fx;
  const life = fade(c, 0.8);
  const halo = 0.8 * s * lerp(1.6, 1, outCubic(c * 2));
  return [
    // God rays pour down on the Hero.
    prim("rays", "upright", {
      x: feet.x,
      y: 2.1 * s,
      z: feet.z + 0.05,
      w: 3.2 * s,
      h: 4.4 * s,
      color: pal.main,
      intensity: bell(c) * 1.2,
      seed: fx.seed,
    }),
    // A halo over the head: flat, so it reads as a ring from above.
    prim("ring", "ground", {
      x: feet.x,
      y: 2.4 * s,
      z: feet.z,
      w: halo,
      h: halo,
      color: pal.spark,
      color2: pal.main,
      intensity: life * 1.8,
      age: 0.1,
      seed: fx.seed,
      extra: 0.14,
    }),
    sigil(feet, pal.main, 2.6 * s, outCubic(c * 2), life, c, fx.seed),
    glow(point(feet.x, 1.3 * s, feet.z), pal.main, 2.4 * s, 0.6 * bell(c)),
    pillar(feet, pal.spark, 4 * s, 1 * s, bell(c) * 0.5, fx.seed),
  ];
};

const CHARGES = {
  warrior: warriorCharge,
  ranger: rangerCharge,
  mage: mageCharge,
  priest: priestCharge,
} as const;

// ── the deliveries ─────────────────────────────────────────────────────────

/** Rings of air that the arrow breaks through, along its path. */
const sonicRings = (
  path: (f: number) => SkillPoint,
  f: number,
  pal: Palette,
  seed: number
): Prim[] =>
  [0.2, 0.5, 0.8].flatMap((at, index) => {
    const age = (f - at) / 0.35;
    if (age < 0 || age >= 1) {
      return [];
    }
    const spot = path(at);
    const { angle } = screenLine(path(at - 0.02), path(at + 0.02));
    return [
      prim("ring", "billboard", {
        ...spot,
        w: lerp(0.15, 0.45, outCubic(age)),
        h: lerp(0.4, 1.2, outCubic(age)),
        rot: angle,
        color: pal.main,
        color2: pal.deep,
        intensity: 1.3 * (1 - age),
        age: 0.2 + age * 0.5,
        seed: seed + index,
        extra: 0.12,
      }),
    ];
  });

const arrowFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  spear: boolean
): Prim[] => {
  const lift = spear ? 0.6 : 0.3;
  const path = (at: number) => along(fx.hand, fx.to, at, lift);
  const head = path(f);
  const { angle } = screenLine(path(f - 0.02), path(f + 0.02));
  return [
    streak(path(Math.max(0, f - 0.3)), head, pal.main, spear ? 0.5 : 0.34, 1.1),
    ...sonicRings(path, f, pal, fx.seed),
    star(fx.hand, pal.spark, 1.6, clamp01(f / 0.3), 1, fx.seed),
    glow(head, pal.main, 1.1, 0.7),
    prim("spectral", "billboard", {
      ...behind(head, angle, 0.2),
      w: spear ? 1.9 : 1.35,
      h: spear ? 0.5 : 0.36,
      rot: angle,
      color: pal.main,
      color2: pal.deep,
      intensity: 1.5,
      seed: fx.seed,
      extra: spear ? 1 : 0,
    }),
  ];
};

/** Faster at the end, as a thrown spell. */
const throwEase = (at: number): number => 0.35 * at + 0.65 * at * at;

const missileFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  options: {
    readonly from?: SkillPoint;
    readonly to?: SkillPoint;
    readonly lift?: number;
    readonly size?: number;
    readonly seed?: number;
  } = {}
): Prim[] => {
  const from = options.from ?? fx.hand;
  const to = options.to ?? fx.to;
  const lift = options.lift ?? 1.3;
  const size = options.size ?? 1;
  const path = (at: number) => along(from, to, throwEase(clamp01(at)), lift);
  const head = path(f);
  const { angle } = screenLine(path(f - 0.03), path(f + 0.01));
  return [
    streak(path(f - 0.22), head, pal.main, 0.55 * size, 0.9),
    ...missile(
      head,
      angle,
      pal,
      size,
      variantOf(fx.look.element),
      options.seed ?? fx.seed
    ),
  ];
};

const shardsFlight = (fx: SkillFx, f: number, pal: Palette): Prim[] =>
  [-1, 0, 1].flatMap((side, index) => {
    const local = clamp01((f - 0.08 * index) / 0.84);
    const spot = fx.squares[index] ?? {
      x: fx.to.x,
      z: fx.to.z + side * 0.4,
    };
    return local > 0 && local < 1
      ? missileFlight(fx, local, pal, {
          from: point(
            fx.hand.x,
            fx.hand.y + side * 0.25,
            fx.hand.z + side * 0.3
          ),
          to: lifted(spot, fx.to.y),
          lift: 0.8 + 0.4 * (side + 1),
          size: 0.6,
          seed: fx.seed + index * 7,
        })
      : [];
  });

const shieldFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const path = (at: number) => along(fx.hand, fx.to, at, 0.6);
  const head = path(f);
  return [
    streak(path(Math.max(0, f - 0.25)), head, pal.main, 0.6, 0.8),
    glow(head, pal.main, 1.4, 0.8),
    prim("dome", "billboard", {
      ...head,
      w: 0.8,
      h: 0.9,
      color: pal.main,
      intensity: 1.3,
      seed: fx.seed,
    }),
    prim("star", "billboard", {
      ...head,
      z: head.z + 0.3,
      w: 1.5,
      h: 0.45,
      rot: t * 9 * fx.dir,
      color: pal.spark,
      intensity: 0.9,
      seed: fx.seed,
    }),
  ];
};

/** A flicker for lightning, a few times a second. */
const flicker = (seed: number, t: number): number =>
  0.7 + 0.3 * hash(seed, Math.floor(t * 24), 1);

const beamFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const grow = outQuart(f * 4);
  const shine = flicker(fx.seed, t);
  const jumps = f > 0.45 ? fx.squares.slice(1) : [];
  return [
    arc(fx.hand, fx.to, pal.main, 1, 2.4 * shine, grow, fx.seed),
    arc(fx.hand, fx.to, pal.spark, 0.6, 1.2 * shine, grow, fx.seed + 13),
    glow(fx.hand, pal.main, 1.4, 0.9 * shine),
    glow(fx.to, pal.main, 1.8 * grow, 0.9 * shine),
    star(fx.to, pal.spark, 2.2, clamp01((f - 0.15) / 0.85), 1.2, fx.seed),
    // Arc Lightning jumps on to the Units in the next Lanes.
    ...jumps.flatMap((spot, index) => [
      arc(
        fx.to,
        lifted(spot, fx.to.y),
        pal.main,
        0.8,
        2 * shine,
        outQuart((f - 0.45) * 5),
        fx.seed + 29 * (index + 1)
      ),
      glow(lifted(spot, fx.to.y), pal.main, 1.4, 0.8 * shine),
    ]),
  ];
};

const smiteFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const { to } = fx;
  const slam = clamp01((f - 0.6) / 0.4);
  const portal = 2.4 * outCubic(f * 2);
  return [
    // A portal of light opens in the sky over the target.
    prim("sigil", "ground", {
      x: to.x,
      y: 3.6,
      z: to.z,
      w: portal,
      h: portal,
      rot: t * 1.5,
      color: pal.main,
      intensity: 1.4 * fade(f, 0.9),
      seed: fx.seed,
      extra: outCubic(f * 2.2),
    }),
    prim("rays", "upright", {
      x: to.x,
      y: 2.4,
      z: to.z + 0.1,
      w: 2.6,
      h: 4.8,
      color: pal.main,
      intensity: outCubic(f * 1.5) * 0.8,
      seed: fx.seed,
    }),
    sigil(to, pal.main, 1.8, outCubic(f * 1.6), 1.1, -t, fx.seed + 3),
    ...(slam > 0
      ? [
          pillar(
            to,
            pal.spark,
            5.2,
            lerp(0.15, 1.3, outQuart(slam)),
            1.8 * slam
          ),
        ]
      : []),
  ];
};

const skyfallFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const up = clamp01(f / 0.35);
  const down = clamp01((f - 0.4) / 0.6);
  const rise = point(
    fx.hand.x + fx.dir * 0.3 * up,
    fx.hand.y + up * 5,
    fx.hand.z
  );
  const fall = point(fx.to.x, lerp(7, fx.to.y, down * down), fx.to.z);
  const shot =
    f < 0.4
      ? [
          streak(
            point(rise.x, rise.y - 1.4, rise.z),
            rise,
            pal.main,
            0.4,
            1 - up
          ),
          prim("spectral", "billboard", {
            ...rise,
            w: 1.3,
            h: 0.36,
            rot: Math.PI / 2,
            color: pal.main,
            color2: pal.deep,
            intensity: 1.5 * (1 - up * 0.6),
            seed: fx.seed,
          }),
        ]
      : [];
  const plunge =
    down > 0
      ? [
          // A target lock closes on the ground.
          prim("lock", "ground", {
            x: fx.to.x,
            y: DECAL,
            z: fx.to.z,
            w: lerp(2.6, 1.1, outCubic(down)),
            h: lerp(2.6, 1.1, outCubic(down)),
            rot: t * 2 * fx.dir,
            color: pal.main,
            intensity: 1.3,
            seed: fx.seed,
          }),
          streak(point(fall.x, fall.y + 2.6, fall.z), fall, pal.main, 0.7, 1.2),
          glow(fall, pal.main, 1.6, 0.8),
          prim("spectral", "billboard", {
            ...fall,
            y: fall.y + 0.5,
            w: 2,
            h: 0.55,
            rot: -Math.PI / 2,
            color: pal.main,
            color2: pal.deep,
            intensity: 1.7,
            seed: fx.seed,
            extra: 1,
          }),
        ]
      : [];
  return [...shot, ...plunge];
};

/** How far the Squares of a cast go from its middle, in world units. */
const reach = (fx: SkillFx): number =>
  Math.max(
    0.6,
    ...fx.squares.map((spot) => Math.hypot(spot.x - fx.to.x, spot.z - fx.to.z))
  );

const meteorFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const size = reach(fx) * 2 + 1.4;
  return [
    ...fx.squares.map((spot, index) =>
      prim("scorch", "ground", {
        x: spot.x,
        y: DECAL,
        z: spot.z,
        w: 0.98,
        h: 0.98,
        color: pal.main,
        color2: pal.deep,
        intensity: 1,
        seed: fx.seed + index,
        extra: f * 0.7,
      })
    ),
    sigil(fx.to, pal.main, size, outCubic(f * 1.5), 1.1, t * 0.8, fx.seed),
    ...missileFlight(fx, f, pal, {
      from: point(fx.to.x - fx.dir * 3.4, 7.5, fx.to.z - 1.8),
      to: point(fx.to.x, 0.3, fx.to.z),
      lift: 0,
      size: 2.4,
    }),
  ];
};

const cloudOver = (
  fx: SkillFx,
  pal: Palette,
  deep: string,
  cover: number,
  intensity: number
): Prim[] => {
  const size = reach(fx) * 2 + 2.4;
  return [-1, 0, 1].map((side) =>
    prim("cloud", "billboard", {
      x: fx.to.x + side * size * 0.3,
      y: 2.9 + Math.abs(side) * 0.2,
      z: fx.to.z - 0.4,
      w: size * 0.8,
      h: 2,
      color: pal.main,
      color2: deep,
      intensity,
      seed: fx.seed + side * 11,
      extra: cover,
    })
  );
};

const blizzardFlight = (fx: SkillFx, f: number, pal: Palette): Prim[] => [
  prim("vortex", "ground", {
    x: fx.to.x,
    y: DECAL,
    z: fx.to.z,
    w: reach(fx) * 2.4 + 1.6,
    h: reach(fx) * 2.4 + 1.6,
    color: pal.main,
    color2: pal.deep,
    intensity: 1.2 * fade(f, 0.9),
    seed: fx.seed,
    extra: fx.dir,
  }),
  ...fx.squares.map((spot, index) =>
    prim("frost", "ground", {
      x: spot.x,
      y: DECAL,
      z: spot.z,
      w: 1.15,
      h: 1.15,
      color: VFX_COLORS.frostField,
      color2: pal.main,
      intensity: 1,
      seed: fx.seed + index,
      extra: outCubic(f * 1.4),
    })
  ),
];

/** The times of the strikes of a storm, as parts of its flight. */
const STRIKES = [0.12, 0.3, 0.46, 0.62, 0.78, 0.9] as const;

const stormFlight = (fx: SkillFx, f: number, pal: Palette): Prim[] =>
  STRIKES.flatMap((at, index) => {
    const age = (f - at) / 0.25;
    const spot = fx.squares[index % Math.max(fx.squares.length, 1)] ?? fx.to;
    return age >= 0 && age < 1
      ? [
          strike(spot, pal, 3, age, 2.4, fx.seed + index),
          ring(lifted(spot, GROUND), pal.main, 1.6, age),
        ]
      : [];
  });

/** The time of the hit on each Square of a sweep or a rain, in seconds after the start. */
const squareTimes = (fx: SkillFx): number[] => {
  const count = fx.squares.length;
  return fx.squares.map(
    (_, index) =>
      fx.reveal *
      (FLIGHT_START +
        (IMPACT_AT - FLIGHT_START) *
          (0.25 + (0.75 * index) / Math.max(count - 1, 1)))
  );
};

/** The look of one Square that a sweep hits, at `age` of its life. */
const sweepSquare = (
  fx: SkillFx,
  spot: SkillGround,
  pal: Palette,
  age: number,
  seed: number
): Prim[] => {
  const mid = lifted(spot, 0.75);
  switch (fx.look.element) {
    case "fire": {
      return [
        ...blaze(spot, pal, 2.2, flash(age, 0.1) * 1.6, seed),
        prim("scorch", "ground", {
          ...lifted(spot, DECAL),
          w: 1.05,
          h: 1.05,
          color: pal.main,
          color2: pal.deep,
          seed,
          extra: fade(age, 0.4) * 1.3,
        }),
        ring(lifted(spot, GROUND), pal.main, 1.5, age, { seed }),
      ];
    }
    case "frost": {
      return [
        prim("frost", "ground", {
          ...lifted(spot, DECAL),
          w: 1.5 * outCubic(age * 3),
          h: 1.5 * outCubic(age * 3),
          color: VFX_COLORS.frostCover,
          color2: pal.main,
          seed,
          extra: fade(age, 0.5),
        }),
        star(mid, pal.spark, 2, age, 0.9, seed),
        glow(mid, pal.main, 1.6, flash(age, 0.06) * 0.6),
      ];
    }
    case "lightning": {
      return [
        strike(spot, pal, 4.6, age, 2.6, seed),
        star(mid, pal.spark, 2, age, 0.8, seed),
        ring(lifted(spot, GROUND), pal.main, 1.8, age, { seed }),
      ];
    }
    case "war": {
      return [
        ...blaze(spot, PALETTE.war, 1.9, bell(age) * 1.3, seed),
        sigil(
          spot,
          PALETTE.war.spark,
          1.4,
          outCubic(age * 3),
          fade(age, 0.6),
          age * 2,
          seed
        ),
        ring(lifted(spot, GROUND), PALETTE.war.spark, 1.5, age, { seed }),
      ];
    }
    case "shield": {
      return [
        prim("dome", "billboard", {
          ...mid,
          z: spot.z + 0.1,
          w: 1.35 * lerp(0.7, 1.05, outQuart(age * 3)),
          h: 1.55 * lerp(0.7, 1.05, outQuart(age * 3)),
          color: pal.main,
          intensity: flash(age, 0.12) * 1.2 + 0.2 * fade(age),
          age,
          seed,
          extra: 1.2,
        }),
        ring(lifted(spot, GROUND), pal.main, 1.9, age, { seed }),
      ];
    }
    case "earth":
    case "physical": {
      return [
        prim("quake", "ground", {
          ...lifted(spot, DECAL),
          w: 2.3,
          h: 2.3,
          rot: seed,
          color: pal.main,
          color2: pal.deep,
          intensity: fade(age, 0.55) * 1.8,
          seed,
          extra: outCubic(age * 4),
        }),
        prim("smoke", "billboard", {
          x: spot.x,
          y: 0.45,
          z: spot.z + 0.2,
          w: 1.9 * lerp(0.5, 1.3, outCubic(age * 2)),
          h: 1.1 * lerp(0.5, 1.4, outCubic(age * 2)),
          color: VFX_COLORS.pushDust,
          color2: VFX_COLORS.dustDeep,
          intensity: fade(age, 0.35) * 0.9,
          age,
          seed,
        }),
        star(mid, pal.main, 1.4, age, 0.6, seed),
        ring(lifted(spot, GROUND), pal.main, 1.4, age, { width: 0.1, seed }),
      ];
    }
    default: {
      // Holy light and the help of a Priest: a column of light and a seal.
      return [
        pillar(
          spot,
          pal.main,
          4.2,
          lerp(1.1, 0.6, outCubic(age * 2)),
          flash(age, 0.12) * 1.4,
          seed
        ),
        sigil(
          spot,
          pal.main,
          1.5,
          outCubic(age * 3),
          fade(age, 0.6) * 1.1,
          age * 1.5,
          seed
        ),
        ring(lifted(spot, GROUND), pal.spark, 1.5, age, { seed }),
      ];
    }
  }
};

const sweepFlight = (
  fx: SkillFx,
  t: number,
  f: number | null,
  pal: Palette
): Prim[] => {
  const [first] = fx.squares;
  const last = fx.squares.at(-1);
  if (!first || !last) {
    return [];
  }
  const life = SQUARE_LIFE * pace(fx);
  const squares = squareTimes(fx).flatMap((at, index) => {
    const age = (t - at) / life;
    const spot = fx.squares[index];
    return spot && age >= 0 && age < 1
      ? sweepSquare(fx, spot, pal, age, fx.seed + index * 3)
      : [];
  });
  const r = t / fx.reveal;
  const tear = clamp01((r - FLIGHT_START) / (IMPACT_AT - FLIGHT_START));
  const length = Math.abs(last.x - first.x) + 1.2;
  const seam =
    tear > 0
      ? [
          // A seam tears along the Lane, in the color of the power.
          prim("fissure", "ground", {
            x: (first.x + last.x) / 2,
            y: DECAL + 0.005,
            z: (first.z + last.z) / 2,
            w: length * fx.dir,
            h: 1.3,
            color: pal.main,
            color2: pal.deep,
            intensity: fade(clamp01(r - FLIGHT_START), 0.7) * 1.3,
            seed: fx.seed,
            extra: outCubic(tear * 1.1),
          }),
        ]
      : [];
  // An orb leaves the hand for the first Square.
  const launch =
    f !== null && f < 0.25
      ? missileFlight(fx, f / 0.25, pal, {
          to: lifted(first, 0.5),
          lift: 0.6,
          size: 0.7,
        })
      : [];
  return [...seam, ...squares, ...launch];
};

/** The arrows of a rain on each Square: 3, each with its own time. */
const RAIN_PER_SQUARE = 3;
const RAIN_FALL = 0.24;

const rainFlight = (
  fx: SkillFx,
  t: number,
  f: number | null,
  pal: Palette
): Prim[] => {
  const life = SQUARE_LIFE * pace(fx);
  const fall = RAIN_FALL * pace(fx);
  const volley =
    f !== null && f < 0.3
      ? [-1, 0, 1].map((side) => {
          const up = f / 0.3;
          const head = point(
            fx.hand.x + fx.dir * (0.3 + side * 0.15) * up,
            fx.hand.y + up * 4,
            fx.hand.z
          );
          return prim("spectral", "billboard", {
            ...head,
            w: 1,
            h: 0.28,
            rot: Math.PI / 2 - side * 0.25 * fx.dir,
            color: pal.main,
            color2: pal.deep,
            intensity: 1.4 * (1 - up * 0.5),
            seed: fx.seed + side,
          });
        })
      : [];
  const times = squareTimes(fx);
  const rain = fx.squares.flatMap((spot, index) =>
    Array.from({ length: RAIN_PER_SQUARE }, (_, k) => {
      const seed = fx.seed + index * 7 + k;
      const hit = (times[index] ?? 0) + hash(seed, 1, 2) * 0.12 * pace(fx);
      const land = point(
        spot.x + (hash(seed, 2, 3) - 0.5) * 0.6,
        0.12,
        spot.z + (hash(seed, 3, 4) - 0.5) * 0.5
      );
      const sky = point(land.x - fx.dir * 1.5, 4.6, land.z - 0.3);
      const { angle } = screenLine(sky, land);
      const falling = (t - (hit - fall)) / fall;
      if (falling >= 0 && falling < 1) {
        const head = along(sky, land, falling, 0);
        return [
          streak(
            along(sky, land, Math.max(0, falling - 0.35), 0),
            head,
            pal.main,
            0.22,
            0.9,
            seed
          ),
          prim("spectral", "billboard", {
            ...behind(head, angle, 0.15),
            w: 0.95,
            h: 0.26,
            rot: angle,
            color: pal.main,
            color2: pal.deep,
            intensity: 1.5,
            seed,
          }),
        ];
      }
      const age = (t - hit) / life;
      if (age < 0 || age >= 1) {
        return [];
      }
      // The arrow sticks in the ground and its light fades.
      return [
        prim("spectral", "billboard", {
          ...behind(point(land.x, 0.3, land.z), angle, 0.25),
          w: 0.95,
          h: 0.26,
          rot: angle,
          color: pal.main,
          color2: pal.deep,
          intensity: 1.2 * (1 - age),
          seed,
        }),
        star(point(land.x, 0.25, land.z), pal.spark, 1, age, 0.8, seed),
        ring(land, pal.main, 0.9, age, { seed }),
      ];
    }).flat()
  );
  return [...volley, ...rain];
};

const rushFlight = (fx: SkillFx, f: number, pal: Palette): Prim[] => {
  const charge = outCubic(f);
  const feet = lifted(fx.feet, 0);
  const front = along(feet, point(fx.to.x, 0, fx.to.z), charge, 0);
  const length = Math.abs(fx.to.x - fx.feet.x);
  return [
    prim("fissure", "ground", {
      x: (fx.feet.x + fx.to.x) / 2,
      y: DECAL,
      z: (fx.feet.z + fx.to.z) / 2,
      w: length * fx.dir,
      h: 1,
      rot: -Math.atan2(fx.to.z - fx.feet.z, length) * fx.dir,
      color: pal.main,
      color2: pal.deep,
      intensity: 1.3,
      seed: fx.seed,
      extra: charge,
    }),
    // A wall of dust at the front of the charge.
    prim("smoke", "billboard", {
      x: front.x,
      y: 0.4,
      z: front.z + 0.2,
      w: 1.8,
      h: 1,
      color: VFX_COLORS.pushDust,
      color2: VFX_COLORS.dustDeep,
      intensity: 0.85,
      seed: fx.seed,
    }),
    // The spirit of the Warrior rushes on, low to the ground.
    ...missile(
      point(front.x, 0.75, front.z),
      fx.dir === 1 ? 0 : Math.PI,
      PALETTE.war,
      1.3,
      2,
      fx.seed
    ),
  ];
};

const cleaveFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const swing = clamp01((f - 0.4) / 0.6);
  const blade =
    f < 0.45
      ? [
          // A crescent of force spins out from the hand.
          prim("slash", "billboard", {
            ...along(fx.hand, fx.to, f / 0.45, 0.5),
            w: 1.4,
            h: 1.4,
            rot: -t * 14 * fx.dir,
            color: pal.main,
            intensity: 1.6,
            age: 0.4,
            seed: fx.seed,
          }),
        ]
      : [];
  const sweep =
    swing > 0
      ? [
          prim("slash", "billboard", {
            ...fx.to,
            y: 0.95,
            z: fx.to.z + 0.5,
            w: (reach(fx) * 2 + 2.6) * fx.dir,
            h: reach(fx) * 2 + 2.6,
            rot: fx.dir === 1 ? -0.35 : 0.35,
            color: pal.main,
            intensity: 2,
            age: swing * 0.9,
            seed: fx.seed,
          }),
          prim("slash", "ground", {
            ...fx.to,
            y: DECAL,
            w: (reach(fx) * 2 + 2.2) * fx.dir,
            h: reach(fx) * 2 + 2.2,
            color: pal.main,
            intensity: 1.4,
            age: swing,
            seed: fx.seed + 1,
          }),
        ]
      : [];
  return [...blade, ...sweep];
};

const markFlight = (
  fx: SkillFx,
  f: number,
  pal: Palette,
  t: number
): Prim[] => {
  const lock = outCubic(f);
  return [
    prim("lock", "ground", {
      x: fx.to.x,
      y: DECAL,
      z: fx.to.z,
      w: lerp(3, 1.2, lock),
      h: lerp(3, 1.2, lock),
      rot: t * 2.5 * fx.dir,
      color: pal.main,
      intensity: 1.4,
      seed: fx.seed,
    }),
    prim("lock", "upright", {
      x: fx.to.x,
      y: fx.to.y + 0.35,
      z: fx.to.z + 0.35,
      w: lerp(2.2, 0.8, lock),
      h: lerp(2.2, 0.8, lock),
      rot: -t * 3,
      color: pal.main,
      intensity: 1.2 * flicker(fx.seed, t),
      seed: fx.seed + 1,
    }),
    // The line of sight from the caster.
    streak(fx.hand, fx.to, pal.main, 0.08, 0.6 * bell(f)),
  ];
};

/** The 3 motes of a blessing, on a helix from the hand to over the target. */
const blessingMotes = (fx: SkillFx, f: number): SkillPoint[] => {
  const top = point(fx.to.x, fx.to.y + 0.6, fx.to.z);
  return [0, 1, 2].map((index) => {
    const at = outCubic(clamp01(f / 0.75));
    const base = along(fx.hand, top, at, 0.9);
    const turn = at * Math.PI * 2 * 1.25 + (index * Math.PI * 2) / 3;
    const width = 0.4 * Math.sin(at * Math.PI);
    return point(
      base.x,
      base.y + Math.cos(turn) * width,
      base.z + Math.sin(turn) * width
    );
  });
};

const blessingFlight = (fx: SkillFx, f: number, pal: Palette): Prim[] => {
  const descend = clamp01((f - 0.55) / 0.45);
  const motes = f < 0.8 ? blessingMotes(fx, f) : [];
  const previous = f < 0.8 ? blessingMotes(fx, Math.max(0, f - 0.1)) : [];
  return [
    ...motes.flatMap((head, index) => {
      const tail = previous[index] ?? head;
      return [
        streak(tail, head, pal.main, 0.22, 1, fx.seed + index),
        prim("orb", "billboard", {
          ...head,
          z: head.z + 0.2,
          w: 0.4,
          h: 0.4,
          color: pal.main,
          intensity: 1.4,
          seed: fx.seed + index,
        }),
      ];
    }),
    // A halo comes down over the target.
    ...(descend > 0
      ? [
          prim("ring", "ground", {
            x: fx.to.x,
            y: lerp(2.6, 0.12, outCubic(descend)),
            z: fx.to.z,
            w: lerp(0.8, 1.3, descend),
            h: lerp(0.8, 1.3, descend),
            color: pal.spark,
            color2: pal.main,
            intensity: 1.8,
            age: 0.1,
            seed: fx.seed,
            extra: 0.12,
          }),
          pillar(fx.to, pal.main, 3.6, 0.9, descend * 0.8, fx.seed),
        ]
      : []),
  ];
};

/** The 3 drum beats of a war cry, as parts of its flight. */
const DRUMS = [0, 1 / 3, 2 / 3] as const;

const warcryFlight = (fx: SkillFx, f: number, pal: Palette): Prim[] => [
  ...warriorCharge(fx, 0.5, pal).map((each) => ({
    ...each,
    intensity: each.intensity * (1 - f * 0.5),
  })),
  ...DRUMS.flatMap((at, index) => {
    const age = (f - at) / 0.55;
    if (age < 0 || age >= 1) {
      return [];
    }
    const size = lerp(1.5, 18, outCubic(age));
    return [
      prim("ring", "ground", {
        x: fx.feet.x,
        y: GROUND,
        z: fx.feet.z,
        w: size,
        h: size,
        color: pal.spark,
        color2: pal.main,
        intensity: 1.5 * (1 - age),
        age: age * 0.6,
        seed: fx.seed + index,
        extra: 0.03,
      }),
      star(fx.hand, pal.spark, 2.6, age, 1.2, fx.seed + index),
    ];
  }),
];

/** The delivery at `f` of the flight. A sweep and a rain also play their Squares after it. */
const flightPrims = (fx: SkillFx, f: number, t: number): Prim[] => {
  const pal = PALETTE[fx.look.element];
  switch (fx.look.delivery) {
    case "arrow": {
      return arrowFlight(fx, f, pal, false);
    }
    case "spear": {
      return arrowFlight(fx, f, pal, true);
    }
    case "shield": {
      return shieldFlight(fx, f, pal, t);
    }
    case "missile": {
      return missileFlight(fx, f, pal);
    }
    case "shards": {
      return shardsFlight(fx, f, pal);
    }
    case "beam": {
      return beamFlight(fx, f, pal, t);
    }
    case "smite": {
      return smiteFlight(fx, f, pal, t);
    }
    case "skyfall": {
      return skyfallFlight(fx, f, pal, t);
    }
    case "meteor": {
      return meteorFlight(fx, f, pal, t);
    }
    case "blizzard": {
      return blizzardFlight(fx, f, pal);
    }
    case "storm": {
      return stormFlight(fx, f, pal);
    }
    case "rush": {
      return rushFlight(fx, f, pal);
    }
    case "cleave": {
      return cleaveFlight(fx, f, pal, t);
    }
    case "mark": {
      return markFlight(fx, f, pal, t);
    }
    case "blessing": {
      return blessingFlight(fx, f, pal);
    }
    case "warcry": {
      return warcryFlight(fx, f, pal);
    }
    default: {
      return [];
    }
  }
};

// ── the impact ─────────────────────────────────────────────────────────────

/** The deliveries that show their hits on each Square, so they have no impact of their own. */
const NO_IMPACT: ReadonlySet<string> = new Set(["sweep", "rain", "warcry"]);

/** The deliveries that hit an area: a smaller impact also plays on each Square. */
const AREA: ReadonlySet<string> = new Set([
  "missile",
  "shards",
  "meteor",
  "blizzard",
  "cleave",
  "beam",
  "storm",
]);

/** The impact of an element at `at` (the middle of the hit), `age` 0 to 1. */
const impactAt = (
  element: SkillElement,
  at: SkillPoint,
  age: number,
  k: number,
  seed: number
): Prim[] => {
  const pal = PALETTE[element];
  const feet = lifted(at, GROUND);
  const nova = (size: number, strength = 1) =>
    prim("nova", "billboard", {
      ...at,
      z: at.z + 0.35,
      w: size * k,
      h: size * k,
      color: pal.main,
      color2: pal.deep,
      intensity: strength,
      age,
      seed,
    });
  const shock = ring(feet, pal.main, 3.2 * k, age, { width: 0.1, seed });
  switch (element) {
    case "fire": {
      return [
        prim("scorch", "ground", {
          ...lifted(at, DECAL),
          w: 2.4 * k,
          h: 2.4 * k,
          color: pal.main,
          color2: pal.deep,
          seed,
          extra: fade(age, 0.4) * 1.3,
        }),
        ...blaze(at, pal, 2 * k, flash(age, 0.1) * 1.5, seed),
        nova(3.2),
        shock,
        glow(at, pal.main, 3.2 * k, flash(age, 0.04) * 0.45),
      ];
    }
    case "frost": {
      return [
        prim("frost", "ground", {
          ...lifted(at, DECAL),
          w: 1.9 * k * outCubic(age * 3),
          h: 1.9 * k * outCubic(age * 3),
          color: VFX_COLORS.frostCover,
          color2: pal.main,
          seed,
          extra: fade(age, 0.5) * 0.75,
        }),
        nova(2.2, 0.55),
        star(at, pal.spark, 2.4 * k, age, 0.8, seed),
        ring(feet, pal.main, 2.6 * k, age, { width: 0.08, seed }),
      ];
    }
    case "lightning": {
      return [
        strike(at, pal, 6, age, 3, seed),
        strike(at, pal, 5, age, 1.6, seed + 1),
        prim("quake", "ground", {
          ...lifted(at, DECAL),
          w: 2.4 * k,
          h: 2.4 * k,
          color: pal.main,
          color2: pal.deep,
          intensity: fade(age, 0.4) * 1.3,
          seed,
          extra: outCubic(age * 5),
        }),
        star(at, pal.spark, 3.2 * k, age, 1.3, seed),
        glow(at, pal.main, 2.6 * k, flash(age, 0.03) * 0.9),
        shock,
      ];
    }
    case "earth":
    case "physical": {
      return [
        prim("quake", "ground", {
          ...lifted(at, DECAL),
          w: 2.6 * k,
          h: 2.6 * k,
          rot: seed,
          color: PALETTE.earth.main,
          color2: PALETTE.earth.deep,
          intensity: fade(age, 0.45) * 1.3,
          seed,
          extra: outCubic(age * 4),
        }),
        star(at, pal.spark, 3 * k, age, 1.2, seed),
        ring(feet, VFX_COLORS.physicalRing, 3.4 * k, age, {
          width: 0.16,
          seed,
        }),
        glow(at, pal.main, 1.8 * k, flash(age, 0.04) * 0.6),
      ];
    }
    case "poison": {
      return [
        prim("miasma", "billboard", {
          ...at,
          z: at.z + 0.2,
          w: 2.4 * k * lerp(0.4, 1.1, outCubic(age * 2)),
          h: 2 * k * lerp(0.4, 1.1, outCubic(age * 2)),
          color: pal.main,
          color2: pal.deep,
          intensity: fade(age, 0.45) * 0.9,
          age,
          seed,
        }),
        nova(1.8, 0.7),
        shock,
      ];
    }
    case "blood": {
      return [
        prim("splat", "ground", {
          ...lifted(at, DECAL),
          w: 1.8 * k * outCubic(age * 3),
          h: 1.8 * k * outCubic(age * 3),
          color: pal.main,
          color2: pal.deep,
          intensity: 0.95,
          seed,
          extra: fade(age, 0.6),
        }),
        star(at, pal.main, 2.8 * k, age, 1.1, seed),
        shock,
      ];
    }
    case "shield": {
      return [
        prim("dome", "billboard", {
          ...at,
          z: at.z + 0.1,
          w: 1.6 * k,
          h: 1.8 * k,
          color: pal.main,
          intensity: flash(age, 0.06) * 1.4 + 0.2,
          age,
          seed,
          extra: 1.4,
        }),
        star(at, pal.spark, 2.6 * k, age, 1, seed),
        shock,
      ];
    }
    case "exposed": {
      return [
        prim("crack", "billboard", {
          ...at,
          z: at.z + 0.3,
          w: 1.3 * k,
          h: 1.5 * k,
          color: pal.main,
          intensity: flash(age, 0.1) * 2 + 0.2 * fade(age),
          age,
          seed,
        }),
        star(at, pal.main, 3 * k, age, 1.3, seed),
        shock,
      ];
    }
    case "wind":
    case "bramble":
    case "hunt": {
      return [
        star(at, pal.main, 2.8 * k, age, 1.2, seed),
        prim("vortex", "billboard", {
          ...at,
          z: at.z + 0.3,
          w: 2.4 * k * outCubic(age * 2),
          h: 2.4 * k * outCubic(age * 2),
          color: pal.main,
          color2: pal.deep,
          intensity: fade(age, 0.3) * 1.1,
          seed,
          extra: 1,
        }),
        ring(feet, pal.main, 2.4 * k, age, { seed }),
        ring(feet, pal.spark, 3.4 * k, clamp01(age * 1.3 - 0.1), {
          seed: seed + 1,
        }),
      ];
    }
    case "war": {
      return [
        ...blaze(at, pal, 1.8 * k, bell(age) * 1.2, seed),
        star(at, pal.spark, 2.6 * k, age, 1, seed),
        shock,
      ];
    }
    default: {
      // Holy damage and the help of a Priest: a column of light and a seal.
      return [
        pillar(
          at,
          pal.main,
          6,
          lerp(1.6, 0.7, outCubic(age * 2)) * k,
          flash(age, 0.08) * 1.7,
          seed
        ),
        sigil(
          at,
          pal.main,
          2.6 * k,
          outCubic(age * 2.5),
          fade(age, 0.6) * 1.2,
          age,
          seed
        ),
        star(at, pal.spark, 3 * k, age, 1.1, seed),
        shock,
      ];
    }
  }
};

const impactPrims = (fx: SkillFx, age: number): Prim[] => {
  if (NO_IMPACT.has(fx.look.delivery)) {
    return [];
  }
  const { element } = fx.look;
  const extra =
    AREA.has(fx.look.delivery) && fx.squares.length > 1
      ? fx.squares.flatMap((spot, index) =>
          impactAt(
            element,
            lifted(spot, fx.to.y),
            age,
            0.55,
            fx.seed + index + 1
          )
        )
      : [];
  const storm =
    fx.look.delivery === "storm"
      ? cloudOver(fx, PALETTE[element], SKILL_COLORS.stormDeep, 1 - age, 1)
      : [];
  return [...storm, ...impactAt(element, fx.to, age, 1.15, fx.seed), ...extra];
};

// ── all of it ──────────────────────────────────────────────────────────────

/** The prims of one cast at `time`. */
const castPrims = (
  fx: SkillFx,
  time: number,
  reducedMotion: boolean
): Prim[] => {
  const beats = beatsAt(fx, time);
  if (beats.t < 0 || beats.t >= fx.duration) {
    return [];
  }
  const pal = chargePalette(fx);
  const charge = CHARGES[fx.caster];
  if (reducedMotion) {
    // A still look: the charge seal at the caster and the impact at the target, which fade.
    const still = 1 - beats.t / fx.duration;
    return [
      ...charge(fx, 0.5, pal),
      ...(beats.impact === null ? [] : impactPrims(fx, 0.35)),
    ].map((each) => ({ ...each, intensity: each.intensity * still }));
  }
  const clouds =
    fx.look.delivery === "storm" && beats.r < IMPACT_AT
      ? cloudOver(
          fx,
          PALETTE[fx.look.element],
          SKILL_COLORS.stormDeep,
          outCubic(beats.r / 0.6),
          1
        )
      : [];
  const blizzard =
    fx.look.delivery === "blizzard" && beats.r < IMPACT_AT
      ? cloudOver(
          fx,
          PALETTE.frost,
          SKILL_COLORS.stormFrost,
          outCubic(beats.r / 0.6),
          0.9
        )
      : [];
  let delivery: Prim[] = [];
  if (fx.look.delivery === "sweep") {
    delivery = sweepFlight(fx, beats.t, beats.flight, PALETTE[fx.look.element]);
  } else if (fx.look.delivery === "rain") {
    delivery = rainFlight(fx, beats.t, beats.flight, PALETTE[fx.look.element]);
  } else if (beats.flight !== null) {
    delivery = flightPrims(fx, beats.flight, beats.t);
  }
  return [
    ...(beats.charge === null ? [] : charge(fx, beats.charge, pal)),
    ...clouds,
    ...blizzard,
    ...delivery,
    ...(beats.impact === null ? [] : impactPrims(fx, beats.impact)),
  ];
};

const castsOf = (fxs: readonly { readonly kind: string }[]): SkillFx[] =>
  fxs.filter((fx): fx is SkillFx => fx.kind === "skill");

/** The shader prims of all Skill Card casts at `time`. */
export const skillPrims = (
  fxs: readonly { readonly kind: string }[],
  time: number,
  reducedMotion = false
): Prim[] => castsOf(fxs).flatMap((fx) => castPrims(fx, time, reducedMotion));

// ── particles, trails, light and ice ───────────────────────────────────────

/** A particle burst that a cast starts at `at` seconds after its start. */
export interface SkillCue {
  readonly at: number;
  readonly recipe: SkillRecipe;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The color of a recipe that takes a tint. */
  readonly tint?: string;
  /** A camera shake, 0 to 1. */
  readonly shake?: number;
}

const cue = (
  at: number,
  recipe: SkillRecipe,
  spot: SkillPoint,
  options: { readonly tint?: string; readonly shake?: number } = {}
): SkillCue => ({ at, recipe, ...spot, ...options });

const chargeCues = (fx: SkillFx): SkillCue[] => {
  const pal = chargePalette(fx);
  const feet = lifted(fx.feet, 0.15);
  switch (fx.caster) {
    case "warrior": {
      return [
        cue(0, "skill:shockdust", feet, { shake: 0.15 }),
        cue(0, "skill:debris", feet),
        cue(0.05, "skill:embers", lifted(fx.feet, 0.4), { tint: pal.main }),
      ];
    }
    case "ranger": {
      return [
        cue(0, "skill:leaves", feet, { tint: PALETTE.bramble.spark }),
        cue(fx.reveal * 0.4, "skill:glint", fx.hand, { tint: pal.spark }),
      ];
    }
    case "priest": {
      return [
        cue(0, "skill:feathers", lifted(fx.feet, 3.2 * fx.scale)),
        cue(0, "skill:motes", feet, { tint: pal.main }),
      ];
    }
    default: {
      return [
        cue(0, "skill:converge", fx.hand, { tint: pal.main }),
        cue(0, "skill:runes", feet, { tint: pal.main }),
      ];
    }
  }
};

/** The particles of the impact of each element, and their camera shake. */
const BLAST: Readonly<
  Record<SkillElement, { readonly recipe: SkillRecipe; readonly shake: number }>
> = {
  physical: { recipe: "skill:blast-earth", shake: 0.3 },
  earth: { recipe: "skill:blast-earth", shake: 0.5 },
  fire: { recipe: "skill:blast-fire", shake: 0.45 },
  frost: { recipe: "skill:blast-frost", shake: 0.3 },
  lightning: { recipe: "skill:blast-lightning", shake: 0.4 },
  holy: { recipe: "skill:blast-holy", shake: 0.3 },
  poison: { recipe: "skill:blast-poison", shake: 0.1 },
  blood: { recipe: "skill:blast-blood", shake: 0.2 },
  bramble: { recipe: "skill:blast-nature", shake: 0.15 },
  wind: { recipe: "skill:blast-wind", shake: 0.15 },
  hunt: { recipe: "skill:blast-wind", shake: 0 },
  shield: { recipe: "skill:blast-light", shake: 0.15 },
  heal: { recipe: "skill:blast-light", shake: 0 },
  ward: { recipe: "skill:blast-light", shake: 0 },
  steadfast: { recipe: "skill:blast-light", shake: 0 },
  cleanse: { recipe: "skill:blast-light", shake: 0 },
  war: { recipe: "skill:blast-war", shake: 0.2 },
  exposed: { recipe: "skill:blast-light", shake: 0.1 },
};

/** The recipes that take a tint: their particles are white light. */
const TINTED: ReadonlySet<SkillRecipe> = new Set<SkillRecipe>([
  "skill:blast-light",
  "skill:blast-war",
]);

const blastCue = (
  fx: SkillFx,
  at: number,
  spot: SkillPoint,
  scale = 1
): SkillCue => {
  const blast = BLAST[fx.look.element];
  const shake = blast.shake * scale;
  return TINTED.has(blast.recipe)
    ? cue(at, blast.recipe, spot, {
        shake,
        tint: PALETTE[fx.look.element].main,
      })
    : cue(at, blast.recipe, spot, { shake });
};

const deliveryCues = (fx: SkillFx): SkillCue[] => {
  const launch = fx.reveal * FLIGHT_START;
  const flight = fx.reveal * (IMPACT_AT - FLIGHT_START);
  const pal = PALETTE[fx.look.element];
  switch (fx.look.delivery) {
    case "sweep":
    case "rain": {
      return squareTimes(fx).flatMap((at, index) => {
        const spot = fx.squares[index];
        return spot ? [blastCue(fx, at, lifted(spot, 0.5), 0.4)] : [];
      });
    }
    case "storm": {
      return STRIKES.map((at, index) =>
        cue(
          launch + flight * at,
          "skill:sparks",
          lifted(
            fx.squares[index % Math.max(fx.squares.length, 1)] ?? fx.to,
            0.3
          ),
          { tint: pal.main, shake: 0.15 }
        )
      );
    }
    case "blizzard": {
      return [cue(launch, "skill:snowfall", point(fx.to.x, 3.6, fx.to.z))];
    }
    case "warcry": {
      return DRUMS.map((at) =>
        cue(launch + flight * at, "skill:shockdust", lifted(fx.feet, 0.15), {
          shake: 0.2,
        })
      );
    }
    default: {
      return [cue(launch, "skill:glint", fx.hand, { tint: pal.main })];
    }
  }
};

/** The particle bursts of a cast, in time order. */
export const skillCues = (fx: SkillFx): SkillCue[] => {
  const impact = fx.reveal * IMPACT_AT;
  const area =
    AREA.has(fx.look.delivery) && fx.squares.length > 1 ? fx.squares : [];
  const impacts = NO_IMPACT.has(fx.look.delivery)
    ? []
    : [
        blastCue(fx, impact, fx.to),
        ...area.map((spot) => blastCue(fx, impact, lifted(spot, fx.to.y), 0)),
      ];
  return [...chargeCues(fx), ...deliveryCues(fx), ...impacts].toSorted(
    (a, b) => a.at - b.at
  );
};

/** The heads of the missiles of the casts now, for their spark trails. */
export const skillHeads = (
  fxs: readonly { readonly kind: string }[],
  time: number
): TrailHead[] =>
  castsOf(fxs).flatMap((fx): TrailHead[] => {
    const { flight } = beatsAt(fx, time);
    if (flight === null) {
      return [];
    }
    const pal = PALETTE[fx.look.element];
    const heads = flightPrims(fx, flight, time - fx.start).filter(
      (each) =>
        each.style === "missile" ||
        each.style === "orb" ||
        (each.style === "spectral" && each.intensity > 1.4)
    );
    return heads.slice(0, 3).map((each) => ({
      x: each.x,
      y: each.y,
      z: each.z,
      color: pal.spark,
      size: each.style === "missile" ? Math.min(each.h * 1.6, 2.4) : 0.8,
    }));
  });

/** The light strength of the impact of each element. */
const IMPACT_LIGHT: Partial<Readonly<Record<SkillElement, number>>> = {
  fire: 1.6,
  lightning: 1.8,
  holy: 1.4,
  frost: 1.1,
  earth: 0.8,
  war: 1,
};

/** The flash lights of the casts now: the charge, the head and the impact. */
export const skillFlashes = (
  fxs: readonly { readonly kind: string }[],
  time: number,
  reducedMotion = false
): Flash[] =>
  reducedMotion
    ? []
    : castsOf(fxs).flatMap((fx): Flash[] => {
        const beats = beatsAt(fx, time);
        const flashes: Flash[] = [];
        if (beats.charge !== null) {
          flashes.push({
            ...fx.hand,
            z: fx.hand.z + 0.4,
            color: chargePalette(fx).main,
            strength: 0.9 * bell(beats.charge),
          });
        }
        if (beats.impact !== null && !NO_IMPACT.has(fx.look.delivery)) {
          flashes.push({
            ...fx.to,
            y: fx.to.y + 0.4,
            z: fx.to.z + 0.6,
            color: PALETTE[fx.look.element].main,
            strength:
              (IMPACT_LIGHT[fx.look.element] ?? 0.8) *
              flash(beats.impact, 0.05),
          });
        }
        return flashes;
      });

/** Ice spikes that burst out of the ground at `at`, then sink back. */
const iceSpikes = (
  at: SkillGround,
  seed: number,
  age: number,
  scale: number
): Crystal[] =>
  Array.from({ length: 6 }, (_, index) => {
    const random = (k: number) => hash(seed, index + 120, k);
    const angle = (index / 6) * Math.PI * 2 + random(0);
    const radius = lerp(0.18, 0.5, random(1)) * scale;
    const rise = clamp01(age * 6);
    const grow =
      (1 + 2.9 * (rise - 1) ** 3 + 1.9 * (rise - 1) ** 2) *
      (age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1);
    return {
      x: at.x + Math.cos(angle) * radius,
      y: 0,
      z: at.z + Math.sin(angle) * radius * 0.8,
      yaw: angle,
      lean: lerp(0.25, 0.7, random(2)),
      width: lerp(0.12, 0.22, random(3)) * scale,
      height: lerp(0.6, 1.2, random(4)) * scale * Math.max(grow, 0),
      light: 1,
    };
  });

/** The ice crystals of the Frost casts now. */
export const skillCrystals = (
  fxs: readonly { readonly kind: string }[],
  time: number
): Crystal[] =>
  castsOf(fxs).flatMap((fx): Crystal[] => {
    if (fx.look.element !== "frost") {
      return [];
    }
    const t = time - fx.start;
    if (fx.look.delivery === "sweep") {
      const life = SQUARE_LIFE * pace(fx);
      return squareTimes(fx).flatMap((at, index) => {
        const age = (t - at) / life;
        const spot = fx.squares[index];
        return spot && age >= 0 && age < 1
          ? iceSpikes(spot, fx.seed + index, age, 1)
          : [];
      });
    }
    const { impact } = beatsAt(fx, time);
    if (impact === null) {
      return [];
    }
    const spots = fx.squares.length > 0 ? fx.squares : [fx.to];
    return spots.flatMap((spot, index) =>
      iceSpikes(spot, fx.seed + index, impact, index === 0 ? 1.2 : 0.9)
    );
  });
