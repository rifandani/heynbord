import type { Fx } from "@/features/battle/scene/fx";
import { fxLifetime } from "@/features/battle/scene/fx";
import { hash } from "@/features/battle/scene/particles";
import { burstSeed } from "@/features/battle/scene/vfx/prims";

/**
 * One 3D ice crystal: a six-sided spike with its base at `x`, `y`, `z`. The
 * scene draws all crystals in one instanced mesh (`crystal-mesh.ts`).
 */
export interface Crystal {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The turn around the vertical axis, in radians. */
  readonly yaw: number;
  /** The lean away from the vertical, in radians, to the side of `yaw`. */
  readonly lean: number;
  readonly width: number;
  readonly height: number;
  /** 0 to 1: the strength of the inner light and the opacity. */
  readonly light: number;
  /** A fixed random number for the look of the ice inside. */
  readonly seed?: number;
}

const clamp01 = (value: number): number => Math.min(Math.max(value, 0), 1);
const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

/** Out with an overshoot: the crystal grows past its size and settles. */
const outBack = (t: number): number => {
  const c = 1.9;
  const x = clamp01(t) - 1;
  return 1 + (c + 1) * x ** 3 + c * x ** 2;
};

/** The feet of a Unit, in world units. */
interface Feet {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** How long the ice takes to shatter when a Unit is no longer Frozen, in seconds. */
export const THAW_TIME = 0.8;

/** The large crystals of the cluster and the small ones round its edge. */
const MAIN = 9;
const SATELLITES = 10;

/**
 * The cluster of a Frozen Unit at full size, with the time when each crystal
 * starts to grow. The tall crystals stand behind the figure and the short
 * ones in front of it (+z is to the camera), so the figure stays readable but
 * looks trapped in the ice.
 */
const frozenLayout = (
  unitId: number,
  feet: Feet
): { readonly crystal: Crystal; readonly delay: number }[] => {
  const seed = unitId * 31 + 5;
  const main = Array.from({ length: MAIN }, (_, index) => {
    const random = (k: number) => hash(seed, index, k);
    const angle = (index / MAIN) * Math.PI * 2 + (random(0) - 0.5) * 0.5;
    // 0 at the back of the figure, 1 at the front.
    const front = (Math.sin(angle) + 1) / 2;
    const radius = lerp(0.14, 0.27, random(1));
    return {
      crystal: {
        x: feet.x + Math.cos(angle) * radius,
        y: feet.y,
        z: feet.z + Math.sin(angle) * radius * 0.8,
        yaw: angle,
        lean: lerp(0.1, 0.32, random(2)) + front * 0.35,
        width: lerp(0.2, 0.32, random(3)) * lerp(1.1, 0.75, front),
        height: lerp(1.35, 0.32, front ** 0.85) * lerp(0.82, 1.15, random(4)),
        light: 1,
        seed: random(5) * 10,
      },
      delay: index * 0.035,
    };
  });
  const satellites = Array.from({ length: SATELLITES }, (_, index) => {
    const random = (k: number) => hash(seed, index + 20, k);
    const angle = (index / SATELLITES) * Math.PI * 2 + random(0) * 0.6;
    const radius = lerp(0.33, 0.47, random(1));
    return {
      crystal: {
        x: feet.x + Math.cos(angle) * radius,
        y: feet.y,
        z: feet.z + Math.sin(angle) * radius * 0.8,
        yaw: angle,
        lean: lerp(0.65, 1.1, random(2)),
        width: lerp(0.07, 0.13, random(3)),
        height: lerp(0.13, 0.34, random(4)),
        light: 1,
        seed: random(5) * 10,
      },
      delay: 0.12 + random(6) * 0.22,
    };
  });
  return [...main, ...satellites];
};

/**
 * The crystals that hold a Frozen Unit: a cluster of ice round its feet that
 * erupts in a fast stagger (`since` is the time since the Unit became
 * Frozen), then breathes with a slow inner light.
 */
export const frozenCrystals = (
  unitId: number,
  feet: Feet,
  time: number,
  since = Number.POSITIVE_INFINITY
): Crystal[] =>
  frozenLayout(unitId, feet).map(({ crystal, delay }, index) => {
    const grow = outBack(clamp01((since - delay) / 0.3));
    const shimmer = 0.78 + 0.22 * Math.sin(time * 1.6 + index * 1.7 + unitId);
    return {
      ...crystal,
      width: crystal.width * lerp(0.35, 1, clamp01(grow)),
      height: crystal.height * Math.max(grow, 0),
      light: shimmer,
    };
  });

/**
 * The ice of a Unit that is no longer Frozen, at `age` (0 to 1 over
 * `THAW_TIME`): it trembles and flares, then breaks, and the pieces fly out,
 * turn, fall and fade.
 */
export const thawCrystals = (
  unitId: number,
  feet: Feet,
  age: number
): Crystal[] => {
  const crack = 0.14;
  return frozenLayout(unitId, feet).map(({ crystal }, index) => {
    const random = (k: number) => hash(unitId * 17 + 3, index + 60, k);
    if (age < crack) {
      const shake = Math.sin(age * 380 + index * 2.1) * 0.012;
      return {
        ...crystal,
        x: crystal.x + shake,
        z: crystal.z - shake,
        light: 1,
      };
    }
    const fly = (age - crack) / (1 - crack);
    const angle = crystal.yaw + (random(0) - 0.5) * 0.8;
    const speed = lerp(0.6, 1.5, random(1));
    const out = (1 - (1 - fly) ** 2) * speed;
    const up = lerp(0.6, 1.4, random(2));
    const piece = lerp(0.4, 0.65, random(3));
    return {
      ...crystal,
      x: crystal.x + Math.cos(angle) * out * 0.7,
      y: Math.max(
        0.02,
        feet.y + crystal.height * 0.3 + (up * fly - 2.4 * fly * fly) * 0.6
      ),
      z: crystal.z + Math.sin(angle) * out * 0.5,
      yaw: crystal.yaw + fly * lerp(3, 8, random(4)),
      lean: crystal.lean + fly * lerp(2, 6, random(5)),
      width: crystal.width * lerp(0.9, 0.5, fly),
      height: crystal.height * piece * (1 - fly * 0.5),
      light: (1 - fly) ** 1.5,
    };
  });
};

/**
 * Shards that fly out of a Freeze or a Frost hit, turn, and fall. `y` is the
 * middle of the figure.
 */
const shards = (
  at: { readonly x: number; readonly y: number; readonly z: number },
  seed: number,
  age: number,
  count: number,
  scale: number
): Crystal[] =>
  Array.from({ length: count }, (_, index) => {
    const random = (k: number) => hash(seed, index + 40, k);
    const angle = random(0) * Math.PI * 2;
    const speed = lerp(0.9, 1.9, random(1)) * scale;
    const travel = 1 - (1 - age) ** 2;
    const size = lerp(0.05, 0.11, random(2)) * scale * (1 - age * 0.6);
    return {
      x: at.x + Math.cos(angle) * speed * travel * 0.8,
      y: Math.max(
        0.02,
        at.y + (lerp(0.4, 1.4, random(3)) * travel - 2.2 * age * age) * 0.6
      ),
      z: at.z + Math.sin(angle) * speed * travel * 0.5 + 0.2,
      yaw: angle + age * lerp(4, 9, random(4)),
      lean: age * lerp(3, 7, random(5)),
      width: size,
      height: size * 2.6,
      light: 1 - age * age,
    };
  });

/** Spikes that burst out of the ground at a Frost hit, then sink back. */
const spikes = (
  at: { readonly x: number; readonly z: number },
  seed: number,
  age: number,
  scale: number
): Crystal[] =>
  Array.from({ length: 5 }, (_, index) => {
    const random = (k: number) => hash(seed, index + 80, k);
    const angle = (index / 5) * Math.PI * 2 + random(0);
    const radius = lerp(0.2, 0.42, random(1)) * scale;
    const grow = outBack(age * 5) * (age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1);
    return {
      x: at.x + Math.cos(angle) * radius,
      y: 0,
      z: at.z + Math.sin(angle) * radius * 0.8,
      yaw: angle,
      lean: lerp(0.3, 0.75, random(2)),
      width: lerp(0.1, 0.18, random(3)) * scale,
      height: lerp(0.5, 0.95, random(4)) * scale * Math.max(grow, 0),
      light: 1,
    };
  });

/** The crystals of the effects list at `time`: the Freeze and Frost bursts. */
export const burstCrystals = (fxs: readonly Fx[], time: number): Crystal[] =>
  fxs.flatMap((fx): Crystal[] => {
    if (fx.kind !== "particles") {
      return [];
    }
    if (fx.burst !== "freeze" && fx.burst !== "hit:frost") {
      return [];
    }
    const age = (time - fx.start) / fxLifetime(fx);
    if (age < 0 || age >= 1) {
      return [];
    }
    const seed = burstSeed(fx.start, fx.x, fx.z);
    const at = { x: fx.x, y: fx.height, z: fx.z };
    return fx.burst === "freeze"
      ? shards(at, seed, age, 12, fx.scale)
      : [
          ...spikes(at, seed, age, fx.scale),
          ...shards(at, seed, age, 8, fx.scale),
        ];
  });

/** The ice of a Unit that shatters now. */
export interface Thaw {
  readonly id: number;
  readonly feet: Feet;
  /** The scene time when it started to shatter. */
  readonly at: number;
}

/**
 * Follows the Frozen Units from frame to frame: the time when each one
 * became Frozen, so its ice can erupt, and the ice that shatters when a Unit
 * is no longer Frozen (it thaws, or it is defeated while Frozen).
 */
export class FrozenTracker {
  private readonly since = new Map<number, number>();
  private readonly feet = new Map<number, Feet>();
  private thaws: Thaw[] = [];

  /** Updates for the Frozen Units now. Returns the thaws that start now. */
  update(
    frozen: readonly (Feet & { readonly id: number })[],
    now: number
  ): Thaw[] {
    const ids = new Set<number>();
    for (const unit of frozen) {
      ids.add(unit.id);
      const since = this.since.get(unit.id);
      if (since === undefined || since > now) {
        this.since.set(unit.id, now);
      }
      this.feet.set(unit.id, { x: unit.x, y: unit.y, z: unit.z });
    }
    const started: Thaw[] = [];
    for (const [id, since] of this.since) {
      if (ids.has(id)) {
        continue;
      }
      const feet = this.feet.get(id);
      this.since.delete(id);
      this.feet.delete(id);
      if (feet && now >= since) {
        started.push({ id, feet, at: now });
      }
    }
    this.thaws = [...this.thaws, ...started].filter(
      (thaw) => now >= thaw.at && now - thaw.at < THAW_TIME
    );
    return started;
  }

  /** The scene seconds since the Unit became Frozen. */
  frozenFor(id: number, now: number): number {
    const since = this.since.get(id);
    return since === undefined ? Number.POSITIVE_INFINITY : now - since;
  }

  /** The crystals of the ice that shatters now. */
  thawing(now: number): Crystal[] {
    return this.thaws.flatMap((thaw) =>
      thawCrystals(thaw.id, thaw.feet, (now - thaw.at) / THAW_TIME)
    );
  }

  clear() {
    this.since.clear();
    this.feet.clear();
    this.thaws = [];
  }
}
