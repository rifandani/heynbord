import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { PointLight } from "three";

import type { AttackFx, Fx } from "@/features/battle/scene/fx";
import { fxList } from "@/features/battle/scene/fx";
import { playback } from "@/features/battle/scene/playback";
import { useReducedMotion } from "@/features/battle/scene/reduced-motion";
import type { SkillFx } from "@/features/battle/scene/skill-cast";
import { loopStatuses } from "@/features/battle/scene/status-visuals";
import { unitAnchors } from "@/features/battle/scene/unit-anchors";
import {
  attackCues,
  attackHead,
  attackLook,
  cuePlace,
  cueTime,
} from "@/features/battle/scene/vfx/attack-prims";
import {
  makeCrystalMesh,
  writeCrystals,
} from "@/features/battle/scene/vfx/crystal-mesh";
import {
  burstCrystals,
  frozenCrystals,
  FrozenTracker,
} from "@/features/battle/scene/vfx/crystals";
import { flashesAt } from "@/features/battle/scene/vfx/flashes";
import {
  makePrimBatch,
  writePrimBatch,
} from "@/features/battle/scene/vfx/prim-batch";
import type { Flight, LoopUnit } from "@/features/battle/scene/vfx/prims";
import {
  fieldPrims,
  fxPrims,
  loopPrims,
} from "@/features/battle/scene/vfx/prims";
import type {
  TrailHead,
  WantedLoop,
} from "@/features/battle/scene/vfx/quarks-fx";
import { QuarksFx } from "@/features/battle/scene/vfx/quarks-fx";
import type { BurstRecipe } from "@/features/battle/scene/vfx/quarks-recipes";
import {
  skillCrystals,
  skillCues,
  skillFlashes,
  skillHeads,
  skillPrims,
} from "@/features/battle/scene/vfx/skill/prims";

/** The scene time of the effect shaders: one uniform that all of them share. */
const SHADER_TIME = { value: 0 };

/** The flash lights. They always exist, so a flash never compiles a shader. */
const LIGHTS = 3;

/** The light intensity of a flash of strength 1. */
const FLASH_INTENSITY = 9;

/** The most attacks with a particle trail at one time. */
const ATTACK_TRAILS = 2;

/** The most missiles of Skill Card casts with a particle trail at one time. */
const SKILL_TRAILS = 3;

/** Camera shake for the heavy bursts, 0 to 1. A Crit already shakes fully. */
const SHAKE_OF: Partial<Readonly<Record<BurstRecipe, number>>> = {
  "hit:lightning": 0.45,
  "hit:fire": 0.3,
  "hit:holy": 0.3,
  "hit:physical": 0.18,
  burn: 0.25,
  freeze: 0.3,
  paralyze: 0.35,
  grounded: 0.4,
  bleed: 0.15,
};

/** The units of the Board with their feet and their Status loops. */
const loopUnitsNow = (): LoopUnit[] => {
  const units = playback.session?.view.units ?? [];
  const found: LoopUnit[] = [];
  for (const unit of units) {
    const anchor = unitAnchors.get(unit.id);
    if (anchor) {
      found.push({
        id: unit.id,
        x: anchor.position.x,
        y: anchor.position.y,
        z: anchor.position.z,
        statuses: loopStatuses(unit),
      });
    }
  }
  return found;
};

/** The heads of the flying attacks and of the Skill Card missiles now, in fixed trail slots. */
const headsNow = (now: number): (Flight | null)[] => {
  const attacks: (Flight | null)[] = [];
  for (const fx of fxList) {
    const head =
      fx.kind === "attack" && attacks.length < ATTACK_TRAILS
        ? attackHead(fx, now)
        : null;
    if (head) {
      attacks.push(head);
    }
  }
  const skills: (Flight | null)[] = skillHeads(fxList, now).slice(
    0,
    SKILL_TRAILS
  );
  return [
    ...attacks,
    ...Array.from({ length: ATTACK_TRAILS - attacks.length }, () => null),
    ...skills,
    ...Array.from({ length: SKILL_TRAILS - skills.length }, () => null),
  ];
};

/** Plays the particle cues of a Skill Card cast that are due, each one once. */
const spawnSkillCues = (
  quarks: QuarksFx,
  fx: SkillFx,
  played: WeakMap<Fx, number>,
  time: number
) => {
  const cues = skillCues(fx);
  let next = played.get(fx) ?? 0;
  while (next < cues.length) {
    const each = cues[next];
    if (!each || time < fx.start + each.at) {
      break;
    }
    quarks.cue(each.recipe, each, each.tint);
    if (each.shake) {
      playback.shake = Math.max(playback.shake, each.shake);
    }
    next += 1;
  }
  played.set(fx, next);
};

/** Plays the particle cues of an attack that are due, each one once. */
const spawnAttackCues = (
  quarks: QuarksFx,
  fx: AttackFx,
  played: WeakMap<Fx, number>,
  time: number
) => {
  const cues = attackCues(fx);
  const look = attackLook(fx.damageType);
  let next = played.get(fx) ?? 0;
  while (next < cues.length) {
    const each = cues[next];
    if (!each || time < cueTime(fx, each)) {
      break;
    }
    quarks.burst(each.recipe, cuePlace(fx, each.where), look.light);
    if (each.shake > 0) {
      playback.shake = Math.max(playback.shake, each.shake);
    }
    next += 1;
  }
  played.set(fx, next);
};

/**
 * Starts the simulated particles of each effect that starts now: once for
 * each effect, when the scene time reaches its start.
 */
const spawnStarted = (
  quarks: QuarksFx,
  spawned: WeakSet<Fx>,
  cues: WeakMap<Fx, number>,
  time: number
) => {
  for (const fx of fxList) {
    if (fx.kind === "attack") {
      spawnAttackCues(quarks, fx, cues, time);
      continue;
    }
    if (fx.kind === "skill") {
      spawnSkillCues(quarks, fx, cues, time);
      continue;
    }
    if (spawned.has(fx) || fx.kind === "number" || fx.kind === "plate") {
      continue;
    }
    if (time < fx.start) {
      continue;
    }
    spawned.add(fx);
    if (fx.kind === "ring") {
      quarks.burst("ring", { x: fx.x, y: 0.1, z: fx.z }, fx.color);
      continue;
    }
    const at = { x: fx.x, y: fx.height, z: fx.z };
    quarks.burst(fx.burst, at);
    if (fx.scale > 1) {
      quarks.burst("crit", at);
    }
    const shake = SHAKE_OF[fx.burst];
    if (shake) {
      playback.shake = Math.max(playback.shake, shake * fx.scale);
    }
  }
};

/**
 * The Battle effects: procedural shader effects (flames, shock rings, domes,
 * lightning, rune circles, slashes), 3D ice crystals, simulated particles
 * (`three.quarks`) and flash lights that light the figures. All motion uses
 * the scene clock, so the QA pause and the speed ×2 apply.
 */
export const VfxLayer = () => {
  const reducedMotion = useReducedMotion();
  const additive = useMemo(() => makePrimBatch(false, SHADER_TIME), []);
  const alpha = useMemo(() => makePrimBatch(true, SHADER_TIME), []);
  const ice = useMemo(() => makePrimBatch(true, SHADER_TIME, true), []);
  const crystals = useMemo(() => makeCrystalMesh(SHADER_TIME), []);
  const quarks = useMemo(() => new QuarksFx(), []);
  const frozen = useMemo(() => new FrozenTracker(), []);
  const spawned = useRef(new WeakSet<Fx>());
  const cues = useRef(new WeakMap<Fx, number>());
  const last = useRef<number | null>(null);
  const lights = useRef<(PointLight | null)[]>([]);

  useEffect(
    () => () => {
      for (const batch of [additive, alpha, ice]) {
        batch.mesh.geometry.dispose();
        batch.mesh.material.dispose();
        batch.mesh.dispose();
      }
      crystals.mesh.geometry.dispose();
      crystals.mesh.material.dispose();
      crystals.mesh.dispose();
      quarks.dispose();
    },
    [additive, alpha, ice, crystals, quarks]
  );

  useFrame(() => {
    const now = playback.time;
    SHADER_TIME.value = now;
    const step = Math.min(Math.max(now - (last.current ?? now), 0), 0.1);
    last.current = now;
    const { session } = playback;
    const found = loopUnitsNow();
    if (reducedMotion) {
      frozen.clear();
    } else {
      const thaws = frozen.update(
        found.filter((unit) => unit.statuses.includes("freeze")),
        now
      );
      for (const thaw of thaws) {
        quarks.burst("thaw", { ...thaw.feet, y: thaw.feet.y + 0.45 });
        playback.shake = Math.max(playback.shake, 0.2);
      }
    }
    const units = found.map((unit) => ({
      ...unit,
      frozenFor: frozen.frozenFor(unit.id, now),
    }));
    const heads = headsNow(now);

    const prims = [
      ...(session
        ? fieldPrims(
            session.view.fieldEffects,
            session.view.lanes,
            now,
            reducedMotion
          )
        : []),
      ...loopPrims(units, now, reducedMotion),
      ...fxPrims(fxList, now, reducedMotion),
      ...skillPrims(fxList, now, reducedMotion),
    ];
    writePrimBatch(alpha, prims);
    writePrimBatch(ice, prims);
    writePrimBatch(additive, prims);

    writeCrystals(crystals, [
      ...units.flatMap((unit) =>
        unit.statuses.includes("freeze")
          ? frozenCrystals(
              unit.id,
              unit,
              reducedMotion ? 0 : now,
              unit.frozenFor
            )
          : []
      ),
      ...(reducedMotion
        ? []
        : [
            ...frozen.thawing(now),
            ...burstCrystals(fxList, now),
            ...skillCrystals(fxList, now),
          ]),
    ]);

    if (reducedMotion) {
      quarks.clear();
    } else {
      spawnStarted(quarks, spawned.current, cues.current, now);
      const wanted: WantedLoop[] = units.flatMap((unit) =>
        unit.statuses.map((status) => ({
          key: `${unit.id}:${status}`,
          status,
          at: { x: unit.x, y: unit.y + 0.55, z: unit.z + 0.15 },
        }))
      );
      quarks.syncLoops(wanted);
      quarks.syncTrails(heads.map((head): TrailHead | null => head));
    }
    quarks.update(step * (session?.speed ?? 1));

    const flashes = [
      ...flashesAt(fxList, now, LIGHTS, reducedMotion),
      ...skillFlashes(fxList, now, reducedMotion),
    ]
      .toSorted((a, b) => b.strength - a.strength)
      .slice(0, LIGHTS);
    for (const [index, light] of lights.current.entries()) {
      if (!light) {
        continue;
      }
      const flash = flashes[index];
      light.intensity = flash ? flash.strength * FLASH_INTENSITY : 0;
      if (flash) {
        light.position.set(flash.x, flash.y, flash.z);
        light.color.set(flash.color);
      }
    }
  });

  return (
    <group name="vfx">
      <primitive object={crystals.mesh} />
      <primitive object={ice.mesh} />
      <primitive object={alpha.mesh} />
      <primitive object={additive.mesh} />
      <primitive object={quarks.root} />
      {Array.from({ length: LIGHTS }, (_, index) => (
        <pointLight
          key={`flash-${index}`}
          ref={(node) => {
            lights.current[index] = node;
          }}
          intensity={0}
          distance={4.5}
          decay={1.6}
        />
      ))}
    </group>
  );
};
