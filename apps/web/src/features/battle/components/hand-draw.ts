import { getCard, HAND_LIMIT } from "@workspace/rules";
import type { BattleEvent, RankId } from "@workspace/rules";
import type { CSSProperties } from "react";

import type { BattleSpeed } from "@/features/battle/battle-timeline";

/**
 * The draw flight of a Hand Card: the card leaves the Deck Pile face down,
 * arcs over the Hand, turns face up at the top of the arc and lands in its
 * Hand Slot. A card with Base Rank Epic gets a shine across its face. A card
 * with Base Rank Legendary also gets light rays and sparkles.
 *
 * The flight has its own clock. It starts with the `CardDrawn` event, but it
 * can play on after the event: the next event does not wait for it.
 */

/** The extra effect of a drawn card, from its Base Rank. */
export type DrawFlair = "plain" | "shine" | "radiant";

export const drawFlair = (baseRank: RankId): DrawFlair => {
  if (baseRank === "legendary") {
    return "radiant";
  }
  return baseRank === "epic" ? "shine" : "plain";
};

/** The flair of a card, from the Base Rank of its card, not its Rank now. */
export const cardFlair = (cardId: string): DrawFlair =>
  drawFlair(getCard(cardId).baseRank);

/** All times at speed ×1, in milliseconds. */
const FLIGHT_MS = 600;
/** The turn from face down to face up. It is at the middle of the arc. */
const FLIP_MS = 300;
const FLIP_AT_MS = (FLIGHT_MS - FLIP_MS) / 2;
/** The shine starts when the face is fully up. */
const SHINE_AT_MS = FLIP_AT_MS + FLIP_MS;
const SHINE_MS = 300;
/** The rank light on the tray, when the card lands. */
const LAND_AT_MS = FLIGHT_MS - 60;
const LAND_MS = 320;
const RAYS_AT_MS = SHINE_AT_MS - 60;
const RAYS_MS = 760;
const SPARK_AT_MS = SHINE_AT_MS + 40;
const SPARK_STEP_MS = 70;
const SPARK_MS = 460;

/** A sparkle around a Legendary card: its center and size, in `em` of the card. */
export interface Sparkle {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** The sparkles go round the card in this order. The card is 9em × 12.6em. */
export const SPARKLES: readonly Sparkle[] = [
  { x: 8.4, y: 0.6, size: 2.6 },
  { x: 0.4, y: 2.4, size: 1.6 },
  { x: 9.6, y: 6.8, size: 1.5 },
  { x: 0.9, y: 11.4, size: 2.2 },
  { x: 4.6, y: -1.2, size: 1.3 },
  { x: 7.4, y: 12.4, size: 1.4 },
];

export interface DrawTimeline {
  readonly flight: number;
  readonly flipAt: number;
  readonly flip: number;
  readonly shineAt: number;
  readonly shine: number;
  readonly landAt: number;
  readonly land: number;
  readonly raysAt: number;
  readonly rays: number;
  readonly sparkAt: number;
  readonly sparkStep: number;
  readonly spark: number;
  /** When the last part ends. Then the flight can go away. */
  readonly total: number;
}

const sparkEnd = () =>
  SPARK_AT_MS + (SPARKLES.length - 1) * SPARK_STEP_MS + SPARK_MS;

const flairEnd = (flair: DrawFlair) => {
  if (flair === "radiant") {
    return Math.max(SHINE_AT_MS + SHINE_MS, RAYS_AT_MS + RAYS_MS, sparkEnd());
  }
  return flair === "shine" ? SHINE_AT_MS + SHINE_MS : 0;
};

/** The times of the flight at the Battle speed. */
export const drawTimeline = (
  flair: DrawFlair,
  speed: BattleSpeed
): DrawTimeline => {
  const at = (ms: number) => ms / speed;
  return {
    flight: at(FLIGHT_MS),
    flipAt: at(FLIP_AT_MS),
    flip: at(FLIP_MS),
    shineAt: at(SHINE_AT_MS),
    shine: at(SHINE_MS),
    landAt: at(LAND_AT_MS),
    land: at(LAND_MS),
    raysAt: at(RAYS_AT_MS),
    rays: at(RAYS_MS),
    sparkAt: at(SPARK_AT_MS),
    sparkStep: at(SPARK_STEP_MS),
    spark: at(SPARK_MS),
    total: at(Math.max(LAND_AT_MS + LAND_MS, flairEnd(flair))),
  };
};

const ms = (value: number) => `${value}ms`;

/**
 * The CSS custom properties of the flight, for the `hand-draw-*` classes in
 * `globals.css`. `fromEm` is the distance from the Deck Pile to the Hand Slot.
 */
export const drawVars = (
  timeline: DrawTimeline,
  fromEm: number,
  rankColor: string
): CSSProperties =>
  // SAFETY: CSS custom properties for the keyframes. React's
  // `CSSProperties` does not model custom properties.
  ({
    "--draw-from": `${fromEm}em`,
    "--draw-flight": ms(timeline.flight),
    "--draw-flip-at": ms(timeline.flipAt),
    "--draw-flip": ms(timeline.flip),
    "--draw-shine-at": ms(timeline.shineAt),
    "--draw-shine": ms(timeline.shine),
    "--draw-land-at": ms(timeline.landAt),
    "--draw-land": ms(timeline.land),
    "--draw-rays-at": ms(timeline.raysAt),
    "--draw-rays": ms(timeline.rays),
    "--draw-spark": ms(timeline.spark),
    "--draw-rank": rankColor,
  }) as CSSProperties;

/** The start time of sparkle `index`. */
export const sparkDelay = (timeline: DrawTimeline, index: number) =>
  ms(timeline.sparkAt + index * timeline.sparkStep);

/**
 * The missed draw: the Hand is full, so the Hero does not draw and the card
 * stays in the Deck (Hand Limit). The rules send no event for it. The top
 * card of the Deck Pile goes to the Hand, hits it, and comes back. The Hand
 * Cards move a little, one after the other, and a plate tells the reason.
 */

/**
 * True when the draw that follows `event` does not occur. In the Start Phase
 * a Hero counts down its Hand and then draws, so the `CountdownsTicked` event
 * of the Hero of the Player is the moment of the draw.
 */
export const missesDraw = (
  event: BattleEvent,
  handSize: number,
  deck: number
): boolean =>
  event._tag === "CountdownsTicked" &&
  event.side === "player" &&
  event.hero === 0 &&
  handSize >= HAND_LIMIT &&
  deck > 0;

/** All times at speed ×1, in milliseconds. */
const REFUSE_MS = 680;
/** The card hits the Hand at 38% of `hand-miss-card` in `globals.css`. */
const IMPACT_AT_MS = REFUSE_MS * 0.38;
const NUDGE_MS = 320;
const NUDGE_STEP_MS = 26;
/** The plate comes in, stays so that the Player can read it, and goes. */
const PLATE_MS = 1700;

/** The first Hand Card moves this far, in `em`. Each next card moves less. */
const NUDGE_EM = 0.5;
const NUDGE_FALLOFF = 0.8;

export interface MissTimeline {
  readonly refuse: number;
  readonly impactAt: number;
  readonly nudge: number;
  readonly nudgeStep: number;
  readonly plate: number;
  /** When the last part ends. Then the missed draw can go away. */
  readonly total: number;
}

/** The times of the missed draw at the Battle speed. */
export const missTimeline = (speed: BattleSpeed): MissTimeline => {
  const at = (value: number) => value / speed;
  return {
    refuse: at(REFUSE_MS),
    impactAt: at(IMPACT_AT_MS),
    nudge: at(NUDGE_MS),
    nudgeStep: at(NUDGE_STEP_MS),
    plate: at(PLATE_MS),
    total: at(
      Math.max(
        REFUSE_MS,
        IMPACT_AT_MS + PLATE_MS,
        IMPACT_AT_MS + (HAND_LIMIT - 1) * NUDGE_STEP_MS + NUDGE_MS
      )
    ),
  };
};

/**
 * The CSS custom properties of the missed draw, for the `hand-miss-*` classes
 * in `globals.css`. They go on the Hand Bar, and its parts inherit them.
 */
export const missVars = (timeline: MissTimeline): CSSProperties =>
  // SAFETY: CSS custom properties for the keyframes. React's
  // `CSSProperties` does not model custom properties.
  ({
    "--miss-refuse": ms(timeline.refuse),
    "--miss-impact-at": ms(timeline.impactAt),
    "--miss-nudge": ms(timeline.nudge),
    "--miss-plate": ms(timeline.plate),
  }) as CSSProperties;

/** The move of the Hand Card in Hand Slot `index`: how far in `em`, and when. */
export const missNudge = (timeline: MissTimeline, index: number) => ({
  by: NUDGE_EM * NUDGE_FALLOFF ** index,
  at: timeline.impactAt + index * timeline.nudgeStep,
});

export const missNudgeVars = (
  timeline: MissTimeline,
  index: number
): CSSProperties => {
  const nudge = missNudge(timeline, index);
  // SAFETY: CSS custom properties, as in `missVars`.
  return {
    "--miss-nudge-by": `${nudge.by.toFixed(3)}em`,
    "--miss-nudge-at": ms(nudge.at),
  } as CSSProperties;
};
