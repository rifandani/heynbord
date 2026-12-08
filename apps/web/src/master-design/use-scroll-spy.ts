import { useRouter } from "@tanstack/react-router";
import type { RefObject } from "react";
import { useEffect, useRef, useState } from "react";

/** Fraction of the viewport height where the "active section" threshold sits. */
const THRESHOLD_RATIO = 0.2;
/** Idle time after the last scroll event before click-suppression is lifted. */
const SETTLE_MS = 150;

const isPageBottom = () =>
  window.innerHeight + window.scrollY >=
  document.documentElement.scrollHeight - 2;

const sectionTop = (id: string) =>
  document.querySelector(`#${id}`)?.getBoundingClientRect().top;

const firstId = (ids: string[]) => ids[0] ?? null;
const lastId = (ids: string[]) => ids.at(-1) ?? null;

const idAtThreshold = (ids: string[], line: number): string | null => {
  let current = firstId(ids);
  for (const id of ids) {
    if ((sectionTop(id) ?? Number.POSITIVE_INFINITY) <= line) {
      current = id;
    }
  }
  return current;
};

/** Last section whose top has crossed the viewport threshold, or the last id at page bottom. */
const activeSectionId = (ids: string[]): string | null =>
  isPageBottom()
    ? lastId(ids)
    : idAtThreshold(ids, window.innerHeight * THRESHOLD_RATIO);

/**
 * Pins the spy and restarts the settle window. Hoisted out of the hook so the
 * scroll effect can call it without taking an unstable dependency.
 */
const suppress = (
  suppressedRef: RefObject<boolean>,
  settleTimer: RefObject<ReturnType<typeof setTimeout> | null>
) => {
  suppressedRef.current = true;
  if (settleTimer.current) {
    clearTimeout(settleTimer.current);
  }
  settleTimer.current = setTimeout(() => {
    suppressedRef.current = false;
  }, SETTLE_MS);
};

interface ScrollSpy {
  activeId: string | null;
  /** Scroll a section into view and pin it active until the smooth scroll settles. */
  scrollTo: (_sectionId: string) => void;
}

/**
 * Highlights the section a reader is looking at while scrolling the window.
 *
 * The active section is the last one whose top has crossed a line ~20% down the
 * viewport, with a bottom-of-page override so short trailing sections can still
 * win. During a click-initiated smooth scroll the spy is suppressed so the
 * highlight jumps straight to the target instead of flickering through every
 * section it passes. The active id is mirrored to the URL hash through a
 * router `replace` navigation that does not scroll (no history spam, no snap)
 * and honored on first load for deep links.
 *
 * `ids` is expected to be a stable reference (the module-level registry order).
 */
export const useScrollSpy = (ids: string[]): ScrollSpy => {
  const router = useRouter();
  const [activeId, setActiveId] = useState<string | null>(ids[0] ?? null);
  const suppressedRef = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suppressUntilSettled = () => {
    suppress(suppressedRef, settleTimer);
  };

  useEffect(() => {
    if (ids.length === 0) {
      return;
    }

    const compute = () => {
      setActiveId(activeSectionId(ids));
    };

    let raf = 0;
    const onScroll = () => {
      if (suppressedRef.current) {
        // Keep the highlight pinned; just extend the settle window.
        suppress(suppressedRef, settleTimer);
        return;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(compute);
    };

    compute();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      if (settleTimer.current) {
        clearTimeout(settleTimer.current);
        settleTimer.current = null;
      }
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ids]);

  useEffect(() => {
    if (!activeId || window.location.hash === `#${activeId}`) {
      return;
    }
    // TanStack Router patches `history.replaceState` and scrolls the hash
    // target into view on every hash change. That snapped the page to the top
    // of the newly active section while the reader scrolled up. Go through the
    // router and opt out of that scroll instead.
    void router.navigate({
      hash: activeId,
      hashScrollIntoView: false,
      replace: true,
      resetScroll: false,
      search: true,
    });
  }, [activeId, router]);

  const scrollTo = (id: string) => {
    const el = document.querySelector(`#${id}`);
    if (!el) {
      return;
    }
    setActiveId(id);
    suppressUntilSettled();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return { activeId, scrollTo };
};
