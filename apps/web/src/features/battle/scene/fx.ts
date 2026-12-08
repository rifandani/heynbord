import type { BattleEvent, DamageType } from "@workspace/rules";

import { FX_ANCHORS } from "@/core/components/game/tokens";
import type { BattleSpeed } from "@/features/battle/battle-timeline";
import { eventDuration, pushArrival } from "@/features/battle/battle-timeline";
import type { BattleView } from "@/features/battle/battle-view";
import { fliesNow } from "@/features/battle/battle-view";
import type { AttackTier } from "@/features/battle/scene/attack-tiers";
import { attackTier } from "@/features/battle/scene/attack-tiers";
import { fieldTiles } from "@/features/battle/scene/field-tiles";
import type {
  FxPresetKey,
  ImpactPresetKey,
} from "@/features/battle/scene/fx-presets";
import {
  CRIT_SCALE,
  FX_PRESETS,
  hitPreset,
  tickBurst,
} from "@/features/battle/scene/fx-presets";
import type { KeywordPlate } from "@/features/battle/scene/keyword-plates";
import { laneZ, squareX, worldOf } from "@/features/battle/scene/layout";
import type { BurstName } from "@/features/battle/scene/particles";
import { BURST_DURATION } from "@/features/battle/scene/particles";
import type { SkillFx } from "@/features/battle/scene/skill-cast";
import { skillCastFx } from "@/features/battle/scene/skill-cast";
import {
  CLEANSE_RING,
  RALLY_TINT,
  REBORN_TINT,
  SUMMON_RING,
} from "@/features/battle/tokens";

/** A short visual effect. `start` is in scene seconds. */
export type Fx =
  | {
      readonly kind: "number";
      readonly text: string;
      readonly damageType: DamageType | "heal" | "block" | "ward";
      readonly crit: boolean;
      readonly x: number;
      readonly z: number;
      readonly height: number;
      readonly start: number;
    }
  | {
      readonly kind: "ring";
      readonly color: string;
      readonly x: number;
      readonly z: number;
      readonly start: number;
    }
  | {
      /**
       * A particle burst when a Status starts or deals damage, when an
       * attack hits, when a Unit moves or is Pushed, is healed or gets
       * Bulwark, or when a Hero casts a Skill Card (web ADR-0008).
       */
      readonly kind: "particles";
      readonly burst: BurstName;
      /** 1, or larger for a Crit. */
      readonly scale: number;
      /** True for a Unit that goes to the left: the dust is mirrored. */
      readonly mirror?: boolean;
      readonly x: number;
      readonly z: number;
      readonly height: number;
      readonly start: number;
      /** In scene seconds. Speed ×2 halves it. */
      readonly duration: number;
    }
  | AttackFx
  | SkillFx
  | KeywordPlate;

/** A place on the Board: the feet of a figure, and its height. */
interface Spot3 {
  readonly x: number;
  readonly z: number;
  readonly height: number;
}

/**
 * The basic attack of a Unit, from the wind-up to the end of its impact
 * (`vfx/attack-prims.ts`). The Range of the attacker gives the tier, and its
 * Damage Type gives the colors. `start` and the times are in scene seconds.
 */
export interface AttackFx {
  readonly kind: "attack";
  readonly tier: AttackTier;
  readonly damageType: DamageType;
  /** 1 when the attacker faces right (the player), -1 when it faces left. */
  readonly dir: 1 | -1;
  readonly from: Spot3;
  readonly to: Spot3;
  readonly start: number;
  /** The time of the attack event. The impact happens inside it. */
  readonly event: number;
  /** The time that the impact stays after the event: the crater, the rings. */
  readonly linger: number;
  readonly seed: number;
}

/** The ring of a Rebirth: the pale Undead spirit light. */
const REBORN_RING = REBORN_TINT;

/** The ring of a bonus Attack (AttackGained, HeroicGained): the war gold of Rally. */
const RALLY_RING = RALLY_TINT;

/** Active effects. The playback driver adds them. The effects layer removes them when they end. */
export const fxList: Fx[] = [];

const FX_LIFETIME = { number: 1.1, ring: 0.7 } as const;

/** How long an effect plays, in scene seconds. */
export const fxLifetime = (fx: Fx): number => {
  if (fx.kind === "number" || fx.kind === "ring") {
    return FX_LIFETIME[fx.kind];
  }
  return fx.kind === "attack" ? fx.event + fx.linger : fx.duration;
};

type Spot = NonNullable<ReturnType<typeof worldOf>>;

/** A particle burst at the middle of a figure. `start` and `duration` are in scene seconds. */
const burstFx = (
  burst: BurstName,
  at: Spot,
  start: number,
  duration: number,
  scale = 1
): Fx => ({
  kind: "particles",
  burst,
  scale,
  ...at,
  height: at.height * 0.5,
  start,
  duration,
});

/** The life of a preset effect that does not change the time of its event, in scene seconds. */
const presetSeconds = (preset: FxPresetKey, speed: BattleSpeed): number =>
  FX_PRESETS[preset].time / 1000 / speed;

/** The heal or Bulwark impact on a Unit. */
const impactFx = (
  preset: ImpactPresetKey,
  at: Spot,
  start: number,
  speed: BattleSpeed
): Fx => burstFx(preset, at, start, presetSeconds(preset, speed));

/** The time of an event, in scene seconds. */
const eventSeconds = (
  event: BattleEvent,
  speed: BattleSpeed,
  before: BattleView
): number => eventDuration(event, speed, before) / 1000;

/** The impact of an attack stays this long after its event, at speed ×1. */
const ATTACK_LINGER = 0.55;

/**
 * The basic attack of a Unit: one effect from the wind-up at the attacker to
 * the impact at the target. Its look comes from the Range of the attacker
 * (`attack-tiers.ts`). It does not change the time of the event: the
 * timeline already gives the attack the time of its tier.
 */
const attackFx = (
  event: Extract<BattleEvent, { readonly _tag: "UnitAttacked" }>,
  before: BattleView,
  time: number,
  speed: BattleSpeed
): Fx[] => {
  const attacker = before.units.find((unit) => unit.id === event.unitId);
  const from = worldOf(before, { _tag: "Unit", unitId: event.unitId });
  const to = worldOf(before, event.target);
  if (!attacker || !from || !to) {
    return [];
  }
  return [
    {
      kind: "attack",
      tier: attackTier(event.ranged, attacker.range),
      damageType: attacker.damageType,
      dir: attacker.owner === "player" ? 1 : -1,
      from,
      to,
      start: time,
      event: eventSeconds(event, speed, before),
      linger: ATTACK_LINGER / speed,
      seed: Math.round(time * 997 + from.x * 31 + to.z * 17) % 9973,
    },
  ];
};

/**
 * The "−N" of a Ward starts on the Status Badge above the figure, a little to
 * the left, so it does not cover the damage number.
 */
const WARD_NUMBER = { height: 1.13, x: -0.32 } as const;

/**
 * A Ward that absorbed damage (GDD 4.7, step 8): a gold "−N" on its badge
 * and a short shield flash, at the same time as the hit.
 */
const wardFx = (
  event: Extract<BattleEvent, { readonly _tag: "DamageDealt" }>,
  at: Spot,
  time: number,
  speed: BattleSpeed
): Fx[] =>
  event.absorbed > 0
    ? [
        {
          kind: "number",
          text: `-${event.absorbed}`,
          damageType: "ward",
          crit: false,
          x: at.x + WARD_NUMBER.x,
          z: at.z,
          height: WARD_NUMBER.height,
          start: time,
        },
        burstFx("ward-hit", at, time, BURST_DURATION / speed),
      ]
    : [];

/**
 * The damage number and the hit on the target. A Burn or a Poison hit shows
 * the burst of its Status. A hit that the Ward absorbed fully shows no "0":
 * the Ward shows the damage.
 */
const damageFx = (
  event: Extract<BattleEvent, { readonly _tag: "DamageDealt" }>,
  before: BattleView,
  time: number,
  speed: BattleSpeed
): Fx[] => {
  const at = worldOf(before, event.target);
  if (!at) {
    return [];
  }
  const numbers: Fx[] =
    event.amount === 0 && event.absorbed > 0
      ? []
      : [
          {
            kind: "number",
            text: event.amount === 0 ? "0" : `-${event.amount}`,
            damageType: event.blocked ? "block" : event.damageType,
            crit: event.crit,
            ...at,
            start: time,
          },
        ];
  const tick = tickBurst(event);
  return [
    ...numbers,
    ...wardFx(event, at, time, speed),
    tick
      ? burstFx(tick, at, time, BURST_DURATION / speed)
      : burstFx(
          hitPreset(event),
          at,
          time,
          eventSeconds(event, speed, before),
          event.crit ? CRIT_SCALE : 1
        ),
  ];
};

/** The progress of a Movement or a push when the Unit has gone `distance` (0 to 1) of the way. */
const arrival = (
  event: Extract<
    BattleEvent,
    { readonly _tag: "UnitMoved" } | { readonly _tag: "UnitPushed" }
  >,
  distance: number
): number => (event._tag === "UnitMoved" ? distance : pushArrival(distance));

/** The height of the dust at the feet of a Unit. */
const FEET = 0.12;

/**
 * A dust puff at the feet of a Unit that moves or is Pushed, at each Square
 * that it goes to. Each puff starts when the Unit gets to its Square: a
 * Movement goes at a steady speed, and a push slows down at the end
 * (`battle-timeline.ts`). A Flying Unit makes no dust. The dust does not
 * change the time of the event.
 */
const dustPuffs = (
  event: Extract<
    BattleEvent,
    { readonly _tag: "UnitMoved" } | { readonly _tag: "UnitPushed" }
  >,
  before: BattleView,
  time: number,
  speed: BattleSpeed
): Fx[] => {
  const unit = before.units.find((candidate) => candidate.id === event.unitId);
  const squares = Math.abs(event.to - event.from);
  if (!unit || fliesNow(unit) || squares === 0) {
    return [];
  }
  const preset = event._tag === "UnitMoved" ? "move" : "push";
  const step = Math.sign(event.to - event.from);
  const seconds = eventSeconds(event, speed, before);
  return Array.from({ length: squares }, (_, index) => ({
    kind: "particles",
    burst: preset,
    scale: 1,
    mirror: step < 0,
    x: squareX(event.from + step * (index + 1)),
    z: laneZ(event.lane, before.lanes),
    height: FEET,
    start: time + seconds * arrival(event, (index + 1) / squares),
    duration: presetSeconds(preset, speed),
  }));
};

/** A ring on the Square of each Field Effect of `fieldIds`, in the color of its Damage Type. */
const fieldRings = (
  view: BattleView,
  fieldIds: readonly number[],
  time: number
): Fx[] => {
  const ids = new Set(fieldIds);
  return fieldTiles(
    view.fieldEffects.filter((field) => ids.has(field.id)),
    view.lanes
  ).map((tile) => ({
    kind: "ring",
    color: tile.color,
    x: tile.x,
    z: tile.z,
    start: time,
  }));
};

/**
 * The effects of a Field Effect (GDD 4.8) and of a Paralyzed action: rings
 * on the area when it is placed and when it strikes, and cyan sparks on a
 * Paralyzed Unit when it does not attack.
 */
const fieldAndParalyzeFx = (
  event: BattleEvent,
  before: BattleView,
  after: BattleView,
  time: number,
  speed: BattleSpeed
): Fx[] => {
  switch (event._tag) {
    case "FieldEffectPlaced": {
      return fieldRings(
        after,
        event.fields.map((field) => field.id),
        time
      );
    }
    case "FieldEffectStruck": {
      return fieldRings(before, [event.fieldId], time);
    }
    case "AttackSkipped": {
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at ? [burstFx("paralyze", at, time, BURST_DURATION / speed)] : [];
    }
    default: {
      return [];
    }
  }
};

/**
 * The light on a Unit when it holds or comes back: Steadfast that holds it at
 * 1 HP, a Cleanse that ends its Debuffs, or a Rebirth.
 */
const unitLightFx = (
  event: BattleEvent,
  before: BattleView,
  after: BattleView,
  time: number,
  speed: BattleSpeed
): Fx[] => {
  switch (event._tag) {
    case "SteadfastHeld": {
      // The Unit stays at 1 HP: the gold seal of Steadfast flashes again,
      // and a gold ring goes out. The badge then loses its anchor.
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at
        ? [
            {
              kind: "ring",
              color: FX_ANCHORS.iconSteadfast,
              x: at.x,
              z: at.z,
              start: time,
            },
            burstFx("steadfast", at, time, BURST_DURATION / speed),
          ]
        : [];
    }
    case "DebuffsRemoved":
    case "SoulHarvestGained": {
      // Soul Harvest uses the war gold of Rally; a Cleanse uses a clean white light.
      const color =
        event._tag === "SoulHarvestGained" ? RALLY_RING : CLEANSE_RING;
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at ? [{ kind: "ring", color, x: at.x, z: at.z, start: time }] : [];
    }
    case "UnitReborn": {
      // A pale ring and the heal light when the Unit gets up again.
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at
        ? [
            { kind: "ring", color: REBORN_RING, x: at.x, z: at.z, start: time },
            impactFx(
              "heal",
              at,
              time + eventSeconds(event, speed, before) / 2,
              speed
            ),
          ]
        : [];
    }
    default: {
      return fieldAndParalyzeFx(event, before, after, time, speed);
    }
  }
};

/**
 * The effects that start with an event. `before` is the view before it,
 * `after` the view after it. Speed ×2 halves the effect times.
 */
export const fxForEvent = (
  event: BattleEvent,
  before: BattleView,
  after: BattleView,
  time: number,
  speed: BattleSpeed
): Fx[] => {
  switch (event._tag) {
    case "UnitAttacked": {
      return attackFx(event, before, time, speed);
    }
    case "UnitMoved":
    case "UnitPushed": {
      return dustPuffs(event, before, time, speed);
    }
    case "DamageDealt": {
      return damageFx(event, before, time, speed);
    }
    case "StatusApplied": {
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at
        ? [burstFx(event.status, at, time, BURST_DURATION / speed)]
        : [];
    }
    case "UnitHealed": {
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at && event.amount > 0
        ? [
            {
              kind: "number",
              text: `+${event.amount}`,
              damageType: "heal",
              crit: false,
              ...at,
              start: time,
            },
            impactFx("heal", at, time, speed),
          ]
        : [];
    }
    case "UnitSummoned":
    case "TokenSummoned": {
      return [
        {
          kind: "ring",
          color:
            event.unit.owner === "player"
              ? SUMMON_RING.player
              : SUMMON_RING.enemy,
          x: squareX(event.unit.position),
          z: laneZ(event.unit.lane, after.lanes),
          start: time,
        },
      ];
    }
    case "CardPlayed": {
      // A Skill Card cast: the charge of the Class, the delivery and the
      // impact of its element (`skill-cast.ts`).
      const cast = skillCastFx(
        event,
        before,
        time,
        eventSeconds(event, speed, before),
        speed
      );
      return cast ? [cast] : [];
    }
    case "BulwarkGained": {
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at ? [impactFx("bulwark", at, time, speed)] : [];
    }
    case "AttackGained":
    case "HeroicGained": {
      // Call to Arms and Heroic: a ring of the war gold of Rally. The Attack
      // number at the feet shows the new value.
      const at = worldOf(after, { _tag: "Unit", unitId: event.unitId });
      return at
        ? [{ kind: "ring", color: RALLY_RING, x: at.x, z: at.z, start: time }]
        : [];
    }
    default: {
      return unitLightFx(event, before, after, time, speed);
    }
  }
};

type FxOf<Kind extends Fx["kind"]> = Extract<Fx, { readonly kind: Kind }>;

const ofKind = <Kind extends Fx["kind"]>(
  fxs: readonly Fx[],
  kind: Kind,
  size: number
): FxOf<Kind>[] =>
  fxs.filter((fx): fx is FxOf<Kind> => fx.kind === kind).slice(0, size);

/**
 * The effects that get an object from each pool, oldest first. A pool holds
 * `size` effects of one kind. Newer effects wait until older ones end.
 */
export const fxByKind = (fxs: readonly Fx[], size: number) => ({
  number: ofKind(fxs, "number", size),
  ring: ofKind(fxs, "ring", size),
});
