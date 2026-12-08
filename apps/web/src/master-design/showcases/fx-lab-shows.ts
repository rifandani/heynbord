/* oxlint-disable anti-slop/no-chained-type-assertions -- the keys of ATTACKS are its own literal keys. */
import { CARDS } from "@workspace/rules";

import type { AttackTier } from "@/features/battle/scene/attack-tiers";
import type { BurstName } from "@/features/battle/scene/particles";

// This module has no Three.js: the catalog reads the choices before the lab
// stage chunk loads.

/** The basic attacks of each Range tier, with the Range of each. */
export const ATTACKS = {
  "attack:melee": { tier: "melee", range: 1 },
  "attack:thrown": { tier: "thrown", range: 2 },
  "attack:arrow": { tier: "arrow", range: 3 },
  "attack:lance": { tier: "lance", range: 4 },
  "attack:meteor": { tier: "meteor", range: 5 },
} as const satisfies Readonly<
  Record<string, { readonly tier: AttackTier; readonly range: number }>
>;

export type AttackShow = keyof typeof ATTACKS;

/** The id of a Skill Card: its cast plays in turn. */
export type SkillShow = `skill:${string}`;

export type Show = BurstName | AttackShow | SkillShow;

/** Every Skill Card, in the order of the content. */
export const SKILL_SHOWS: readonly SkillShow[] = CARDS.flatMap((card) =>
  card.kind === "skill" ? [`skill:${card.id}` as const] : []
);

export const isSkill = (show: Show): show is SkillShow =>
  show.startsWith("skill:");

export const isAttack = (show: Show): show is AttackShow => show in ATTACKS;

/** Every attack and burst, in the order of the autoplay. */
export const SHOWS: readonly Show[] = [
  // SAFETY: the keys of ATTACKS are its own literal keys.
  ...(Object.keys(ATTACKS) as AttackShow[]),
  "hit:physical",
  "hit:fire",
  "hit:frost",
  "hit:holy",
  "hit:lightning",
  "hit:blocked",
  "burn",
  "freeze",
  "paralyze",
  "poison",
  "entangle",
  "bleed",
  "ward",
  "ward-hit",
  "steadfast",
  "exposed",
  "grounded",
  "hobble",
  "burn-tick",
  "poison-tick",
  "heal",
  "bulwark",
  "push",
  ...SKILL_SHOWS,
];

/** The autoplay of every show: the default choice of the lab. */
export const ALL_SHOWS = "all";

/** The autoplay of every Skill Card cast. */
export const ALL_SKILLS = "skills";

/** One choice of the lab: an autoplay, or one show on a loop. */
export type FxLabChoice = typeof ALL_SHOWS | typeof ALL_SKILLS | Show;

interface FxLabOption {
  readonly id: FxLabChoice;
  readonly name: string;
}

/** The choices of the lab dropdown, in groups. */
export const FX_LAB_GROUPS: readonly {
  readonly name: string;
  readonly options: readonly FxLabOption[];
}[] = [
  {
    name: "Autoplay",
    options: [
      { id: ALL_SHOWS, name: "All effects in turn" },
      { id: ALL_SKILLS, name: "All Skill Card casts in turn" },
    ],
  },
  {
    name: "Attacks",
    options: SHOWS.flatMap((id) => (isAttack(id) ? [{ id, name: id }] : [])),
  },
  {
    name: "Bursts",
    options: SHOWS.flatMap((id) =>
      isAttack(id) || isSkill(id) ? [] : [{ id, name: id }]
    ),
  },
  {
    name: "Skill Card casts",
    options: SKILL_SHOWS.map((id) => ({ id, name: id })),
  },
];

export const isFxLabChoice = (key: unknown): key is FxLabChoice =>
  key === ALL_SHOWS || key === ALL_SKILLS || SHOWS.some((show) => show === key);

/** The shows that a choice plays in turn. One show plays on a loop. */
export const choiceShows = (choice: FxLabChoice): readonly Show[] => {
  if (choice === ALL_SHOWS) {
    return SHOWS;
  }
  if (choice === ALL_SKILLS) {
    return SKILL_SHOWS;
  }
  return [choice];
};
