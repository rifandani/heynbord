import { useAtomValue } from "@effect/atom-react";
import { getCard, HAND_LIMIT } from "@workspace/rules";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, Dispatch, SetStateAction } from "react";
import { Button, DialogTrigger } from "react-aria-components";

import {
  GameButton,
  gameButtonStyles,
} from "@/core/components/game/game-button";
import { RANK_COLORS } from "@/core/components/game/tokens";
import type { PlayingEvent } from "@/features/battle/battle-session";
import type { BattleSpeed } from "@/features/battle/battle-timeline";
import type {
  GraveyardCardView,
  HandCardView,
} from "@/features/battle/battle-view";
import { heroOf } from "@/features/battle/battle-view";
import {
  detailsUnitAtom,
  tutorialMarksAtom,
} from "@/features/battle/battle.atoms";
import { cardText } from "@/features/battle/card-text";
import {
  CardBack,
  EmptyCardPlace,
} from "@/features/battle/components/card-back";
import { CardDetails } from "@/features/battle/components/card-details";
import { BRONZE, CardFrame } from "@/features/battle/components/card-frame";
import { GlyphIcon } from "@/features/battle/components/glyph-icon";
import { GraveyardIcon } from "@/features/battle/components/graveyard-icon";
import { HandCard } from "@/features/battle/components/hand-card";
import type {
  DrawFlair,
  DrawTimeline,
  MissTimeline,
} from "@/features/battle/components/hand-draw";
import {
  cardFlair,
  drawTimeline,
  drawVars,
  missesDraw,
  missNudgeVars,
  missTimeline,
  missVars,
  SPARKLES,
  sparkDelay,
} from "@/features/battle/components/hand-draw";
import type { Drag } from "@/features/battle/components/hand-input";
import {
  activeDragIndex,
  draggedCard,
  dragMove,
  handHint,
  pressAction,
  startDrag,
} from "@/features/battle/components/hand-input";
import { scenePicker } from "@/features/battle/scene/scene-picker";
import {
  DARK_PLATE,
  DRAW_RAYS,
  DRAW_RAYS_CORE,
  DRAW_SHINE,
  DRAW_SPARKLE,
  DRAW_TURN_LIGHT,
  DROP_ICON_1_SOFT,
  HAND_BAR_GRAIN,
  HAND_BAR_RULE,
  HAND_BAR_SHADOW,
  HAND_BAR_TRAY,
  SHADOW_PILE,
  TRAY_EDGE,
  TRAY_GLYPH,
  TUTORIAL_HALO,
} from "@/features/battle/tokens";
import { LONG_PRESS_MS } from "@/features/battle/unit-inspect";
import type { useBattle } from "@/features/battle/use-battle";
import { useGameText } from "@/features/battle/use-game-text";
import { SettingsDialog } from "@/features/town/components/settings-dialog";
import { shortcutImage } from "@/features/town/town";

type Battle = ReturnType<typeof useBattle>;
type SetInspected = Dispatch<SetStateAction<number | null>>;

/** The card drag, and the long-press timer that a drag cancels. */
const useCardDrag = (battle: Battle) => {
  const [drag, setDrag] = useState<Drag | null>(null);
  // Timer IDs are greater than 0, so `clearTimeout(0)` does nothing.
  const longPress = useRef(0);

  // Window listeners follow the pointer outside the card while it drags.
  useEffect(() => {
    if (!drag) {
      return;
    }
    const move = (event: PointerEvent) => {
      setDrag((current) => {
        if (!current) {
          return current;
        }
        const next = dragMove(current, event.clientX, event.clientY);
        if (next.started) {
          window.clearTimeout(longPress.current);
          battle.select(current.index);
        }
        return next.drag;
      });
    };
    const up = (event: PointerEvent) => {
      if (drag.active) {
        const target = scenePicker.pick(event.clientX, event.clientY);
        if (target) {
          battle.play(target, drag.index);
        }
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [drag, battle]);

  return {
    drag,
    setDrag,
    /** Touch: runs `inspect` when the press is held long enough. */
    holdToInspect: (inspect: () => void) => {
      longPress.current = window.setTimeout(inspect, LONG_PRESS_MS);
    },
    cancelHold: () => window.clearTimeout(longPress.current),
  };
};

/** The space between a pile and the Hand Slots, in `em` of the Hand Bar. */
const PILE_GAP_EM = 2.4;

/** One Hand Slot and the gap after it, in `em` of the Hand Bar. */
const SLOT_PITCH_EM = 9.6;

/** At speed ×1, a card drops onto the Graveyard Pile this long. */
const DROP_MS = 360;

/** At speed ×1, the Deck Pile sinks this long when it gives a card. */
const DECK_GIVE_MS = 260;

/**
 * The count of a pile: a round dark plate with a bronze rim. It sits on the
 * gap between the pile and the Hand Slots.
 */
const PileBadge = ({
  count,
  side,
  raised = false,
}: {
  readonly count: number;
  readonly side: "left" | "right";
  /** The badge stays above a card that moves over the pile. */
  readonly raised?: boolean;
}) => (
  <span
    className={cn(
      "border-bronze-rim text-cream absolute top-1/2 flex size-[2.6em] -translate-y-1/2 items-center justify-center rounded-full border-[0.18em]",
      raised ? "z-30" : "z-10",
      side === "right" ? "-right-[1.3em]" : "-left-[1.3em]"
    )}
    style={{ background: DARK_PLATE, boxShadow: SHADOW_PILE }}
    aria-hidden
  >
    <span className="text-[1.3em] leading-none font-black tabular-nums">
      {count}
    </span>
  </span>
);

/** The bronze edges of the cards under the top card of a pile. */
const PileEdges = ({ count }: { readonly count: number }) => (
  <>
    {count > 6 ? (
      <span
        className="absolute inset-0 -translate-x-[0.5em] -translate-y-[0.5em] rounded-[0.85em] brightness-50"
        style={{ background: BRONZE }}
      />
    ) : null}
    {count > 1 ? (
      <span
        className="absolute inset-0 -translate-x-[0.25em] -translate-y-[0.25em] rounded-[0.85em] brightness-75"
        style={{ background: BRONZE }}
      />
    ) : null}
  </>
);

/** A missed draw while it plays (`hand-draw.ts`). `id` is new for each one. */
interface DrawMiss {
  readonly id: number;
  readonly timeline: MissTimeline;
}

/**
 * The missed draw. It starts in the same render as the `CountdownsTicked`
 * event before the draw that does not occur. Like the draw flight, it has
 * its own clock: it can play on after the event.
 */
const useDrawMiss = (
  playing: PlayingEvent | null,
  handSize: number,
  deck: number,
  speed: BattleSpeed
) => {
  const [miss, setMiss] = useState<DrawMiss | null>(null);
  // The event, not `playing`: a speed change makes a new `playing`.
  const event = playing?.event ?? null;
  const [seenEvent, setSeenEvent] = useState(event);
  if (event !== seenEvent) {
    setSeenEvent(event);
    if (event && missesDraw(event, handSize, deck)) {
      setMiss({ id: (miss?.id ?? 0) + 1, timeline: missTimeline(speed) });
    }
  }
  useEffect(() => {
    if (!miss) {
      return;
    }
    const timer = window.setTimeout(() => setMiss(null), miss.timeline.total);
    return () => window.clearTimeout(timer);
  }, [miss]);
  return miss;
};

/**
 * The plate of the missed draw, above the Deck Pile. The paragraph is always
 * there, so a screen reader also reads the text when it comes.
 */
const MissPlate = ({ miss }: { readonly miss: DrawMiss | null }) => {
  const { tr } = useGameText();
  return (
    <p
      className="pointer-events-none absolute bottom-full left-0 z-30 mb-[2.8em]"
      aria-live="polite"
      data-testid="hand-full"
    >
      {miss ? (
        <span
          key={miss.id}
          className="hand-miss-plate bg-night-plate/90 border-bronze-rim text-cream block origin-bottom-left rounded border px-2 py-0.5 text-xs font-bold whitespace-nowrap"
        >
          {tr("battle.handFull")}
        </span>
      ) : null}
    </p>
  );
};

/** The Deck Pile: Card Backs and the number of cards. It never shows which cards they are. */
const DeckPile = ({
  count,
  speed,
  miss,
}: {
  readonly count: number;
  readonly speed: BattleSpeed;
  /** The missed draw: the top card goes to the full Hand and comes back. */
  readonly miss: DrawMiss | null;
}) => {
  const { tr } = useGameText();
  const label = tr("battle.deckCount", { count });
  return (
    <div
      title={label}
      className="relative w-[9em] shrink-0"
      data-testid="deck-pile"
      data-count={count}
    >
      <span className="sr-only">{label}</span>
      {count === 0 ? (
        <EmptyCardPlace />
      ) : (
        <>
          <PileEdges count={count} />
          {/* A new key for each draw replays the sink. */}
          <span
            key={count}
            className="hand-draw-deck relative block"
            // SAFETY: a CSS custom property for the keyframes. React's
            // `CSSProperties` does not model custom properties.
            style={
              { "--deck-give": `${DECK_GIVE_MS / speed}ms` } as CSSProperties
            }
          >
            {/* The next card of the Deck shows while the top card is away. */}
            {miss && count > 1 ? (
              <span className="absolute inset-0">
                <CardBack />
              </span>
            ) : null}
            {/* A new key for each missed draw replays the refusal. */}
            <span
              key={miss?.id ?? 0}
              className={cn("block", miss && "hand-miss-card")}
            >
              <CardBack />
            </span>
          </span>
        </>
      )}
      <PileBadge count={count} side="right" raised={miss !== null} />
      <MissPlate miss={miss} />
    </div>
  );
};

/**
 * The Graveyard Pile: the last card that went into the Graveyard, and the
 * number of cards. Hover, focus or a tap shows its Card Details.
 */
const GraveyardPile = ({
  cards,
  speed,
}: {
  readonly cards: readonly GraveyardCardView[];
  readonly speed: BattleSpeed;
}) => {
  const { tr, text } = useGameText();
  const [inspected, setInspected] = useState(false);
  const top = cards.at(-1);
  if (!top) {
    const label = tr("battle.graveyardCount", { count: 0 });
    return (
      <div
        title={label}
        className="relative w-[9em] shrink-0"
        data-testid="graveyard-pile"
        data-count={0}
      >
        <span className="sr-only">{label}</span>
        <EmptyCardPlace
          mark={
            <span style={{ color: TRAY_GLYPH }}>
              <GraveyardIcon className="w-[3.6em] opacity-[0.16] grayscale" />
            </span>
          }
        />
        <PileBadge count={0} side="left" />
      </div>
    );
  }
  const { countdown } = getCard(top.cardId);
  const label = tr("battle.graveyardTop", {
    count: cards.length,
    name: text(cardText(top.cardId, top.rank).name),
  });
  return (
    <div className="relative w-[9em] shrink-0">
      {inspected ? (
        <div className="pointer-events-none absolute right-0 bottom-full z-40 mb-16">
          <CardDetails cardId={top.cardId} rank={top.rank} />
        </div>
      ) : null}
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={inspected}
        className="focus-visible:ring-focus-cream relative block cursor-help rounded-[0.85em] outline-none focus-visible:ring-4"
        data-testid="graveyard-pile"
        data-count={cards.length}
        data-top-card={top.cardId}
        onClick={() => setInspected((open) => !open)}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") {
            setInspected(true);
          }
        }}
        onPointerLeave={() => setInspected(false)}
        onFocus={() => setInspected(true)}
        onBlur={() => setInspected(false)}
      >
        <PileEdges count={cards.length} />
        {/* A new key for each new card replays the drop. */}
        <span
          key={cards.length}
          className="relative block animate-[graveyard-drop_var(--drop-ms)_cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:animate-none"
          // SAFETY: a CSS custom property for the keyframes. React's
          // `CSSProperties` does not model custom properties.
          style={{ "--drop-ms": `${DROP_MS / speed}ms` } as CSSProperties}
        >
          <CardFrame
            cardId={top.cardId}
            rank={top.rank}
            countdown={countdown}
          />
        </span>
      </button>
      <PileBadge count={cards.length} side="left" />
    </div>
  );
};

/** The numbers of the empty Hand Slots after a Hand of `handSize` cards. */
const emptySlots = (handSize: number): readonly number[] =>
  Array.from(
    { length: Math.max(0, HAND_LIMIT - handSize) },
    (_, offset) => handSize + offset
  );

/** An empty Hand Slot. */
const EmptySlot = () => (
  <li className="w-[9em] shrink-0" data-testid="hand-slot-empty">
    <EmptyCardPlace />
  </li>
);

/** The details of the card under the pointer or the focus. */
const InspectedCard = ({
  card,
}: {
  readonly card: HandCardView | undefined;
}) =>
  card?.cardId && card.rank ? (
    <CardDetails cardId={card.cardId} rank={card.rank} blocked={card.blocked} />
  ) : null;

const HandHint = ({
  card,
  targetCount,
}: {
  readonly card: HandCardView | undefined;
  readonly targetCount: number;
}) => {
  const { tr } = useGameText();
  const hint = handHint(card, targetCount);
  return (
    <p
      className="bg-night-plate/80 text-cream pointer-events-none rounded px-2 py-0.5 text-xs empty:hidden"
      aria-live="polite"
    >
      {hint ? tr(hint) : null}
    </p>
  );
};

/** One Hand Slot with a card. A card that the player cannot see shows nothing. */
const shownCard = (
  card: HandCardView
): card is HandCardView & {
  readonly cardId: string;
  readonly rank: NonNullable<HandCardView["rank"]>;
} => Boolean(card.cardId && card.rank);

/** The distance from the Deck Pile to Hand Slot `index`, in `em` (a negative X). */
const drawFrom = (index: number) => -(index * SLOT_PITCH_EM + 9 + PILE_GAP_EM);

interface Flight {
  readonly flair: DrawFlair;
  readonly timeline: DrawTimeline;
}

const startFlight = (
  cardId: string | null | undefined,
  speed: BattleSpeed
): Flight | null => {
  if (!cardId) {
    return null;
  }
  const flair = cardFlair(cardId);
  return { flair, timeline: drawTimeline(flair, speed) };
};

/**
 * The draw flight of a Hand Card (`hand-draw.ts`). It starts in the same
 * render as the `CardDrawn` event, so the card never shows in its Hand Slot
 * before it flies. It has its own clock: it can play on after the event.
 */
const useDrawFlight = (
  drawMs: number | null,
  cardId: string | null | undefined,
  speed: BattleSpeed
) => {
  const [flight, setFlight] = useState(() =>
    drawMs === null ? null : startFlight(cardId, speed)
  );
  const [seenDraw, setSeenDraw] = useState(drawMs);
  if (drawMs !== seenDraw) {
    setSeenDraw(drawMs);
    if (drawMs !== null) {
      setFlight(startFlight(cardId, speed));
    }
  }
  useEffect(() => {
    if (!flight) {
      return;
    }
    const timer = window.setTimeout(
      () => setFlight(null),
      flight.timeline.total
    );
    return () => window.clearTimeout(timer);
  }, [flight]);
  return flight;
};

/** The four-point star of the Heynbord emblem, made even, in a 20 × 20 box. */
const SPARKLE_PATH =
  "M0 -10 Q1.4 -1.4 10 0 Q1.4 1.4 0 10 Q-1.4 1.4 -10 0 Q-1.4 -1.4 0 -10 Z";

/** Base Rank Legendary: the gold rays behind the card. */
const DrawRays = () => (
  <span
    className="hand-draw-rays"
    style={{ background: `${DRAW_RAYS_CORE}, ${DRAW_RAYS}` }}
    aria-hidden
  />
);

/** Base Rank Legendary: the sparkles round the card. */
const DrawSparkles = ({ timeline }: { readonly timeline: DrawTimeline }) =>
  SPARKLES.map((sparkle, index) => (
    <svg
      key={`${sparkle.x}:${sparkle.y}`}
      viewBox="-10 -10 20 20"
      className="hand-draw-spark"
      // SAFETY: a CSS custom property for the keyframes. React's
      // `CSSProperties` does not model custom properties.
      style={
        {
          left: `${sparkle.x - sparkle.size / 2}em`,
          top: `${sparkle.y - sparkle.size / 2}em`,
          width: `${sparkle.size}em`,
          height: `${sparkle.size}em`,
          filter: DRAW_SPARKLE.glow,
          "--spark-delay": sparkDelay(timeline, index),
        } as CSSProperties
      }
      aria-hidden
    >
      <path d={SPARKLE_PATH} fill={DRAW_SPARKLE.fill} />
    </svg>
  ));

/**
 * The parts of the turn other than the face: the light on the face as it
 * comes up, the shine of Base Rank Epic and Legendary, and the Card Back on
 * the rear.
 */
const DrawTurnParts = ({ flair }: { readonly flair: DrawFlair }) => (
  <>
    <span
      className="hand-draw-light"
      style={{ background: DRAW_TURN_LIGHT }}
      aria-hidden
    />
    {flair === "plain" ? null : (
      <span className="hand-draw-shine" aria-hidden>
        <span
          className="hand-draw-shine-band"
          style={{ background: DRAW_SHINE[flair] }}
        />
      </span>
    )}
    <CardBack className="hand-draw-back" />
  </>
);

const dimmedCard = (dimmed: boolean) => dimmed && "saturate-0";

const nudgeVars = (miss: DrawMiss | null, index: number) =>
  miss ? missNudgeVars(miss.timeline, index) : undefined;

const HandSlot = ({
  card,
  index,
  drawMs,
  miss,
  speed,
  selected,
  dimmed,
  battle,
  onPress,
  setInspected,
  holdToInspect,
  cancelHold,
  onDragStart,
}: {
  readonly card: HandCardView;
  readonly index: number;
  /** The time of the `CardDrawn` event of this card, while it plays. */
  readonly drawMs: number | null;
  /** The missed draw: the card moves a little when the Deck card hits the Hand. */
  readonly miss: DrawMiss | null;
  readonly speed: BattleSpeed;
  readonly selected: boolean;
  readonly dimmed: boolean;
  readonly battle: Battle;
  readonly onPress: (index: number, keyboard: boolean) => void;
  readonly setInspected: SetInspected;
  readonly holdToInspect: (inspect: () => void) => void;
  readonly cancelHold: () => void;
  readonly onDragStart: (drag: Drag) => void;
}) => {
  const flight = useDrawFlight(drawMs, card.cardId, speed);
  if (!shownCard(card)) {
    return null;
  }
  const forget = () =>
    setInspected((current) => (current === index ? null : current));
  const radiant = flight?.flair === "radiant";
  const nudge = flight ? null : miss;
  return (
    <li
      className={cn(
        "shrink-0",
        flight && "hand-draw",
        nudge && "hand-miss-nudge"
      )}
      style={
        flight
          ? drawVars(flight.timeline, drawFrom(index), RANK_COLORS[card.rank])
          : nudgeVars(nudge, index)
      }
      data-drawing={flight ? flight.flair : undefined}
    >
      {flight ? <span className="hand-draw-land" aria-hidden /> : null}
      {radiant ? <DrawRays /> : null}
      <div className={cn(flight && "hand-draw-lift")}>
        <div className={cn(flight && "hand-draw-turn")}>
          <HandCard
            cardId={card.cardId}
            rank={card.rank}
            countdown={card.countdown}
            selected={selected}
            blocked={card.blocked}
            data-testid={`hand-card-${index}`}
            className={cn(dimmedCard(dimmed), flight && "hand-draw-face")}
            onClick={(event) => onPress(index, event.detail === 0)}
            onPointerDown={(event) => {
              if (event.pointerType === "touch") {
                holdToInspect(() => setInspected(index));
              }
              if (card.countdown === 0 && !card.blocked && battle.canAct) {
                onDragStart(startDrag(index, event.clientX, event.clientY));
              }
            }}
            onPointerUp={cancelHold}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") {
                setInspected(index);
              }
            }}
            onPointerLeave={() => {
              cancelHold();
              forget();
            }}
            onFocus={() => setInspected(index)}
            onBlur={forget}
          />
          {flight ? <DrawTurnParts flair={flight.flair} /> : null}
        </div>
      </div>
      {flight && radiant ? <DrawSparkles timeline={flight.timeline} /> : null}
    </li>
  );
};

/**
 * The Settings button, at the left of End Turn. It opens the same Settings
 * dialog as the Town Bar, but without the progress row: the Battle does not
 * export or import the progress. The Battle does not pause while it is open.
 */
const SettingsButton = () => {
  const { tr } = useGameText();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <DialogTrigger>
      <Button
        ref={button}
        aria-label={tr("settings.title")}
        className={gameButtonStyles({
          intent: "wood",
          size: "sm",
          className: "px-1.5",
        })}
        data-testid="battle-settings"
      >
        <img
          src={shortcutImage("settings")}
          alt=""
          width={128}
          height={128}
          draggable={false}
          className="size-6 select-none"
          style={{ filter: DROP_ICON_1_SOFT }}
        />
      </Button>
      <SettingsDialog from={button} progress={false} />
    </DialogTrigger>
  );
};

/**
 * Settings and End Turn, small buttons just above the Hand Bar.
 * The right edge matches the outer edge of the bar (past the 0.2em border),
 * so a long label grows to the left and stays on the screen.
 */
const TurnPanel = ({ battle }: { readonly battle: Battle }) => {
  const { tr } = useGameText();
  return (
    <div className="pointer-events-auto absolute right-[-0.2em] bottom-full z-30 mb-3 flex items-center gap-2">
      <SettingsButton />
      {/* The Battle Log has no End Turn: all Live input is off. */}
      {battle.log ? null : (
        <GameButton
          intent="gold"
          size="sm"
          isDisabled={!battle.canEndTurn}
          onPress={() => battle.endTurn()}
          data-testid="end-turn"
          className="font-display whitespace-nowrap"
        >
          <GlyphIcon glyph="speed" className="size-3.5" />
          {tr("battle.endTurn")}
        </GameButton>
      )}
    </div>
  );
};

/** The card that follows the pointer while it drags. */
const DragGhost = ({
  drag,
  hand,
}: {
  readonly drag: Drag | null;
  readonly hand: readonly HandCardView[];
}) => {
  const ghost = draggedCard(drag, hand);
  if (!ghost) {
    return null;
  }
  return (
    <div
      className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-3/4 scale-90 opacity-90"
      style={{ left: ghost.x, top: ghost.y }}
      aria-hidden
    >
      <HandCard
        cardId={ghost.cardId}
        rank={ghost.rank}
        countdown={0}
        selected
        tabIndex={-1}
      />
    </div>
  );
};

/** A bronze line between a pile and the Hand Slots. */
const PileDivider = ({ flash }: { readonly flash?: number }) => (
  <span
    className={cn(
      "w-[0.16em] shrink-0 self-stretch rounded-full",
      flash && "hand-miss-rule"
    )}
    style={{
      marginInline: `${(PILE_GAP_EM - 0.16) / 2}em`,
      background: HAND_BAR_RULE,
    }}
    aria-hidden
  />
);

/**
 * The Hand Bar (GDD 11.2): the Deck Pile, the Hand Slots, the Graveyard Pile,
 * and Settings and End Turn above the right end of the bar. A Ready card can be dragged
 * to a target, or tapped and then the target tapped.
 */
const drawnId = (playing: PlayingEvent | null): number | null => {
  if (playing?.event._tag === "CardDrawn" && playing.event.side === "player") {
    return playing.event.card.instanceId;
  }
  return null;
};

const cardAt = (
  hand: readonly HandCardView[],
  index: number | null,
  blocked: boolean
) => (index === null || blocked ? undefined : hand[index]);

const selectedCard = (hand: readonly HandCardView[], index: number | null) =>
  index === null ? undefined : hand[index];

const HAND_GLOW = "shadow-(--tutorial-halo) ring-4 ring-tutorial-glow";

const handGlow = (on: boolean) => on && HAND_GLOW;

const tutorialFlag = (on: boolean) => on || undefined;

const slotDrawMs = (
  playing: PlayingEvent | null,
  card: HandCardView,
  drawingId: number | null
) => (playing && card.instanceId === drawingId ? playing.duration : null);

export const HandBar = ({ battle }: { readonly battle: Battle }) => {
  const { tr } = useGameText();
  const [inspected, setInspected] = useState<number | null>(null);
  const { drag, setDrag, holdToInspect, cancelHold } = useCardDrag(battle);
  const marks = useAtomValue(tutorialMarksAtom);
  // Only one Card Details shows at a time: those of a Unit come first.
  const unitInspected = useAtomValue(detailsUnitAtom) !== null;
  const { session, selected, targets } = battle;
  const player = session ? heroOf(session.view, "player") : null;
  const miss = useDrawMiss(
    session?.current ?? null,
    player?.hand.length ?? 0,
    player?.deck ?? 0,
    battle.speed
  );
  if (!session || !player) {
    return null;
  }
  const { hand } = player;
  const dragIndex = activeDragIndex(drag);
  const playing = session.current;
  const drawingId = drawnId(playing);

  const press = (index: number, keyboard: boolean) => {
    const action = pressAction({
      card: hand[index],
      index,
      selected,
      canAct: battle.canAct,
      keyboard,
      focusedTarget: battle.targets[battle.focused],
    });
    if (action._tag === "inspect") {
      setInspected(index);
      return;
    }
    if (action._tag === "play") {
      battle.play(action.target, index);
      return;
    }
    battle.select(action.index);
  };

  return (
    <footer
      data-battle-hud="hand"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end p-2 pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]"
    >
      {/* 2 spacers of equal growth keep the bar at the middle of the screen. */}
      <div className="min-w-0 flex-1" aria-hidden />
      <div
        className={cn(
          "pointer-events-auto relative flex shrink-0 items-stretch rounded-[1.3em] border-[0.2em] p-[0.7em] text-[length:var(--hand-card-size)] [@media(max-height:500px)]:p-[0.5em]",
          // The card size: 10px (7px on a short screen), or less so that the
          // bar (about 101em) and the screen padding fit the screen width.
          "[--hand-card-size:min(10px,calc((100vw_-_40px)/101))] [@media(max-height:500px)]:[--hand-card-size:min(7px,calc((100vw_-_40px)/101))]"
        )}
        style={{
          // Dark wood that matches the Board rim, with a faint grain.
          background: [HAND_BAR_GRAIN, HAND_BAR_TRAY].join(", "),
          borderColor: TRAY_EDGE,
          borderTopColor: "var(--color-bronze)",
          boxShadow: HAND_BAR_SHADOW,
          ...(miss ? missVars(miss.timeline) : null),
        }}
        data-draw-missed={miss ? "" : undefined}
        data-testid="hand-bar"
      >
        <DeckPile count={player.deck} speed={battle.speed} miss={miss} />
        {/* A new key for each missed draw replays the flash. */}
        <PileDivider key={miss?.id ?? 0} flash={miss?.id} />

        <div className="relative flex flex-col items-center">
          <div className="pointer-events-none absolute bottom-full left-1/2 mb-[2em] flex -translate-x-1/2 flex-col items-center gap-3">
            <InspectedCard card={cardAt(hand, inspected, unitInspected)} />
            <HandHint
              card={selectedCard(hand, selected)}
              targetCount={targets.length}
            />
          </div>
          <ol
            aria-label={tr("battle.hand")}
            className={cn(
              "flex items-end gap-[0.6em] rounded-[0.9em]",
              // Tutorial Step 1: a highlight on the Hand (GDD 8.3).
              handGlow(marks.hand)
            )}
            data-testid="hand"
            data-tutorial-highlight={tutorialFlag(marks.hand)}
            // SAFETY: `CSSProperties` does not model a custom property.
            style={
              marks.hand
                ? ({ "--tutorial-halo": TUTORIAL_HALO } as CSSProperties)
                : undefined
            }
          >
            {hand.map((card, index) => (
              <HandSlot
                key={card.instanceId}
                card={card}
                index={index}
                drawMs={slotDrawMs(playing, card, drawingId)}
                miss={miss}
                speed={battle.speed}
                selected={selected === index}
                dimmed={dragIndex === index}
                battle={battle}
                onPress={press}
                setInspected={setInspected}
                holdToInspect={holdToInspect}
                cancelHold={cancelHold}
                onDragStart={setDrag}
              />
            ))}
            {emptySlots(hand.length).map((slot) => (
              <EmptySlot key={slot} />
            ))}
          </ol>
        </div>

        <PileDivider />
        <GraveyardPile cards={player.graveyard} speed={battle.speed} />
        <TurnPanel battle={battle} />
      </div>
      <div className="min-w-0 flex-1" aria-hidden />

      <DragGhost drag={drag} hand={hand} />
    </footer>
  );
};
