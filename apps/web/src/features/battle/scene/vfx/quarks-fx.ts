import { AdditiveBlending, Group } from "three";
import type { ParticleSystem } from "three.quarks";
import { BatchedRenderer, ConstantColor, ConstantValue } from "three.quarks";

import type { Status } from "@/features/battle/scene/status-visuals";
import type { BurstRecipe } from "@/features/battle/scene/vfx/quarks-recipes";
import {
  BURST_RECIPES,
  EMIT_LIFT,
  LOOP_RECIPES,
  rgba,
  trailRecipe,
} from "@/features/battle/scene/vfx/quarks-recipes";
import type { SkillRecipe } from "@/features/battle/scene/vfx/skill/recipes";
import { SKILL_RECIPES } from "@/features/battle/scene/vfx/skill/recipes";

/** A group of particle systems that play together, from one recipe. */
interface Instance {
  readonly systems: readonly ParticleSystem[];
  /** The scene time of the last spawn, to reuse the oldest when the pool is full. */
  started: number;
  /** The scene time when it emits no more: `Infinity` for a loop that plays. */
  endsAt: number;
}

/** The most instances of one recipe. A new burst then takes the oldest. */
const PER_RECIPE = 8;

/** True when the systems emit no more and have no particles left. */
const idle = (instance: Instance, time: number): boolean =>
  time >= instance.endsAt &&
  instance.systems.every((each) => each.particleNum === 0);

/** One place on the Board, in world units. */
export interface At {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A Status loop on a Unit that must play now. */
export interface WantedLoop {
  readonly key: string;
  readonly status: Status;
  readonly at: At;
}

/** A projectile that flies now, and the color of its sparks. */
export interface TrailHead extends At {
  readonly color: string;
  readonly size: number;
}

/**
 * The simulated particles of the Battle (`three.quarks`): embers, smoke,
 * sparks, shards, snow, bubbles, blood and motes. Each recipe has a pool of
 * instances, so a Battle makes no new systems after its first hits. The layer
 * gives it the scene time step, so the QA pause stops it.
 */
export class QuarksFx {
  readonly root = new Group();
  private readonly renderer = new BatchedRenderer();
  private readonly pools = new Map<string, Instance[]>();
  private readonly loops = new Map<string, Instance>();
  private readonly trails: Instance[] = [];
  private time = 0;

  constructor() {
    this.root.name = "quarks-effects";
    this.root.add(this.renderer);
  }

  private make(systems: readonly ParticleSystem[]): Instance {
    for (const each of systems) {
      this.root.add(each.emitter);
      this.renderer.addSystem(each);
      each.endEmit();
    }
    return { systems, started: -1, endsAt: -1 };
  }

  private acquire(name: string, make: () => ParticleSystem[]): Instance {
    const pool = this.pools.get(name) ?? [];
    this.pools.set(name, pool);
    const free = pool.find((each) => idle(each, this.time));
    if (free) {
      return free;
    }
    if (pool.length < PER_RECIPE) {
      const made = this.make(make());
      pool.push(made);
      return made;
    }
    return pool.reduce((oldest, each) =>
      each.started < oldest.started ? each : oldest
    );
  }

  private static place(instance: Instance, at: At) {
    for (const each of instance.systems) {
      each.emitter.position.set(at.x, at.y + (EMIT_LIFT.get(each) ?? 0), at.z);
      each.emitter.updateMatrixWorld(true);
    }
  }

  /**
   * Plays a one-shot burst at `at`. `tint` replaces the start color of the
   * light (the additive systems); smoke, dust and debris keep their colors.
   */
  burst(recipe: BurstRecipe, at: At, tint?: string) {
    this.play(recipe, BURST_RECIPES[recipe], at, tint);
  }

  /** Plays a particle cue of a Skill Card cast (`skill/recipes.ts`) at `at`. */
  cue(recipe: SkillRecipe, at: At, tint?: string) {
    this.play(recipe, SKILL_RECIPES[recipe], at, tint);
  }

  private play(
    name: string,
    make: () => ParticleSystem[],
    at: At,
    tint?: string
  ) {
    const instance = this.acquire(name, make);
    QuarksFx.place(instance, at);
    instance.started = this.time;
    instance.endsAt =
      this.time + Math.max(...instance.systems.map((each) => each.duration));
    for (const each of instance.systems) {
      if (tint && each.material.blending === AdditiveBlending) {
        each.startColor = new ConstantColor(rgba(tint));
      }
      each.restart();
    }
  }

  /** Starts, moves and stops the Status loops, so they match `wanted`. */
  syncLoops(wanted: readonly WantedLoop[]) {
    const keys = new Set<string>();
    for (const loop of wanted) {
      keys.add(loop.key);
      let instance = this.loops.get(loop.key);
      if (!instance) {
        const recipe = LOOP_RECIPES[loop.status];
        if (recipe.length === 0) {
          continue;
        }
        instance = this.acquire(`loop:${loop.status}`, recipe);
        QuarksFx.place(instance, loop.at);
        for (const each of instance.systems) {
          each.restart();
        }
        instance.endsAt = Number.POSITIVE_INFINITY;
        this.loops.set(loop.key, instance);
      }
      QuarksFx.place(instance, loop.at);
    }
    for (const [key, instance] of this.loops) {
      if (!keys.has(key)) {
        for (const each of instance.systems) {
          each.endEmit();
        }
        instance.endsAt = this.time;
        this.loops.delete(key);
      }
    }
  }

  /** Moves the spark trail of each projectile with its head. */
  syncTrails(heads: readonly (TrailHead | null)[]) {
    for (const [index, head] of heads.entries()) {
      let instance = this.trails[index];
      if (!instance) {
        instance = this.make([trailRecipe()]);
        for (const each of instance.systems) {
          each.restart();
        }
        this.trails[index] = instance;
      }
      for (const each of instance.systems) {
        each.emissionOverTime = new ConstantValue(head ? 70 * head.size : 0);
        if (head) {
          each.startColor = new ConstantColor(rgba(head.color));
        }
      }
      if (head) {
        QuarksFx.place(instance, head);
      }
    }
  }

  /** Stops all loops and trails at once, for example when the Battle ends. */
  // fallow-ignore-next-line unused-class-member -- the effect layer calls it on its instance.
  clear() {
    this.syncLoops([]);
    this.syncTrails(this.trails.map(() => null));
  }

  // fallow-ignore-next-line unused-class-member -- the effect layer calls it on its instance.
  update(step: number) {
    this.time += step;
    this.renderer.update(step);
  }

  // fallow-ignore-next-line unused-class-member -- the effect layer calls it on its instance.
  dispose() {
    for (const pool of [...this.pools.values(), this.trails]) {
      for (const instance of pool) {
        for (const each of instance.systems) {
          each.dispose();
        }
      }
    }
    this.root.remove(this.renderer);
  }
}
