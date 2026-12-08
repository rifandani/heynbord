import type { PackOrder, RankId } from "@workspace/rules";
import { cn } from "cn";
import type { CSSProperties, PointerEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { playSound, unlockAudio } from "@/features/battle/battle-audio";
import { useGameText } from "@/features/battle/use-game-text";
import { PackArt } from "@/features/packs/components/pack-art";
import { RankMotes } from "@/features/packs/components/pack-ceremony";
import { PACK_FLASH_CORE, RANK_LIGHT } from "@/features/packs/tokens";

/** The tear of a Pack: a zigzag line near its top, in percent of the Pack. */
const TEAR_EDGE = Array.from(
  { length: 11 },
  (_, index) => `${100 - index * 10}% ${index % 2 === 0 ? 19 : 23}%`
);
const TEAR_TOP = `polygon(0% 0%, 100% 0%, ${TEAR_EDGE.join(", ")})`;
const TEAR_BODY = `polygon(${TEAR_EDGE.toReversed().join(", ")}, 100% 100%, 0% 100%)`;

/** A drag across this part of the Pack width is a full pull. */
const DRAG_SPAN = 0.92;

/** The paper gives way at this part of the pull: the Pack tears at once. */
const GIVE_WAY = 0.86;

/** The pull resists at its start: the tear follows the finger more slowly. */
const RESIST = 1.5;

/** A press with no drag tears the Pack in this time. */
const AUTO_MS = 480;

/** A pull that stops before the paper gives way goes back in this time. */
const SNAP_MS = 260;

/** A pointer that moves less than this (px) is a press, not a drag. */
const PRESS_SLOP = 6;

/**
 * How the closed Pack teases its cards, for the best Rank in it: how much it
 * trembles (`quiver`, px), and how much light leaks out of its seam.
 */
const TEASE: Readonly<
  Record<
    RankId,
    { readonly quiver: number; readonly low: number; readonly high: number }
  >
> = {
  common: { quiver: 0.5, low: 0.12, high: 0.35 },
  uncommon: { quiver: 0.9, low: 0.18, high: 0.5 },
  rare: { quiver: 1.6, low: 0.3, high: 0.75 },
  epic: { quiver: 2.4, low: 0.4, high: 0.9 },
  legendary: { quiver: 3.4, low: 0.55, high: 1 },
};

/** The pull goes slow, then fast: as paper that resists, then gives way. */
const easeIn = (time: number) => time * time * time;

const easeOut = (time: number) => 1 - (1 - time) ** 3;

/** The part of the Pack that the stage of the ritual shows. */
type Stage = "waiting" | "pulling" | "torn";

/**
 * The seam of the closed Pack: the light that leaks out of it, and the cut of
 * the tear with a bright point at its end. A Rare+ Pack also lets motes of its
 * light rise out of the seam. The Player can pull from any point of the Pack.
 */
const TearSeam = ({
  light,
  best,
}: {
  readonly light: string;
  readonly best: RankId;
}) => (
  <span className="pointer-events-none absolute inset-0" aria-hidden>
    {/* The light that leaks out of the seam. */}
    <span
      className="absolute inset-x-[2%] top-[18.5%] h-[5%] rounded-full blur-[0.35em] motion-safe:animate-[pack-seam_1.8s_ease-in-out_infinite]"
      style={{
        background: `linear-gradient(90deg, transparent, ${light} 18%, ${PACK_FLASH_CORE} 50%, ${light} 82%, transparent)`,
        opacity: "var(--seam-low)",
      }}
    />
    {best === "common" || best === "uncommon" ? null : (
      <RankMotes
        rank={best}
        className="inset-x-[10%] top-[21%] h-0 text-[0.8em]"
        testId="pack-seam-motes"
      />
    )}
    {/* The cut: it grows from the left with the pull. */}
    <span
      className="absolute top-[20.2%] left-0 h-[0.3em] w-full origin-left rounded-full"
      style={{
        scale: "var(--tear) 1",
        background: `linear-gradient(90deg, ${light}, ${PACK_FLASH_CORE})`,
        boxShadow: `0 0 0.7em 0.2em ${light}, 0 0 2em 0.5em ${light}88`,
      }}
    />
    {/* The bright point at the end of the cut. */}
    <span
      className="absolute top-[21%] size-[1.4em] -translate-1/2 rounded-full"
      style={{
        left: "calc(var(--tear) * 100%)",
        background: `radial-gradient(closest-side, ${PACK_FLASH_CORE}, ${light} 45%, transparent)`,
        opacity: "calc(0.35 + var(--tear) * 0.65)",
      }}
    />
  </span>
);

/**
 * The ritual of a Pack: the Player tears it open. The closed Pack waits on the
 * counter and teases what is in it: it trembles, and light in the color of the
 * best card leaks out of its seam. The Player drags across its top. The tear
 * follows the finger, slowly at first, and the Pack strains; at the end the
 * paper gives way. A drag that stops early goes back. A press, Enter or Space
 * tears it with no drag. Then the top strip flies off, the body drops away,
 * and `onBurst` and `onDone` follow.
 */
export const PackRitual = ({
  order,
  best,
  label,
  onBurst,
  onDone,
}: {
  readonly order: PackOrder;
  /** The best Rank in the Pack (or in the 10 Packs). */
  readonly best: RankId;
  readonly label: string;
  readonly onBurst: () => void;
  readonly onDone: () => void;
}) => {
  const { tr } = useGameText();
  const hintId = useId();
  const root = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const ticks = useRef(0);
  const torn = useRef(false);
  const frame = useRef(0);
  const drag = useRef<{
    readonly id: number;
    readonly startX: number;
    readonly width: number;
    readonly touch: boolean;
    moved: boolean;
  } | null>(null);
  const [stage, setStage] = useState<Stage>("waiting");
  const tease = TEASE[best];
  const light = RANK_LIGHT[best];

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** Shows the pull. Each quarter of it has a small strain sound and a buzz. */
  const paint = (value: number, touch = false) => {
    progress.current = value;
    root.current?.style.setProperty("--tear", value.toFixed(4));
    const tick = Math.floor(value * 4);
    if (tick > ticks.current && value < 1) {
      playSound("packStrain", 0);
      if (touch) {
        navigator.vibrate?.(8);
      }
    }
    ticks.current = tick;
  };

  const tear = () => {
    if (torn.current) {
      return;
    }
    torn.current = true;
    cancelAnimationFrame(frame.current);
    paint(1);
    setStage("torn");
    playSound("packTear", 0);
    onBurst();
  };

  const tween = (
    to: number,
    ms: number,
    ease: (time: number) => number,
    then: () => void
  ) => {
    cancelAnimationFrame(frame.current);
    const from = progress.current;
    const start = performance.now();
    const step = (now: number) => {
      const time = Math.min(1, (now - start) / ms);
      paint(from + (to - from) * ease(time));
      if (time < 1) {
        frame.current = requestAnimationFrame(step);
      } else {
        then();
      }
    };
    frame.current = requestAnimationFrame(step);
  };

  const autoTear = () => {
    if (torn.current) {
      return;
    }
    unlockAudio();
    setStage("pulling");
    tween(1, Math.max(120, AUTO_MS * (1 - progress.current)), easeIn, tear);
  };

  const snapBack = () =>
    tween(0, SNAP_MS, easeOut, () => {
      if (!torn.current) {
        setStage("waiting");
      }
    });

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (torn.current || event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    cancelAnimationFrame(frame.current);
    unlockAudio();
    drag.current = {
      id: event.pointerId,
      startX: event.clientX - progress.current * 100,
      width: event.currentTarget.getBoundingClientRect().width,
      touch: event.pointerType === "touch",
      moved: false,
    };
    setStage("pulling");
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const pull = drag.current;
    if (!pull || pull.id !== event.pointerId) {
      return;
    }
    const distance = Math.abs(event.clientX - pull.startX);
    if (distance > PRESS_SLOP) {
      pull.moved = true;
    }
    const raw = Math.min(1, distance / (pull.width * DRAG_SPAN));
    const value = raw ** RESIST;
    paint(value, pull.touch);
    if (value >= GIVE_WAY) {
      drag.current = null;
      tear();
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const pull = drag.current;
    if (!pull || pull.id !== event.pointerId) {
      return;
    }
    drag.current = null;
    if (pull.moved) {
      snapBack();
    } else {
      autoTear();
    }
  };

  const onPointerCancel = () => {
    if (drag.current) {
      drag.current = null;
      snapBack();
    }
  };

  const tearStyle = {
    "--tear": 0,
    "--quiver": tease.quiver,
    "--seam-low": tease.low,
    "--seam-high": tease.high,
    "--strain": "calc(0.7 + var(--tear) * 2.8)",
  };

  return (
    <div
      ref={root}
      className="relative flex flex-col items-center gap-4 [@media(max-height:500px)]:gap-2"
      // SAFETY: CSS custom properties for the keyframes and the pull. React's
      // `CSSProperties` does not model custom properties.
      style={tearStyle as CSSProperties}
      data-testid="pack-opening"
      data-stage={stage}
      data-best={best}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={hintId}
        // The tear starts with Enter or Space: the reveal opens on the Pack.
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the Pack is the only control of this step
        autoFocus
        disabled={stage === "torn"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onPointerCancel}
        onClick={(event) => {
          // A pointer press tears on its release; Enter and Space have no detail.
          if (event.detail === 0) {
            autoTear();
          }
        }}
        className={cn(
          "group/tear focus-visible:ring-focus-cream relative block w-52 touch-none rounded-xl text-[16px] outline-none select-none focus-visible:ring-4 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent [@media(max-height:500px)]:w-28 [@media(max-height:500px)]:text-[9px]",
          stage === "torn"
            ? "cursor-default"
            : "cursor-grab active:cursor-grabbing"
        )}
        data-testid="pack-tear"
      >
        {/* The wait: a breath and, from time to time, a tremble. */}
        <span
          className={cn(
            "relative block",
            stage === "waiting" &&
              "motion-safe:animate-[pack-wait_2.8s_ease-in-out_infinite]"
          )}
        >
          {/* The strain under the pointer or the finger. */}
          <span
            className={cn(
              "relative block transition-[scale] duration-200 ease-out",
              stage === "pulling" &&
                "scale-[1.05] motion-safe:animate-[pack-strain_90ms_linear_infinite]",
              stage === "waiting" &&
                "group-hover/tear:scale-[1.04] group-focus-visible/tear:scale-[1.04] motion-safe:group-hover/tear:animate-[pack-strain_130ms_linear_infinite]"
            )}
          >
            <span
              className="pointer-events-none absolute top-[21%] left-1/2 aspect-square w-[280%] -translate-1/2 rounded-full opacity-0 data-[torn]:motion-safe:animate-[pack-burst_820ms_ease-out_both]"
              style={{
                background: `radial-gradient(closest-side, ${light}, ${light}66 32%, transparent)`,
              }}
              data-torn={stage === "torn" || undefined}
              data-testid="pack-tear-light"
              data-light={light}
              aria-hidden
            />
            <span
              className={cn(
                "relative block",
                stage === "torn" &&
                  "motion-safe:animate-[pack-tear-body_480ms_cubic-bezier(0.5,0,0.75,0)_both]"
              )}
              style={{
                clipPath: TEAR_BODY,
                animationDelay: "70ms",
                rotate: "calc(var(--tear) * -1.5deg)",
              }}
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) {
                  onDone();
                }
              }}
            >
              <PackArt pack={order.pack} pool={order.pool} />
            </span>
            {/* The top strip peels up from the left as the tear goes across. */}
            <span
              className={cn(
                "absolute inset-0 block origin-[100%_21%]",
                stage === "torn" &&
                  "motion-safe:animate-[pack-tear-top_520ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
              )}
              style={{
                clipPath: TEAR_TOP,
                rotate: "calc(var(--tear) * 9deg)",
                translate: "0 calc(var(--tear) * -0.5em)",
              }}
            >
              <PackArt pack={order.pack} pool={order.pool} />
            </span>
            {stage === "torn" ? null : <TearSeam light={light} best={best} />}
          </span>
        </span>
      </button>
      <p
        id={hintId}
        className={cn(
          "text-cream-dim max-w-64 text-center text-sm font-bold transition-opacity duration-200 [@media(max-height:500px)]:text-xs",
          stage === "waiting" ? "opacity-100" : "opacity-0"
        )}
        data-testid="pack-tear-hint"
      >
        {tr("packs.reveal.tearHint")}
      </p>
    </div>
  );
};
