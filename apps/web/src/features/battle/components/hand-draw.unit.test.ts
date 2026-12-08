import { BattleEvent, HAND_LIMIT } from "@workspace/rules";
import { describe, expect, it } from "vitest";

import {
  cardFlair,
  drawFlair,
  drawTimeline,
  missesDraw,
  missNudge,
  missNudgeVars,
  missTimeline,
  sparkDelay,
} from "@/features/battle/components/hand-draw";

describe("drawFlair", () => {
  it("gives the shine to Epic and rays and sparkles to Legendary only", () => {
    expect(drawFlair("common")).toBe("plain");
    expect(drawFlair("uncommon")).toBe("plain");
    expect(drawFlair("rare")).toBe("plain");
    expect(drawFlair("epic")).toBe("shine");
    expect(drawFlair("legendary")).toBe("radiant");
  });

  it("reads the Base Rank of the card", () => {
    expect(cardFlair("human.militiaRecruit")).toBe("plain");
    expect(cardFlair("human.ironBulwark")).toBe("shine");
    expect(cardFlair("human.serAldricStonewall")).toBe("radiant");
  });
});

describe("drawTimeline", () => {
  it("turns the card in 300 ms at the middle of the arc", () => {
    const timeline = drawTimeline("plain", 1);
    expect(timeline.flip).toBe(300);
    expect(timeline.flipAt + timeline.flip / 2).toBe(timeline.flight / 2);
  });

  it("sweeps the shine in 300 ms when the face is fully up", () => {
    const timeline = drawTimeline("shine", 1);
    expect(timeline.shine).toBe(300);
    expect(timeline.shineAt).toBe(timeline.flipAt + timeline.flip);
  });

  it("ends after the last part of each flair", () => {
    const plain = drawTimeline("plain", 1);
    const shine = drawTimeline("shine", 1);
    const radiant = drawTimeline("radiant", 1);
    expect(plain.total).toBe(plain.landAt + plain.land);
    expect(shine.total).toBeGreaterThanOrEqual(shine.shineAt + shine.shine);
    expect(radiant.total).toBeGreaterThanOrEqual(radiant.raysAt + radiant.rays);
    expect(radiant.total).toBeGreaterThan(shine.total);
  });

  it("plays twice as fast at speed ×2", () => {
    const slow = drawTimeline("radiant", 1);
    const fast = drawTimeline("radiant", 2);
    expect(fast.flip).toBe(slow.flip / 2);
    expect(fast.total).toBe(slow.total / 2);
    expect(sparkDelay(fast, 2)).toBe(`${fast.sparkAt + 2 * fast.sparkStep}ms`);
  });
});

const ticked = (side: "player" | "enemy", hero = 0) =>
  BattleEvent.CountdownsTicked({ side, hero, countdowns: [] });

describe("missesDraw", () => {
  it("is true when the Hand of the Player is full and the Deck has cards", () => {
    expect(missesDraw(ticked("player"), HAND_LIMIT, 3)).toBe(true);
  });

  it("is false when the Hand has room: the card flies", () => {
    expect(missesDraw(ticked("player"), HAND_LIMIT - 1, 3)).toBe(false);
  });

  it("is false when the Deck is empty: there is no card to miss", () => {
    expect(missesDraw(ticked("player"), HAND_LIMIT, 0)).toBe(false);
  });

  it("is false for the enemy Side and for other events", () => {
    expect(missesDraw(ticked("enemy"), HAND_LIMIT, 3)).toBe(false);
    expect(
      missesDraw(
        BattleEvent.TurnStarted({ side: "player", turnNumber: 2 }),
        HAND_LIMIT,
        3
      )
    ).toBe(false);
  });
});

describe("missTimeline", () => {
  it("shows the plate after the card hits the Hand, and ends after the plate", () => {
    const timeline = missTimeline(1);
    expect(timeline.impactAt).toBeLessThan(timeline.refuse);
    expect(timeline.total).toBe(timeline.impactAt + timeline.plate);
  });

  it("plays twice as fast at speed ×2", () => {
    expect(missTimeline(2).total).toBe(missTimeline(1).total / 2);
  });

  it("moves each next Hand Card later and less", () => {
    const timeline = missTimeline(1);
    const first = missNudge(timeline, 0);
    const last = missNudge(timeline, HAND_LIMIT - 1);
    expect(first).toEqual({ by: 0.5, at: timeline.impactAt });
    expect(last.by).toBeLessThan(first.by);
    expect(last.at).toBeGreaterThan(first.at);
    expect(missNudgeVars(timeline, 0)).toEqual({
      "--miss-nudge-by": "0.500em",
      "--miss-nudge-at": `${timeline.impactAt}ms`,
    });
  });
});
