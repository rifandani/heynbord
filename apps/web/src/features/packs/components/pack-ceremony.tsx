import type { RankId } from "@workspace/rules";
import { cn } from "cn";
import type { CSSProperties, RefObject } from "react";
import { createContext, useContext, useRef, useState } from "react";

import { useTimeouts } from "@/core/hooks/use-timeouts";
import { cardIllustration, hasCardArt } from "@/features/battle/card-art";
import { prefersReducedMotion } from "@/features/battle/scene/reduced-motion";
import {
  CEREMONY_MS,
  DIM_LEVEL,
  faceAt,
  FLASH,
  QUAKE_PX,
} from "@/features/packs/ceremony";
import { PACK_DIM, PACK_FLASH_CORE, RANK_LIGHT } from "@/features/packs/tokens";

/**
 * The parts of the Pack opening ceremony that are not the cards: the light
 * that rises from a face-down card, the idle light of a revealed Rare+ card,
 * the entrance of an Epic or Legendary card, the flash of the burst and the
 * dark of the room.
 */

/** The motes of light that rise from a face-down card, for each Rank. */
const MOTES: Readonly<
  Record<
    RankId,
    {
      readonly count: number;
      readonly ms: number;
      readonly size: number;
      readonly rise: number;
      readonly alpha: number;
      readonly flame: boolean;
    }
  >
> = {
  common: {
    count: 3,
    ms: 3600,
    size: 0.22,
    rise: 5,
    alpha: 0.45,
    flame: false,
  },
  uncommon: {
    count: 4,
    ms: 3000,
    size: 0.26,
    rise: 6,
    alpha: 0.6,
    flame: false,
  },
  rare: { count: 7, ms: 2000, size: 0.3, rise: 7, alpha: 0.85, flame: false },
  epic: { count: 10, ms: 1450, size: 0.36, rise: 8, alpha: 0.95, flame: true },
  legendary: {
    count: 15,
    ms: 1000,
    size: 0.46,
    rise: 9.5,
    alpha: 1,
    flame: true,
  },
};

/**
 * The motes of light that rise from a face-down card: a few soft whispers on a
 * Common card, fast flames on a Legendary card. The Player can see where the
 * best card is before the flip. The motes go up out of `className`.
 */
export const RankMotes = ({
  rank,
  className,
  testId = "pack-motes",
}: {
  readonly rank: RankId;
  readonly className?: string;
  readonly testId?: string;
}) => {
  const motes = MOTES[rank];
  const color = RANK_LIGHT[rank];
  return (
    <span
      className={cn("pointer-events-none absolute", className)}
      data-testid={testId}
      data-rank={rank}
      aria-hidden
    >
      {Array.from({ length: motes.count }, (_, index) => {
        // The places and the times come from the index, so each render is the same.
        const left = (index * 37 + 11) % 100;
        const sway = ((index % 3) - 1) * 0.6 + 0.2;
        return (
          <span
            // oxlint-disable-next-line react/no-array-index-key -- the motes are a fixed list of decoration
            key={index}
            className={cn(
              "absolute bottom-0 opacity-0 motion-safe:animate-[pack-mote_var(--mote-ms)_ease-out_infinite]",
              motes.flame
                ? "rounded-[50%_50%_45%_45%/65%_65%_35%_35%]"
                : "rounded-full"
            )}
            style={
              // SAFETY: CSS custom properties for the keyframes. React's
              // `CSSProperties` does not model custom properties.
              {
                left: `${left}%`,
                width: `${motes.size}em`,
                height: `${motes.size * (motes.flame ? 1.7 : 1)}em`,
                background: motes.flame
                  ? `radial-gradient(ellipse at 50% 70%, ${PACK_FLASH_CORE}, ${color} 45%, ${color}00 75%)`
                  : color,
                boxShadow: `0 0 ${motes.size * 2.4}em ${motes.size * 0.6}em ${color}aa`,
                animationDelay: `${-((index * motes.ms) / motes.count)}ms`,
                "--mote-ms": `${motes.ms}ms`,
                "--mote-rise": `${motes.rise + (index % 4) * 0.6}em`,
                "--mote-sway": `${sway}em`,
                "--mote-alpha": motes.alpha,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
};

/** A Rare+ card back under the pointer rattles: more for a better card. */
export const RATTLE: Readonly<
  Partial<
    Record<
      RankId,
      { readonly ms: number; readonly em: number; readonly turn: number }
    >
  >
> = {
  rare: { ms: 160, em: 0.05, turn: 0.6 },
  epic: { ms: 110, em: 0.09, turn: 1.2 },
  legendary: { ms: 70, em: 0.15, turn: 2.2 },
};

/**
 * The idle light of a revealed Rare+ card: a light that goes round its edge,
 * and a soft glow that breathes. `delay` is the time before it comes in. It
 * goes behind the Card Frame.
 */
export const RankAura = ({
  rank,
  delay,
}: {
  readonly rank: RankId;
  readonly delay: number;
}) => {
  const color = RANK_LIGHT[rank];
  const fast = rank === "legendary";
  return (
    <span
      className="pointer-events-none absolute inset-0 -z-10 motion-safe:animate-[pack-aura-in_700ms_ease-out_both]"
      style={{ animationDelay: `${delay}ms` }}
      data-testid="pack-aura"
      data-rank={rank}
      aria-hidden
    >
      <span
        className="absolute inset-0 rounded-[0.85em] motion-safe:animate-[pack-aura-breathe_2.6s_ease-in-out_infinite]"
        style={{
          boxShadow: `0 0 1.1em 0.2em ${color}b3, 0 0 2.8em 0.6em ${color}55`,
        }}
      />
      <span className="absolute -inset-[0.2em] overflow-hidden rounded-[1em]">
        <span
          className={cn(
            "absolute top-1/2 left-1/2 aspect-square w-[220%] -translate-1/2",
            fast
              ? "motion-safe:animate-[pack-aura-turn_2.6s_linear_infinite]"
              : "motion-safe:animate-[pack-aura-turn_4.5s_linear_infinite]"
          )}
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${color} 30deg, ${PACK_FLASH_CORE} 42deg, ${color} 54deg, transparent 100deg, transparent 180deg, ${color} 210deg, ${PACK_FLASH_CORE} 222deg, ${color} 234deg, transparent 280deg)`,
          }}
        />
      </span>
    </span>
  );
};

/** The sparks that fly out of a Legendary card, as fixed directions. */
const SPARKS = Array.from({ length: 16 }, (_, index) => {
  const angle = ((index * 360) / 16 + (index % 2) * 9) * (Math.PI / 180);
  const reach = 10 + (index % 3) * 2.5;
  return {
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach,
    size: 0.3 + (index % 3) * 0.12,
  };
});

/**
 * The entrance of an Epic or Legendary card when its face shows (`face` is that
 * time). Epic: a shockwave across the full screen. Legendary: a column of light
 * falls on it, two shockwaves go out, sparks fly, and a light copy of its art
 * breaks out of the frame toward the Player. The echo goes in front of the
 * card, as light only (`screen`), so the card stays clear under it. All the
 * other effects go behind the card.
 */
export const RankEntrance = ({
  rank,
  face,
  cardId,
}: {
  readonly rank: RankId;
  readonly face: number;
  readonly cardId: string;
}) => {
  if (rank !== "epic" && rank !== "legendary") {
    return null;
  }
  const color = RANK_LIGHT[rank];
  const legendary = rank === "legendary";
  const at = (extra = 0): CSSProperties => ({
    animationDelay: `${face + extra}ms`,
  });
  const wave =
    "absolute top-1/2 left-1/2 aspect-square w-[9em] -translate-1/2 rounded-full opacity-0";
  return (
    <>
      <span
        className="pointer-events-none absolute inset-0 -z-10"
        data-testid="pack-entrance"
        data-rank={rank}
        aria-hidden
      >
        {legendary ? (
          <span
            className="absolute top-1/2 left-1/2 h-[300vh] w-[8em] -translate-1/2 opacity-0 motion-safe:animate-[pack-column_1800ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
            style={{
              ...at(-120),
              background: `linear-gradient(90deg, transparent, ${color}66 22%, ${PACK_FLASH_CORE}e6 50%, ${color}66 78%, transparent)`,
              maskImage:
                "linear-gradient(180deg, transparent, black 30%, black 55%, transparent 75%)",
            }}
          />
        ) : null}
        <span
          className={cn(
            wave,
            "motion-safe:animate-[pack-shockwave_1000ms_cubic-bezier(0.1,0.7,0.2,1)_both]"
          )}
          style={
            // SAFETY: CSS custom properties for the keyframes. React's
            // `CSSProperties` does not model custom properties.
            {
              ...at(),
              border: `0.28em solid ${color}`,
              boxShadow: `0 0 1.4em 0.2em ${color}99, inset 0 0 1.4em 0.2em ${color}66`,
              "--wave": legendary ? 18 : 13,
            } as CSSProperties
          }
        />
        {legendary ? (
          <span
            className={cn(
              wave,
              "motion-safe:animate-[pack-shockwave_1300ms_cubic-bezier(0.1,0.7,0.2,1)_both]"
            )}
            style={
              // SAFETY: CSS custom properties for the keyframes.
              {
                ...at(260),
                border: `0.16em solid ${PACK_FLASH_CORE}`,
                boxShadow: `0 0 1em 0.1em ${color}`,
                "--wave": 22,
              } as CSSProperties
            }
          />
        ) : null}
        {legendary
          ? SPARKS.map((spark) => (
              <span
                key={`${spark.x}:${spark.y}`}
                className="absolute top-1/2 left-1/2 rounded-full opacity-0 motion-safe:animate-[pack-spark_1100ms_cubic-bezier(0.1,0.7,0.2,1)_both]"
                style={
                  // SAFETY: CSS custom properties for the keyframes.
                  {
                    ...at(40),
                    width: `${spark.size}em`,
                    height: `${spark.size}em`,
                    marginLeft: `${-spark.size / 2}em`,
                    marginTop: `${-spark.size / 2}em`,
                    background: PACK_FLASH_CORE,
                    boxShadow: `0 0 0.6em 0.2em ${color}`,
                    "--spark-x": `${spark.x}em`,
                    "--spark-y": `${spark.y}em`,
                  } as CSSProperties
                }
              />
            ))
          : null}
      </span>
      {legendary && hasCardArt(cardId) ? (
        <span
          className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
          aria-hidden
        >
          <img
            src={cardIllustration(cardId)}
            alt=""
            draggable={false}
            decoding="async"
            // The margins center it: `pack-echo` moves `translate`.
            className="absolute top-1/2 left-1/2 -mt-[6.3em] -ml-[4.5em] h-[12.6em] w-[9em] max-w-none rounded-[0.85em] object-cover opacity-0 motion-safe:animate-[pack-echo_1500ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
            style={{
              ...at(),
              filter: `brightness(1.3) saturate(1.3) drop-shadow(0 0 1.2em ${color})`,
              maskImage:
                "radial-gradient(closest-side, black 55%, transparent)",
            }}
            data-testid="pack-echo"
          />
        </span>
      ) : null}
    </>
  );
};

/** One flash of the full screen. */
interface Flash {
  readonly key: number;
  readonly color: string;
  readonly strength: number;
  readonly ms: number;
}

/**
 * The cue of a flip: a card of `rank` starts to turn after `delay`. A Rare+
 * card makes the room dark for its ceremony. A Legendary card also flashes and
 * shakes the screen when its face shows.
 */
type Cue = (rank: RankId, delay: number) => void;

const CueContext = createContext<Cue>(() => {
  // No stage: a flip outside the reveal has no ceremony.
});

export const CueProvider = CueContext.Provider;

/** The cue of the ceremony stage, for the cards of the reveal. */
export const useCeremonyCue = (): Cue => useContext(CueContext);

const quakeFrames = (px: number): Keyframe[] => [
  { translate: "0 0" },
  { translate: `${-px}px ${px * 0.5}px` },
  { translate: `${px * 0.8}px ${-px * 0.4}px` },
  { translate: `${-px * 0.5}px ${-px * 0.3}px` },
  { translate: `${px * 0.3}px ${px * 0.2}px` },
  { translate: "0 0" },
];

/**
 * The stage of the ceremony: the dark of the room and the flash of the full
 * screen. `burst` is the moment that the Pack tears: the screen flashes in the
 * color of the best card and shakes. `cue` is the start of a flip. `shake` is
 * the element that shakes.
 */
export const useCeremonyStage = (shake: RefObject<HTMLElement | null>) => {
  const schedule = useTimeouts();
  const [dim, setDim] = useState(0);
  const [flash, setFlash] = useState<Flash | null>(null);
  const dimOwner = useRef(0);
  const flashes = useRef(0);

  const flashNow = (rank: RankId, scale = 1) => {
    flashes.current += 1;
    setFlash({
      key: flashes.current,
      color: RANK_LIGHT[rank],
      strength: FLASH[rank].strength * scale,
      ms: FLASH[rank].ms,
    });
  };

  const quake = (rank: RankId, scale = 1) => {
    if (prefersReducedMotion()) {
      return;
    }
    shake.current?.animate(quakeFrames(QUAKE_PX[rank] * scale), {
      duration: 420,
      easing: "cubic-bezier(0.3, 0.7, 0.2, 1)",
    });
  };

  const burst = (rank: RankId) => {
    flashNow(rank);
    quake(rank);
  };

  const cue: Cue = (rank, delay) => {
    const length = CEREMONY_MS[rank];
    const level = DIM_LEVEL[rank];
    if (length === undefined || level === undefined) {
      return;
    }
    dimOwner.current += 1;
    const owner = dimOwner.current;
    schedule(() => setDim(level), delay);
    schedule(
      () => {
        if (dimOwner.current === owner) {
          setDim(0);
        }
      },
      delay + length - 380
    );
    if (rank === "legendary" || rank === "epic") {
      schedule(
        () => {
          flashNow(rank, rank === "legendary" ? 0.55 : 0.3);
          quake(rank, 0.6);
        },
        delay + faceAt(rank)
      );
    }
  };

  /** The dark of the room: under the cards in their ceremony, over the rest. */
  const dimLayer = (
    <div
      className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300 ease-out"
      style={{ background: PACK_DIM, opacity: dim }}
      data-testid="pack-dim"
      data-dim={dim > 0 || undefined}
      aria-hidden
    />
  );

  /** The flash of the full screen, over all. */
  const flashLayer = flash ? (
    <div
      key={flash.key}
      className="pointer-events-none absolute inset-0 z-40 opacity-0 mix-blend-screen motion-safe:animate-[pack-flash_var(--flash-ms)_cubic-bezier(0.2,0.8,0.2,1)_both]"
      style={
        // SAFETY: CSS custom properties for the keyframes.
        {
          background: `radial-gradient(circle at 50% 46%, ${PACK_FLASH_CORE} 0%, ${flash.color} 16%, ${flash.color}99 38%, ${flash.color}00 72%)`,
          "--flash": flash.strength,
          "--flash-ms": `${flash.ms}ms`,
        } as CSSProperties
      }
      data-testid="pack-flash"
      data-color={flash.color}
      aria-hidden
    />
  ) : null;

  return { burst, cue, dimLayer, flashLayer };
};
