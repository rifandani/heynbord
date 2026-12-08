import type {
  BattleEvent,
  ClassId,
  DamageType,
  SkillCardDefinition,
} from "@workspace/rules";
import { getCard, LANE_LENGTH } from "@workspace/rules";

import type { BattleView } from "@/features/battle/battle-view";
import { skillSquares } from "@/features/battle/cast";
import {
  HERO_FIGURE_Y,
  heroScale,
  heroX,
  heroZ,
  laneZ,
  squareX,
} from "@/features/battle/scene/layout";

/**
 * How the power of a Skill Card goes from the caster to its target.
 *
 * - `arrow`: a spectral arrow, flat and fast. `spear`: a heavier war spear.
 * - `shield`: a spinning shield of light.
 * - `missile`: an arcing magic missile (fire, frost). `shards`: a fan of 3.
 * - `beam`: a lightning beam from the hand; Arc Lightning jumps on.
 * - `smite`: a beam of light from a portal in the sky.
 * - `skyfall`: shot up, then plunges from the sky (Skybreaker).
 * - `meteor`: a meteor from the sky on an area. `blizzard`: a snow vortex.
 * - `storm`: storm clouds over the enemy Units, with strikes.
 * - `sweep`: a wave along the Squares of a Lane, in order.
 * - `rain`: a volley of arrows on the Squares of a Lane.
 * - `rush`: a charge that tears the ground to the target.
 * - `cleave`: a giant crescent over the area.
 * - `mark`: a target lock that closes on the target.
 * - `blessing`: a helix of light motes to a friendly Unit, and a halo.
 * - `warcry`: war drum pulses from the caster across the Board.
 */
export type SkillDelivery =
  | "arrow"
  | "spear"
  | "shield"
  | "missile"
  | "shards"
  | "beam"
  | "smite"
  | "skyfall"
  | "meteor"
  | "blizzard"
  | "storm"
  | "sweep"
  | "rain"
  | "rush"
  | "cleave"
  | "mark"
  | "blessing"
  | "warcry";

/** The palette and the impact of a cast: a Damage Type, a Status rider, or a kind of help. */
export type SkillElement =
  | DamageType
  | "earth"
  | "wind"
  | "bramble"
  | "blood"
  | "poison"
  | "shield"
  | "heal"
  | "ward"
  | "steadfast"
  | "cleanse"
  | "hunt"
  | "war"
  | "exposed";

export interface SkillLook {
  readonly delivery: SkillDelivery;
  readonly element: SkillElement;
}

/** A hit on one target: the delivery of the Damage Type. Physical is an arrow for a Ranger and a spear for the others. */
const single = (caster: ClassId, damageType: DamageType): SkillLook => {
  const delivery: Readonly<Record<DamageType, SkillDelivery>> = {
    physical: caster === "ranger" ? "arrow" : "spear",
    fire: "missile",
    frost: "missile",
    lightning: "beam",
    holy: "smite",
  };
  return { delivery: delivery[damageType], element: damageType };
};

/** A wave along a Lane. Physical damage tears the earth. */
const lane = (damageType: DamageType): SkillLook => ({
  delivery: "sweep",
  element: damageType === "physical" ? "earth" : damageType,
});

const area = (caster: ClassId, damageType: DamageType): SkillLook => {
  if (damageType === "frost") {
    return { delivery: "shards", element: "frost" };
  }
  if (damageType === "physical") {
    return { delivery: "cleave", element: "physical" };
  }
  return single(caster, damageType);
};

const look = (delivery: SkillDelivery, element: SkillElement): SkillLook => ({
  delivery,
  element,
});

type EffectType = SkillCardDefinition["effect"]["type"];
type EffectOf<Type extends EffectType> = Extract<
  SkillCardDefinition["effect"],
  { readonly type: Type }
>;

/** The look of each effect type. Each type has an entry, so a new type does not compile until it gets a look. */
type Looks = {
  readonly [Type in EffectType]: (
    effect: EffectOf<Type>,
    caster: ClassId
  ) => SkillLook;
};

const LOOKS = {
  damageUnit: (effect, caster) => single(caster, effect.damageType),
  damageHero: (effect, caster) => single(caster, effect.damageType),
  damageUnitHero: (effect, caster) => single(caster, effect.damageType),
  damageArc: (effect, caster) => single(caster, effect.damageType),
  damageLaneHeal: (effect, caster) => single(caster, effect.damageType),
  damageByAttack: (effect, caster) => single(caster, effect.damageType),
  damageKnockback: () => look("rush", "earth"),
  damagePush: () => look("arrow", "wind"),
  damageEntangle: () => look("arrow", "bramble"),
  damageBleed: () => look("arrow", "blood"),
  damagePoison: () => look("arrow", "poison"),
  damageGround: (effect) => look("skyfall", effect.damageType),
  damageArea: (effect, caster) => area(caster, effect.damageType),
  damageLane: (effect) => lane(effect.damageType),
  damageLaneEntangle: (effect) =>
    effect.damageType === "physical"
      ? look("rain", "bramble")
      : lane(effect.damageType),
  damageLaneBulwark: () => look("shield", "shield"),
  damageRandom: (effect) => look("storm", effect.damageType),
  fieldEffect: (effect) =>
    effect.damageType === "frost"
      ? look("blizzard", "frost")
      : look("meteor", effect.damageType),
  healUnit: () => look("blessing", "heal"),
  cleanseUnit: () => look("blessing", "cleanse"),
  wardUnit: () => look("blessing", "ward"),
  steadfastUnit: () => look("blessing", "steadfast"),
  unitAttackRange: () => look("blessing", "hunt"),
  healLane: () => look("sweep", "heal"),
  wardLane: () => look("sweep", "ward"),
  laneAttack: () => look("sweep", "war"),
  laneExtraAction: () => look("sweep", "war"),
  laneBulwark: () => look("sweep", "shield"),
  exposeUnit: () => look("mark", "exposed"),
  lowerCountdown: () => look("warcry", "war"),
} satisfies Looks;

/**
 * The look of a Skill Card, from its effect, its Damage Type and its Class.
 * A card does not get its own look, so a new card with a known effect needs
 * no new art (web ADR-0008).
 */
export const skillLook = (skill: SkillCardDefinition): SkillLook => {
  // SAFETY: `LOOKS[type]` takes the effect of that same type.
  const of = LOOKS[skill.effect.type] as (
    effect: SkillCardDefinition["effect"],
    caster: ClassId
  ) => SkillLook;
  return of(skill.effect, skill.class);
};

export interface SkillPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SkillGround {
  readonly x: number;
  readonly z: number;
}

/**
 * The signature effect of a Skill Card cast (`vfx/skill-prims.ts`): the
 * charge of the Class at the caster, the delivery, and the impact of the
 * element. It starts with the CardPlayed event and stays after it, over the
 * effect events. `start`, `reveal` and `duration` are in scene seconds.
 */
export interface SkillFx {
  readonly kind: "skill";
  readonly look: SkillLook;
  readonly caster: ClassId;
  /** 1 when the caster is the player (to +x), -1 for the enemy. */
  readonly dir: 1 | -1;
  /** The size of the caster Hero figure. */
  readonly scale: number;
  /** The feet of the caster Hero. */
  readonly feet: SkillGround;
  /** Where the power leaves the caster. */
  readonly hand: SkillPoint;
  /** The middle of the hit: a Unit, a Hero, the area, or the caster for no target. */
  readonly to: SkillPoint;
  /** The Squares that it hits, in order from the caster. A storm has the enemy Units. */
  readonly squares: readonly SkillGround[];
  readonly start: number;
  /** The time of the CardPlayed event. */
  readonly reveal: number;
  /** The full life, with the impact after the reveal. */
  readonly duration: number;
  readonly seed: number;
}

/** The impact starts at this progress of the reveal. */
export const IMPACT_AT = 0.9;

/** The impact of a cast lasts this long at speed ×1, in seconds. */
export const IMPACT_TIME = 1;

/** The height of the middle of a Unit figure. */
const UNIT_MID = 0.72;

type CardPlayed = Extract<BattleEvent, { readonly _tag: "CardPlayed" }>;

const ground = (
  square: {
    readonly lane: number;
    readonly position: number;
  },
  lanes: number
): SkillGround => ({
  x: squareX(square.position),
  z: laneZ(square.lane, lanes),
});

/** The middle of some places on the ground, or `null` for none. */
const middle = (points: readonly SkillGround[]): SkillGround | null =>
  points.length === 0
    ? null
    : {
        x: points.reduce((sum, each) => sum + each.x, 0) / points.length,
        z: points.reduce((sum, each) => sum + each.z, 0) / points.length,
      };

/**
 * The signature effect of a Skill Card cast, or `null` for a Creature Card.
 * `reveal` is the time of the CardPlayed event, in seconds at the current
 * speed; the impact after it is shorter at speed ×2.
 */
export const skillCastFx = (
  event: CardPlayed,
  before: BattleView,
  time: number,
  reveal: number,
  speed: number
): SkillFx | null => {
  const card = getCard(event.card.cardId);
  if (card.kind !== "skill") {
    return null;
  }
  const chosen = skillLook(card);
  const dir = event.side === "player" ? 1 : -1;
  const scale = heroScale(before, event.side);
  const feet = {
    x: heroX(event.side),
    z: heroZ(before, event.side, event.hero.hero),
  };
  const hand = {
    x: feet.x + dir * 0.45 * scale,
    y: (HERO_FIGURE_Y + 0.35) * scale,
    z: feet.z + 0.25,
  };
  const enemy = event.side === "player" ? "enemy" : "player";
  const squares =
    chosen.delivery === "storm"
      ? before.units
          .flatMap((unit) =>
            unit.owner === enemy ? [ground(unit, before.lanes)] : []
          )
          .slice(0, 8)
      : skillSquares(card, event.side, event.target, before.lanes).map(
          (square) => ground(square, before.lanes)
        );
  const { target } = event;
  let to: SkillPoint;
  if (target._tag === "Hero") {
    to = {
      x: heroX(target.side),
      y: HERO_FIGURE_Y * heroScale(before, target.side),
      z: heroZ(before, target.side, target.hero),
    };
  } else {
    // A storm with no enemy Unit rains on the middle of the enemy half.
    const fallback =
      chosen.delivery === "storm"
        ? {
            x: squareX(dir === 1 ? LANE_LENGTH - 3 : 2),
            z: 0,
          }
        : { x: feet.x, z: feet.z };
    const center = middle(squares) ?? fallback;
    to = {
      ...center,
      y: chosen.delivery === "warcry" ? 0 : UNIT_MID,
    };
  }
  return {
    kind: "skill",
    look: chosen,
    caster: card.class,
    dir,
    scale,
    feet,
    hand,
    to,
    squares,
    start: time,
    reveal,
    duration: reveal * IMPACT_AT + IMPACT_TIME / speed,
    seed: Math.round(time * 97 + to.x * 31 + to.z * 17) % 997,
  };
};
