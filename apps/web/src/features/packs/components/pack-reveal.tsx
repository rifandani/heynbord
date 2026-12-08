import type {
  PackOrder,
  RankId,
  RevealedCard,
  RevealedPack,
} from "@workspace/rules";
import {
  coinDenominations,
  getCard,
  getPack,
  TEN_PACKS,
} from "@workspace/rules";
import { cn } from "cn";
import type { CSSProperties, ReactNode, RefObject } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  Modal,
  ModalOverlay,
  Popover,
} from "react-aria-components";

import { GameButton } from "@/core/components/game/game-button";
import { useTimeouts } from "@/core/hooks/use-timeouts";
import type { SoundName } from "@/features/battle/battle-audio";
import { playSound, unlockAudio } from "@/features/battle/battle-audio";
import { CardBack } from "@/features/battle/components/card-back";
import { CardDetails } from "@/features/battle/components/card-details";
import { CardFrame } from "@/features/battle/components/card-frame";
import { prefersReducedMotion } from "@/features/battle/scene/reduced-motion";
import { useGameText } from "@/features/battle/use-game-text";
import type { Peek } from "@/features/deck/components/use-card-peek";
import {
  isSamePeek,
  useCardPeek,
} from "@/features/deck/components/use-card-peek";
import {
  arcPlace,
  FAN_MS,
  FAN_STEP_MS,
  faceAt,
  FLIP_MS,
  hasCeremony,
  heroTravel,
  LAND_MS,
  revealAllDelays,
  settleMs,
  travels,
  CEREMONY_MS,
} from "@/features/packs/ceremony";
import { CoinPrice } from "@/features/packs/components/pack-art";
import {
  CueProvider,
  RankAura,
  RankEntrance,
  RankMotes,
  RATTLE,
  useCeremonyCue,
  useCeremonyStage,
} from "@/features/packs/components/pack-ceremony";
import { PackRitual } from "@/features/packs/components/pack-ritual";
import type { GridCard } from "@/features/packs/packs";
import {
  bestRank,
  canGiveLegendary,
  newCardCount,
  tenPackGrid,
  tenPackHighlights,
} from "@/features/packs/packs";
import {
  BACK_GLOW,
  PACK_BADGE_SHADOW,
  PACK_DUST,
  PACK_LAMP,
  PACKS_NO_SCROLLBAR,
  PACK_REVEAL_BACKDROP,
  PACK_TITLE_SHADOW,
  RANK_LIGHT,
} from "@/features/packs/tokens";
import { useCoinFormat } from "@/features/packs/use-coin-format";

/**
 * The Workshop flip has turned past its middle at this time, so the face
 * shows: the Rank burst starts here. The reveal uses the time of each Rank
 * (`faceAt`).
 */
const FACE_MS = 200;

/** The chime of a revealed card. Common and Uncommon have only the turn. */
const RANK_CHIME: Readonly<Partial<Record<RankId, SoundName>>> = {
  rare: "revealRare",
  epic: "revealEpic",
  legendary: "revealLegendary",
};

/**
 * The cue of a flip, in time with it: the turn, the rising swell of a slow
 * Epic or Legendary turn, then the chime of a Rare+ card when its face shows.
 * The ceremony stage darkens the room for a Rare+ card. The timers stop when
 * the reveal closes. The sounds follow the Sound setting.
 */
const useFlipCue = () => {
  const schedule = useTimeouts();
  const cue = useCeremonyCue();
  return (rank: RankId, delay: number) => {
    unlockAudio();
    schedule(() => playSound("cardFlip", 0), delay);
    if (travels(rank)) {
      schedule(() => playSound("revealRise", 0), delay);
    }
    const chime = RANK_CHIME[rank];
    if (chime) {
      schedule(() => playSound(chime, 0), delay + faceAt(rank));
    }
    cue(rank, delay);
  };
};

/** Each side of a card in its flip: the side that faces away does not show. */
const FACE: CSSProperties = { backfaceVisibility: "hidden" };

/** The state of one reveal. */
type Phase =
  | { readonly kind: "opening" }
  /** One Pack: the 5 cards, and the cards that show their face. */
  | {
      readonly kind: "cards";
      readonly flipped: readonly number[];
      /** Skip: the faces show at once, with no flip. */
      readonly instant: boolean;
    }
  /** Open ×10: one Epic or Legendary card at a time, before the grid. */
  | {
      readonly kind: "highlight";
      readonly index: number;
      readonly flipped: boolean;
    }
  | { readonly kind: "grid" };

/** All the cards of one Pack show their face. */
const ALL_FACES: Phase = {
  kind: "cards",
  flipped: [0, 1, 2, 3, 4],
  instant: true,
};

/** Reduced motion: the cards show at once, with no glow and no flip. */
const firstPhase = (ten: boolean, reduced: boolean): Phase => {
  if (!reduced) {
    return { kind: "opening" };
  }
  return ten ? { kind: "grid" } : ALL_FACES;
};

const afterOpening = (ten: boolean, highlights: number): Phase => {
  if (!ten) {
    return { kind: "cards", flipped: [], instant: false };
  }
  return highlights > 0
    ? { kind: "highlight", index: 0, flipped: false }
    : { kind: "grid" };
};

/** The glow behind a face-down card, in its Rank color. */
const Glow = ({ rank }: { readonly rank: RankId }) => {
  const color = BACK_GLOW[rank];
  if (!color) {
    return null;
  }
  // Under the pointer or the focus, the glow flares: the card wants out.
  return (
    <span
      className="absolute inset-0 transition-[scale,filter] duration-200 ease-out group-data-[focus-visible]:scale-[1.12] group-data-[focus-visible]:brightness-[1.6] group-data-[hovered]:scale-[1.12] group-data-[hovered]:brightness-[1.6]"
      aria-hidden
    >
      <span
        className="absolute inset-0 rounded-[0.85em] motion-safe:animate-[pack-glow_1.6s_ease-in-out_infinite]"
        // The glow is full, not a ring: a card that lifts under the pointer
        // shows light under it, not a dark hole.
        style={{
          background: color,
          boxShadow: `0 0 1em 0.35em ${color}, 0 0 2.6em 0.9em ${color}99`,
        }}
        data-testid="pack-glow"
        data-rank={rank}
      />
    </span>
  );
};

/** The NEW chip. After a flip, it stamps onto the card (`stamp` is its delay). */
export const NewBadge = ({ stamp }: { readonly stamp?: number }) => {
  const { tr } = useGameText();
  return (
    <span
      className={cn(
        "border-gold-deep from-gold-light to-gold text-ink-on-gold absolute -top-[0.7em] left-1/2 z-20 -translate-x-1/2 rounded-[4px] border-2 bg-gradient-to-b px-1.5 py-px text-[max(10px,0.85em)] leading-tight font-black tracking-wide",
        PACK_BADGE_SHADOW,
        stamp !== undefined &&
          "motion-safe:animate-[pack-stamp_380ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
      )}
      style={stamp === undefined ? undefined : { animationDelay: `${stamp}ms` }}
      data-testid="card-new"
      aria-hidden
    >
      {tr("packs.reveal.new")}
    </span>
  );
};

/**
 * The light of a flip, behind the card, when its face shows. It grows with
 * the Rank: Uncommon has a ring; Rare a ring and a burst; Epic adds turning
 * rays; Legendary has all of them larger, with a second ring. Common has
 * none: the turn is enough. The Workshop shows it after a Combine or a Craft.
 */
export const RankBurst = ({
  rank,
  delay,
  face = FACE_MS,
}: {
  readonly rank: RankId;
  readonly delay: number;
  /** The time from the start of the turn to the face. */
  readonly face?: number;
}) => {
  if (rank === "common") {
    return null;
  }
  const color = RANK_LIGHT[rank];
  const legendary = rank === "legendary";
  const start = (extra = 0): CSSProperties => ({
    animationDelay: `${delay + face + extra}ms`,
  });
  const ring =
    "absolute top-1/2 left-1/2 h-[12.6em] w-[9em] -translate-1/2 rounded-[0.85em] border-[0.22em] opacity-0";
  return (
    <span
      className="pointer-events-none absolute inset-0 -z-10"
      data-testid="pack-burst"
      data-rank={rank}
      aria-hidden
    >
      {rank === "uncommon" ? null : (
        <span
          className={cn(
            "absolute top-1/2 left-1/2 aspect-square -translate-1/2 rounded-full opacity-0 motion-safe:animate-[pack-burst_900ms_ease-out_both]",
            legendary ? "w-[36em]" : "w-[24em]"
          )}
          style={{
            ...start(),
            background: `radial-gradient(closest-side, ${color}d9, ${color}4d 45%, transparent)`,
          }}
        />
      )}
      {rank === "epic" || legendary ? (
        <span
          className={cn(
            "absolute top-1/2 left-1/2 aspect-square -translate-1/2 rounded-full opacity-0 motion-safe:animate-[pack-rays_1300ms_cubic-bezier(0.2,0.8,0.2,1)_both]",
            legendary ? "w-[44em]" : "w-[30em]"
          )}
          style={{
            ...start(),
            background: `repeating-conic-gradient(from 4deg, ${color}b3 0deg 5deg, transparent 5deg 22deg)`,
            maskImage: "radial-gradient(closest-side, black 22%, transparent)",
          }}
        />
      ) : null}
      <span
        className={cn(
          ring,
          "motion-safe:animate-[pack-ring_700ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
        )}
        style={{ ...start(), borderColor: color }}
      />
      {legendary ? (
        <span
          className={cn(
            ring,
            "motion-safe:animate-[pack-ring_900ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
          )}
          style={{ ...start(220), borderColor: color }}
        />
      ) : null}
    </span>
  );
};

/**
 * The Card Details of a revealed card: hover after a short delay, keyboard
 * focus, or a long press, as in the Deck builder. They open beside the card,
 * out of the reveal, so that the scroll of the grid never cuts them. A
 * face-down card has no Card Details.
 */
interface RevealPeek {
  readonly bind: (target: Peek) => object;
  readonly details: (
    target: Peek,
    anchor: RefObject<HTMLElement | null>
  ) => ReactNode;
}

const useRevealPeek = (): RevealPeek => {
  const { peek, bind, hide } = useCardPeek();
  const details: RevealPeek["details"] = (target, anchor) =>
    peek && isSamePeek(peek, target) ? (
      <Popover
        triggerRef={anchor}
        isOpen
        isNonModal
        onOpenChange={(open) => {
          if (!open) {
            hide();
          }
        }}
        placement="right"
        offset={12}
        className="fade-in animate-in pointer-events-none duration-150 motion-reduce:animate-none"
        data-testid="reveal-peek"
      >
        <CardDetails cardId={target.cardId} rank={target.rank} />
      </Popover>
    ) : null;
  return { bind, details };
};

/** The words that a screen reader says for a revealed card. */
const useCardWords = () => {
  const { tr } = useGameText();
  return (card: RevealedCard, copies = 1) =>
    [
      tr(`cards.${card.cardId}.name`),
      tr(`ranks.${card.rank}`),
      copies > 1 ? tr("packs.reveal.copies", { count: copies }) : null,
      card.isNew ? tr("packs.reveal.newCard") : null,
    ]
      .filter((part) => part !== null)
      .join(", ");
};

/**
 * The ceremony of a Rare+ card on its place: it rises (Rare), or it goes to
 * the center of the screen (Epic and Legendary), turns in slow motion, waits
 * in the light, and goes back. The move is measured before the paint, when
 * the flip starts. The CSS custom properties carry it to `pack-hero`.
 */
const useHeroTravel = (
  trigger: RefObject<HTMLElement | null>,
  active: boolean,
  tilt: number,
  rank: RankId
) => {
  useLayoutEffect(() => {
    const element = trigger.current;
    if (!active || !element) {
      return;
    }
    const travel = heroTravel(
      element.getBoundingClientRect(),
      { width: window.innerWidth, height: window.innerHeight },
      tilt,
      rank
    );
    element.style.setProperty("--hero-x", `${travel.x}px`);
    element.style.setProperty("--hero-y", `${travel.y}px`);
    element.style.setProperty("--hero-r", `${travel.rotate}deg`);
    element.style.setProperty("--hero-s", String(travel.scale));
    // The card is above the dark room only for its own ceremony: from the
    // start of `pack-hero` (after its "Reveal all" delay) to its end. So a
    // card does not shine through the ceremony of another card.
    const rise = (event: AnimationEvent) => {
      if (event.target === element) {
        element.dataset.spot = "";
      }
    };
    const settle = (event: AnimationEvent) => {
      if (event.target === element) {
        delete element.dataset.spot;
      }
    };
    element.addEventListener("animationstart", rise);
    element.addEventListener("animationend", settle);
    return () => {
      element.removeEventListener("animationstart", rise);
      element.removeEventListener("animationend", settle);
      delete element.dataset.spot;
    };
  }, [trigger, active, tilt, rank]);
};

/** The hover rattle of a Rare+ card back, as CSS custom properties. */
const rattleStyle = (rank: RankId): CSSProperties => {
  const rattle = RATTLE[rank];
  if (!rattle) {
    return FACE;
  }
  const style = {
    ...FACE,
    "--rattle": `${rattle.em}em`,
    "--rattle-turn": `${rattle.turn}deg`,
    "--rattle-ms": `${rattle.ms}ms`,
  };
  // SAFETY: CSS custom properties for the keyframes. React's `CSSProperties`
  // does not model custom properties.
  return style as CSSProperties;
};

/**
 * The face-down side of a reveal card: the glow, the Card Back and the motes
 * of its Rank. A Rare+ card rattles under the pointer or the focus.
 */
const BackFace = ({
  rank,
  flipped,
}: {
  readonly rank: RankId;
  readonly flipped: boolean;
}) => (
  <span
    className={cn(
      "absolute inset-0",
      RATTLE[rank] &&
        !flipped &&
        "motion-safe:group-data-[focus-visible]:animate-[pack-rattle_var(--rattle-ms)_linear_infinite] motion-safe:group-data-[hovered]:animate-[pack-rattle_var(--rattle-ms)_linear_infinite]"
    )}
    style={rattleStyle(rank)}
  >
    {flipped ? null : <Glow rank={rank} />}
    <CardBack className="relative transition-transform duration-150 ease-out group-data-[hovered]:-translate-y-[0.4em] group-data-[hovered]:-rotate-2" />
    {flipped ? null : (
      <RankMotes rank={rank} className="inset-x-[6%] bottom-[8%] h-0" />
    )}
  </span>
);

/**
 * The face side of a reveal card: the Card Frame, the idle light of a Rare+
 * card and the NEW chip. `face` is the time that the face shows.
 */
const FrontFace = ({
  card,
  flipped,
  instant,
  face,
}: {
  readonly card: RevealedCard;
  readonly flipped: boolean;
  readonly instant: boolean;
  readonly face: number;
}) => (
  <span className="absolute inset-0 [transform:rotateY(180deg)]" style={FACE}>
    {flipped && hasCeremony(card.rank) ? (
      <RankAura rank={card.rank} delay={instant ? 0 : face + 300} />
    ) : null}
    <CardFrame
      cardId={card.cardId}
      rank={card.rank}
      countdown={getCard(card.cardId).countdown}
    />
    {card.isNew && flipped ? (
      <NewBadge stamp={instant ? 0 : face + 260} />
    ) : null}
  </span>
);

/**
 * One card of the reveal. Face down, the Card Back shows its Rank: motes of
 * light rise from it (soft whispers for a Common card, fast flames for a
 * Legendary card), and a Rare+ card glows and rattles under the pointer. The
 * flip of a Common card is fast. A Rare+ card turns in slow motion and comes
 * near the Player, the room goes dark, and its face comes in with the Rank
 * burst (and an entrance for Epic and Legendary). Then it keeps an idle light.
 * The size is in `em`, as the Card Frame: the parent font size sets it.
 * Before the flip, a press flips it. After the flip, hover, keyboard focus or
 * a long press shows its Card Details.
 */
const FlipCard = ({
  card,
  flipped,
  instant,
  delay,
  label,
  onFlip,
  peek,
  place,
  testId,
  tilt = 0,
}: {
  readonly card: RevealedCard;
  readonly flipped: boolean;
  readonly instant: boolean;
  readonly delay: number;
  readonly label: string;
  readonly onFlip: () => void;
  readonly peek: RevealPeek;
  readonly place: string;
  readonly testId: string;
  /** The turn of the place of the card in the arc, in degrees. */
  readonly tilt?: number;
}) => {
  const trigger = useRef<HTMLButtonElement>(null);
  const { rank } = card;
  const ceremony = flipped && !instant && hasCeremony(rank);
  const face = faceAt(rank);
  useHeroTravel(trigger, ceremony, tilt, rank);
  const target: Peek = {
    cardId: card.cardId,
    rank,
    from: "packs",
    place,
  };
  return (
    <>
      <Button
        ref={trigger}
        {...(flipped ? peek.bind(target) : { onPress: onFlip })}
        aria-label={label}
        className={cn(
          "group data-[focus-visible]:ring-focus-cream relative isolate block h-[12.6em] w-[9em] rounded-[0.85em] outline-none [perspective:60em] data-[focus-visible]:ring-4",
          flipped ? "cursor-default" : "cursor-pointer",
          ceremony &&
            (travels(rank)
              ? "motion-safe:animate-[pack-hero_var(--ceremony)_cubic-bezier(0.65,0,0.35,1)_both]"
              : "motion-safe:animate-[pack-rise_var(--ceremony)_cubic-bezier(0.65,0,0.35,1)_both]")
        )}
        style={
          // SAFETY: CSS custom properties for the keyframes.
          {
            animationDelay: `${delay}ms`,
            "--ceremony": `${CEREMONY_MS[rank] ?? 0}ms`,
          } as CSSProperties
        }
        data-testid={testId}
        data-card={card.cardId}
        data-rank={rank}
        data-flipped={flipped || undefined}
      >
        {flipped && !instant ? (
          <>
            <RankBurst rank={rank} delay={delay} face={face} />
            <RankEntrance
              rank={rank}
              face={delay + face}
              cardId={card.cardId}
            />
          </>
        ) : null}
        <span
          className={cn(
            "relative block size-full [transform-style:preserve-3d]",
            !instant &&
              "transition-transform ease-[cubic-bezier(0.45,0,0.55,1)] motion-reduce:transition-none",
            flipped && "[transform:rotateY(180deg)]"
          )}
          style={{
            transitionDelay: `${delay}ms`,
            transitionDuration: `${FLIP_MS[rank]}ms`,
          }}
        >
          <BackFace rank={rank} flipped={flipped} />
          <FrontFace
            card={card}
            flipped={flipped}
            instant={instant}
            face={delay + face}
          />
        </span>
      </Button>
      {/* Only a flipped card binds the peek, so a face-down card has no Card Details. */}
      {peek.details(target, trigger)}
    </>
  );
};

/** A line under the cards when a rule gave a card of the Guarantee Rank. */
const GuaranteeNote = ({ pack }: { readonly pack: RevealedPack }) => {
  const { tr } = useGameText();
  if (pack.guaranteedBy === null) {
    return null;
  }
  return (
    <p
      className="border-gold-trim/70 bg-night-plate/90 text-cream rounded-lg border-2 px-3 py-1 text-xs font-bold"
      data-testid="guarantee-note"
    >
      {tr(
        pack.guaranteedBy === "packGuarantee"
          ? "packs.reveal.byGuarantee"
          : "packs.reveal.byTenBonus"
      )}
    </p>
  );
};

/**
 * A key for each card of a Pack. A Pack can have two copies of one card in one
 * Rank, so the second copy gets its count.
 */
const placeKeys = (cards: readonly RevealedCard[]): readonly string[] => {
  const counts = new Map<string, number>();
  return cards.map((card) => {
    const id = `${card.cardId}:${card.rank}`;
    const count = (counts.get(id) ?? 0) + 1;
    counts.set(id, count);
    return `${id}:${count}`;
  });
};

const ACTIONS =
  "flex flex-wrap items-center justify-center gap-2 [@media(max-height:500px)]:gap-1.5";

/** The same Pack again: its price, or `null` when the Coin is not enough. */
export interface AgainOffer {
  readonly price: number;
}

/**
 * The end of a reveal: Open another (wood, with its price) and Done (gold).
 */
const RevealEnd = ({
  name,
  again,
  onAgain,
  onClose,
}: {
  readonly name: string;
  readonly again: AgainOffer | null;
  readonly onAgain: () => void;
  readonly onClose: () => void;
}) => {
  const { tr } = useGameText();
  const { format, words } = useCoinFormat();
  return (
    <div className={ACTIONS}>
      {again ? (
        <GameButton
          intent="wood"
          size="lg"
          onPress={onAgain}
          aria-label={tr("packs.againLabel", {
            pack: name,
            price: words(again.price),
          })}
          className="gap-3 text-base"
          data-testid="reveal-again"
        >
          {tr("packs.again")}
          <CoinPrice
            parts={coinDenominations(again.price)}
            format={format}
            tone="dark"
            className="text-sm font-bold"
          />
        </GameButton>
      ) : null}
      <GameButton
        intent="gold"
        size="lg"
        autoFocus
        onPress={onClose}
        className="font-display min-w-40"
        data-testid="reveal-done"
      >
        {tr("packs.reveal.done")}
      </GameButton>
    </div>
  );
};

/**
 * One Pack: 5 face-down cards fly out of the burst Pack and slam onto the
 * counter in an arc, with the best card last. Each card raises a little dust
 * where it lands.
 */
const SingleReveal = ({
  name,
  pack,
  phase,
  setPhase,
  again,
  onAgain,
  onClose,
}: {
  readonly name: string;
  readonly pack: RevealedPack;
  readonly phase: Extract<Phase, { kind: "cards" }>;
  readonly setPhase: (phase: Phase) => void;
  readonly again: AgainOffer | null;
  readonly onAgain: () => void;
  readonly onClose: () => void;
}) => {
  const { tr } = useGameText();
  const words = useCardWords();
  const sounds = useFlipCue();
  const peek = useRevealPeek();
  const [delays, setDelays] = useState<readonly number[]>([]);
  const schedule = useTimeouts();
  // The turns that are not done yet. The end buttons wait for them.
  const [turning, setTurning] = useState(0);
  const shown = new Set(phase.flipped);
  const allShown = shown.size === pack.cards.length;
  const settled = allShown && (phase.instant || turning === 0);

  const hold = (turns: Parameters<typeof settleMs>[0]) => {
    setTurning((count) => count + 1);
    schedule(() => setTurning((count) => count - 1), settleMs(turns));
  };

  const flip = (index: number) => {
    const card = pack.cards[index];
    if (card) {
      sounds(card.rank, 0);
      hold([{ rank: card.rank, delay: 0 }]);
    }
    setDelays([]);
    setPhase({ ...phase, flipped: [...phase.flipped, index] });
  };

  /**
   * The face-down cards flip one after the other, from the first. A Rare+ card
   * has its full ceremony before the next card turns.
   */
  const revealAll = () => {
    const next = revealAllDelays(
      pack.cards.map((card) => card.rank),
      shown
    );
    const hidden: number[] = [];
    const turns: { rank: RankId; delay: number }[] = [];
    for (const [index, card] of pack.cards.entries()) {
      if (!shown.has(index)) {
        const delay = next[index] ?? 0;
        sounds(card.rank, delay);
        hidden.push(index);
        turns.push({ rank: card.rank, delay });
      }
    }
    hold(turns);
    setDelays(next);
    setPhase({ ...phase, flipped: [...phase.flipped, ...hidden] });
  };

  return (
    <>
      <ol
        className="flex items-start justify-center gap-[1em] pb-[2em] text-[clamp(13px,1.9dvh,17px)] [@media(max-height:500px)]:gap-[0.8em] [@media(max-height:500px)]:text-[8.5px]"
        data-testid="reveal-cards"
      >
        {placeKeys(pack.cards).map((key, index) => {
          const card = pack.cards[index];
          if (!card) {
            return null;
          }
          const flipped = shown.has(index);
          const delay = delays[index] ?? 0;
          const arc = arcPlace(index, pack.cards.length);
          const flight = index * FAN_STEP_MS;
          return (
            <li
              key={key}
              className="relative flex origin-bottom flex-col items-center has-[[data-spot]]:z-30 motion-safe:animate-[pack-fan_var(--fan-ms)_linear_both]"
              // SAFETY: CSS custom properties for the keyframes. React's
              // `CSSProperties` does not model custom properties.
              style={
                {
                  animationDelay: `${flight}ms`,
                  translate: `0 ${arc.y}em`,
                  rotate: `${arc.tilt}deg`,
                  "--fan-ms": `${FAN_MS}ms`,
                  // Each card starts at the center, where the Pack was: one
                  // place is a card and a gap, 10em.
                  "--fan-x": `${arc.fanX}em`,
                  "--fan-spin": `${arc.spin}deg`,
                  "--arc-y": `${arc.y}em`,
                  "--arc-r": `${arc.tilt}deg`,
                } as CSSProperties
              }
            >
              <span
                className="pointer-events-none absolute -bottom-[0.9em] left-1/2 h-[2.2em] w-[13em] -translate-x-1/2 opacity-0 motion-safe:animate-[pack-dust_700ms_ease-out_both]"
                style={{
                  background: PACK_DUST,
                  animationDelay: `${flight + LAND_MS}ms`,
                }}
                aria-hidden
              />
              <FlipCard
                card={card}
                flipped={flipped}
                instant={phase.instant}
                delay={delay}
                label={
                  flipped
                    ? words(card)
                    : tr("packs.reveal.faceDown", {
                        number: index + 1,
                        count: pack.cards.length,
                      })
                }
                onFlip={() => flip(index)}
                peek={peek}
                place={key}
                testId={`reveal-card-${index}`}
                tilt={arc.tilt}
              />
            </li>
          );
        })}
      </ol>
      {settled ? <GuaranteeNote pack={pack} /> : null}
      {settled ? (
        <RevealEnd
          name={name}
          again={again}
          onAgain={onAgain}
          onClose={onClose}
        />
      ) : (
        <div className={ACTIONS}>
          <GameButton
            intent="wood"
            onPress={() => setPhase(ALL_FACES)}
            data-testid="reveal-skip"
          >
            {tr("packs.reveal.skip")}
          </GameButton>
          {/* While the last ceremony plays, only Skip stays: it ends it. */}
          {allShown ? null : (
            <GameButton
              intent="gold"
              autoFocus
              onPress={revealAll}
              className="font-display"
              data-testid="reveal-all"
            >
              {tr("packs.reveal.revealAll")}
            </GameButton>
          )}
        </div>
      )}
    </>
  );
};

/**
 * Open ×10: a full flip for each Epic and Legendary card, one at a time. The
 * count names Legendary only when the Pack can give one.
 */
const Highlight = ({
  cards,
  legendary,
  phase,
  setPhase,
}: {
  readonly cards: readonly RevealedCard[];
  readonly legendary: boolean;
  readonly phase: Extract<Phase, { kind: "highlight" }>;
  readonly setPhase: (phase: Phase) => void;
}) => {
  const { tr } = useGameText();
  const words = useCardWords();
  const sounds = useFlipCue();
  const peek = useRevealPeek();
  const card = cards[phase.index];
  if (!card) {
    return null;
  }
  const last = phase.index === cards.length - 1;
  const flip = () => {
    sounds(card.rank, 0);
    setPhase({ ...phase, flipped: true });
  };
  const next = () =>
    setPhase(
      last
        ? { kind: "grid" }
        : { kind: "highlight", index: phase.index + 1, flipped: false }
    );
  return (
    <>
      <p
        className="text-cream-dim text-sm font-bold"
        data-testid="highlight-count"
      >
        {tr(
          legendary
            ? "packs.reveal.highlightCount"
            : "packs.reveal.highlightCountEpic",
          { number: phase.index + 1, count: cards.length }
        )}
      </p>
      <div
        key={phase.index}
        className="relative flex flex-col items-center text-[20px] has-[[data-spot]]:z-30 motion-safe:animate-[pack-deal_420ms_cubic-bezier(0.2,0.8,0.2,1)_both] [@media(max-height:500px)]:text-[13px]"
      >
        <FlipCard
          card={card}
          flipped={phase.flipped}
          instant={false}
          delay={0}
          label={phase.flipped ? words(card) : tr("packs.reveal.faceDownOne")}
          onFlip={flip}
          peek={peek}
          place={String(phase.index)}
          testId="highlight-card"
        />
      </div>
      <div className={ACTIONS}>
        <GameButton
          intent="wood"
          onPress={() => setPhase({ kind: "grid" })}
          data-testid="reveal-skip"
        >
          {tr("packs.reveal.skip")}
        </GameButton>
        <GameButton
          // The flip moves the focus here, so Enter goes on to the next card.
          key={phase.flipped ? "next" : "flip"}
          intent="gold"
          autoFocus
          onPress={phase.flipped ? next : flip}
          className="font-display"
          data-testid={phase.flipped ? "highlight-next" : "highlight-flip"}
        >
          {phase.flipped
            ? last
              ? tr("packs.reveal.seeAll")
              : tr("packs.reveal.next")
            : tr("packs.reveal.flip")}
        </GameButton>
      </div>
    </>
  );
};

/**
 * One place in the Open ×10 grid: the card, its copies and the NEW badge.
 * Hover, keyboard focus or a long press shows its Card Details.
 */
const GridPlace = ({
  card,
  peek,
}: {
  readonly card: GridCard;
  readonly peek: RevealPeek;
}) => {
  const { tr } = useGameText();
  const words = useCardWords();
  const trigger = useRef<HTMLButtonElement>(null);
  const target: Peek = { cardId: card.cardId, rank: card.rank, from: "packs" };
  return (
    <li
      className="relative flex flex-col items-center"
      data-testid="grid-card"
      data-card={card.cardId}
      data-rank={card.rank}
      data-new={card.isNew || undefined}
    >
      <Button
        ref={trigger}
        {...peek.bind(target)}
        aria-label={words(card, card.copies)}
        className="data-[focus-visible]:ring-focus-cream relative block cursor-default rounded-[0.85em] outline-none data-[focus-visible]:ring-4"
      >
        <CardFrame
          cardId={card.cardId}
          rank={card.rank}
          countdown={getCard(card.cardId).countdown}
        />
        {card.isNew ? <NewBadge /> : null}
        {card.copies > 1 ? (
          <span
            className={cn(
              "border-gold-trim/70 bg-night-plate text-cream absolute -right-[0.4em] -bottom-[0.4em] z-20 flex h-[2em] min-w-[2.4em] items-center justify-center rounded-lg border-2 px-[0.4em] text-[max(10px,1.1em)] leading-none font-black tabular-nums",
              PACK_BADGE_SHADOW
            )}
          >
            {tr("packs.reveal.copies", { count: card.copies })}
          </span>
        ) : null}
      </Button>
      {peek.details(target, trigger)}
    </li>
  );
};

/** Open ×10: all the cards, from the highest Rank, with NEW badges. */
const Grid = ({
  name,
  packs,
  again,
  onAgain,
  onClose,
}: {
  readonly name: string;
  readonly packs: readonly RevealedPack[];
  readonly again: AgainOffer | null;
  readonly onAgain: () => void;
  readonly onClose: () => void;
}) => {
  const { tr } = useGameText();
  const peek = useRevealPeek();
  const places = tenPackGrid(packs);
  const cards = packs.flatMap((pack) => pack.cards);
  return (
    <>
      <p className="text-cream-dim text-sm font-bold">
        {tr("packs.reveal.summary", {
          cards: cards.length,
          fresh: newCardCount(packs),
        })}
      </p>
      {/* oxlint-disable-next-line react-doctor/no-tiny-text -- the font size sets the Card Frame size (em); the text in the frame has its own size */}
      <ol
        className={cn(
          "grid min-h-0 w-full max-w-[1100px] grid-cols-[repeat(auto-fill,9em)] justify-center gap-x-[0.8em] gap-y-[1.4em] overflow-y-auto px-[1em] pt-[1.2em] pb-[0.8em] text-[7.5px] [@media(max-height:500px)]:text-[6px]",
          PACKS_NO_SCROLLBAR
        )}
        data-testid="reveal-grid"
      >
        {places.map((card) => (
          <GridPlace
            key={`${card.cardId}:${card.rank}`}
            card={card}
            peek={peek}
          />
        ))}
      </ol>
      <RevealEnd
        name={name}
        again={again}
        onAgain={onAgain}
        onClose={onClose}
      />
    </>
  );
};

/**
 * The reveal of opened Packs, on the shop counter: the shop stays in view
 * behind it, blurred and dark, under the light of the lamp. It is a ceremony
 * in four steps, and the Player sets its pace:
 *
 * 1. The ritual: the closed Pack waits and teases its best card. The Player
 *    drags across its top to tear it, or selects it.
 * 2. The burst: the screen flashes in the color of the best card and shakes,
 *    and 5 face-down cards fly out and slam onto the counter in an arc, with
 *    the best card last.
 * 3. The choice: each Card Back shows its Rank with rising motes of light. A
 *    Rare+ card glows, and under the pointer it flares and rattles.
 * 4. The flip: a Common card turns fast. A Rare+ card turns in slow motion and
 *    comes near the Player while the room goes dark; an Epic or Legendary card
 *    goes to the center for its entrance. Then it keeps an idle light.
 *
 * "Reveal all" flips the others one after the other; "Skip" shows them at
 * once. Open ×10: one ritual, a full flip for each Epic and Legendary card,
 * then a grid of all the cards. At the end, Open another buys the same Pack
 * again. With reduced motion, the cards show at once, with no ritual, glow,
 * flip or light. Esc closes it: the cards are in the Collection already.
 */
export const PackReveal = ({
  order,
  packs,
  again,
  onAgain,
  onClose,
}: {
  readonly order: PackOrder;
  readonly packs: readonly RevealedPack[];
  readonly again: AgainOffer | null;
  readonly onAgain: () => void;
  readonly onClose: () => void;
}) => {
  const { tr } = useGameText();
  const ten = order.count === TEN_PACKS;
  const highlights = ten ? tenPackHighlights(packs) : [];
  const [phase, setPhase] = useState<Phase>(() =>
    firstPhase(ten, prefersReducedMotion())
  );
  const name = tr(`packs.names.${order.pack}`);
  const [first] = packs;
  const best = bestRank(packs);
  const dialog = useRef<HTMLElement>(null);
  const stage = useCeremonyStage(dialog);
  const schedule = useTimeouts();

  /** The Pack is open: the cards come out. Each one thuds where it lands. */
  const afterRitual = () => {
    setPhase(afterOpening(ten, highlights.length));
    if (!ten && first) {
      for (const index of first.cards.keys()) {
        schedule(() => playSound("cardLand", 0), index * FAN_STEP_MS + LAND_MS);
      }
    }
  };

  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      className="motion-safe:animate-in motion-safe:fade-in fixed inset-0 z-[60] backdrop-blur-[6px] motion-safe:duration-300"
      style={{ background: PACK_REVEAL_BACKDROP }}
    >
      <Modal className="relative size-full">
        {/* The light of the lamp over the counter. */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[85%] opacity-85 motion-safe:animate-[shop-lamp_5.5s_ease-in-out_infinite]"
          style={{ background: PACK_LAMP }}
          aria-hidden
        />
        <Dialog
          ref={dialog}
          aria-label={tr("packs.reveal.label", { pack: name })}
          className="text-cream relative flex size-full flex-col items-center justify-center gap-4 p-4 outline-none [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:p-2"
          data-testid="pack-reveal"
          data-phase={phase.kind}
        >
          {stage.dimLayer}
          <h2
            className="font-display text-gold-light text-2xl font-black [@media(max-height:500px)]:text-lg"
            style={{ textShadow: PACK_TITLE_SHADOW }}
          >
            {ten
              ? tr("packs.reveal.tenTitle", { pack: name, count: packs.length })
              : name}
          </h2>
          {phase.kind === "opening" ? (
            <PackRitual
              order={order}
              best={best}
              label={tr("packs.reveal.tear", { pack: name })}
              onBurst={() => stage.burst(best)}
              onDone={afterRitual}
            />
          ) : null}
          <CueProvider value={stage.cue}>
            {phase.kind === "cards" && first ? (
              <SingleReveal
                name={name}
                pack={first}
                phase={phase}
                setPhase={setPhase}
                again={again}
                onAgain={onAgain}
                onClose={onClose}
              />
            ) : null}
            {phase.kind === "highlight" ? (
              <Highlight
                cards={highlights}
                legendary={canGiveLegendary(getPack(order.pack))}
                phase={phase}
                setPhase={setPhase}
              />
            ) : null}
            {phase.kind === "grid" ? (
              <Grid
                name={name}
                packs={packs}
                again={again}
                onAgain={onAgain}
                onClose={onClose}
              />
            ) : null}
          </CueProvider>
        </Dialog>
        {stage.flashLayer}
      </Modal>
    </ModalOverlay>
  );
};
