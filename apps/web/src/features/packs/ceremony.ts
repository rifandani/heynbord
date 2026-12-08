import type { RankId } from "@workspace/rules";

/**
 * The times and the sizes of the Pack opening ceremony. The ceremony gives the
 * Player the pace: the Player tears the Pack, the cards land face down, and
 * the Player flips each card. A Common card turns fast. A Rare, Epic or
 * Legendary card turns in slow motion and comes near the Player, while the
 * room goes dark.
 */

/** The time of the turn of a card. The turn is symmetric: the face shows at half. */
export const FLIP_MS: Readonly<Record<RankId, number>> = {
  common: 240,
  uncommon: 300,
  rare: 760,
  epic: 1100,
  legendary: 1600,
};

/** The time from the start of a turn to the moment that the face shows. */
export const faceAt = (rank: RankId): number => Math.round(FLIP_MS[rank] / 2);

/**
 * The full time of the ceremony of a Rare+ card: the turn, then a wait in the
 * light. Common and Uncommon cards have no ceremony.
 */
export const CEREMONY_MS: Readonly<Partial<Record<RankId, number>>> = {
  rare: 1400,
  epic: 2400,
  legendary: 3600,
};

/** True when a card of this Rank has a ceremony. */
export const hasCeremony = (rank: RankId): boolean =>
  CEREMONY_MS[rank] !== undefined;

/** How dark the room goes during the ceremony (0 to 1). */
export const DIM_LEVEL: Readonly<Partial<Record<RankId, number>>> = {
  rare: 0.4,
  epic: 0.68,
  legendary: 0.86,
};

/** How much the card grows toward the Player during its ceremony. */
const HERO_SCALE: Readonly<Partial<Record<RankId, number>>> = {
  rare: 1.18,
  epic: 1.38,
  legendary: 1.6,
};

/** An Epic or Legendary card goes to the center of the screen for its turn. */
export const travels = (rank: RankId): boolean =>
  rank === "epic" || rank === "legendary";

/** The time between two Common or Uncommon cards of "Reveal all". */
export const REVEAL_STEP_MS = 140;

/**
 * "Reveal all": the delay of each card. The face-down cards turn one after the
 * other. After a Rare+ card, the next card waits until its ceremony is almost
 * done, so that two ceremonies do not hide each other. A card that shows its
 * face already has no delay.
 */
export const revealAllDelays = (
  ranks: readonly RankId[],
  shown: ReadonlySet<number>
): readonly number[] => {
  let next = 0;
  return ranks.map((rank, index) => {
    if (shown.has(index)) {
      return 0;
    }
    const delay = next;
    const ceremony = CEREMONY_MS[rank];
    next += ceremony === undefined ? REVEAL_STEP_MS : ceremony - 400;
    return delay;
  });
};

/**
 * The time from now until the last of these turns ends: the turn of a Common
 * or Uncommon card, or the full ceremony of a Rare+ card. The end buttons of
 * the reveal wait for it, so that they do not come in under the dark room.
 */
export const settleMs = (
  turns: readonly { readonly rank: RankId; readonly delay: number }[]
): number =>
  Math.max(
    0,
    ...turns.map(
      ({ rank, delay }) => delay + (CEREMONY_MS[rank] ?? FLIP_MS[rank])
    )
  );

/** The place of a card on the screen, and the size of the screen, in px. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The move of a card during its ceremony, in the frame of its place. */
export interface HeroTravel {
  /** px */
  readonly x: number;
  /** px */
  readonly y: number;
  /** deg */
  readonly rotate: number;
  readonly scale: number;
}

/**
 * The move of a Rare+ card during its ceremony. An Epic or Legendary card goes
 * to the center of the screen and stands up straight. A Rare card only grows
 * in its place. The card never grows past 60% of the screen height.
 *
 * `tilt` is the turn of the place of the card in the arc, in degrees. The move
 * is in the frame of that place, so the vector turns back by `tilt`.
 */
export const heroTravel = (
  card: Box,
  view: { readonly width: number; readonly height: number },
  tilt: number,
  rank: RankId
): HeroTravel => {
  const target = HERO_SCALE[rank] ?? 1;
  const fit = Math.min(
    (view.height * 0.6) / card.height,
    (view.width * 0.5) / card.width
  );
  const scale = Math.max(1, Math.min(target, fit));
  if (!travels(rank)) {
    return { x: 0, y: 0, rotate: 0, scale };
  }
  const dx = view.width / 2 - (card.x + card.width / 2);
  const dy = view.height * 0.46 - (card.y + card.height / 2);
  const theta = (tilt * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return {
    x: dx * cos + dy * sin,
    y: -dx * sin + dy * cos,
    rotate: -tilt,
    scale,
  };
};

/**
 * The place of a card in the arc on the counter, for a Pack of `count` cards.
 * The middle card is highest; the cards at the ends are lower and turn out.
 * `fanX` is where the card starts: the center, where the Pack was.
 */
export interface ArcPlace {
  /** em, down */
  readonly y: number;
  /** deg */
  readonly tilt: number;
  /** em */
  readonly fanX: number;
  /** deg */
  readonly spin: number;
}

export const arcPlace = (index: number, count: number): ArcPlace => {
  const offset = index - (count - 1) / 2;
  return {
    y: offset * offset * 0.45,
    tilt: offset * 4,
    fanX: -offset * 10,
    spin: offset * -32,
  };
};

/** The flight of a face-down card out of the Pack. */
export const FAN_MS = 760;

/** The time between two cards that fly out of the Pack. */
export const FAN_STEP_MS = 110;

/** In its flight, a card lands on the counter at this time. */
export const LAND_MS = Math.round(FAN_MS * 0.72);

/** The burst of the Pack: how strong the light is, for the best Rank. */
export const FLASH: Readonly<
  Record<RankId, { readonly strength: number; readonly ms: number }>
> = {
  common: { strength: 0.35, ms: 650 },
  uncommon: { strength: 0.5, ms: 750 },
  rare: { strength: 0.7, ms: 900 },
  epic: { strength: 0.85, ms: 1100 },
  legendary: { strength: 1, ms: 1500 },
};

/** The burst of the Pack shakes the screen, in px: more for a better card. */
export const QUAKE_PX: Readonly<Record<RankId, number>> = {
  common: 2,
  uncommon: 3,
  rare: 4,
  epic: 7,
  legendary: 11,
};
