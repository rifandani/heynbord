import type { Side, Target } from "@workspace/rules";
import { CARDS, getStarterDeck } from "@workspace/rules";
import { describe, expect, it } from "vitest";

import { startSession } from "@/features/battle/battle-session";
import type { SkillFx } from "@/features/battle/scene/skill-cast";
import { skillCastFx, skillLook } from "@/features/battle/scene/skill-cast";
import {
  skillCrystals,
  skillCues,
  skillFlashes,
  skillHeads,
  skillPrims,
} from "@/features/battle/scene/vfx/skill/prims";
import { SKILL_RECIPES } from "@/features/battle/scene/vfx/skill/recipes";
import { STYLE } from "@/features/battle/scene/vfx/styles";
import { NEW_PLAYER } from "@/features/profile/profile";

const { view } = startSession({
  stageId: "1-10",
  deck: getStarterDeck("vanguard"),
  player: NEW_PLAYER,
  seed: 1,
});

const SKILLS = CARDS.flatMap((card) => (card.kind === "skill" ? [card] : []));

const targetOf = (target: string, side: Side): Target => {
  const enemy: Side = side === "player" ? "enemy" : "player";
  switch (target) {
    case "enemyUnit":
    case "friendlyUnit":
    case "area": {
      return { _tag: "Square", lane: 0, position: 4 };
    }
    case "enemyHero": {
      return { _tag: "Hero", side: enemy, hero: 0 };
    }
    case "enemyLane":
    case "friendlyLane": {
      return { _tag: "Lane", lane: 0 };
    }
    default: {
      return { _tag: "NoTarget" };
    }
  }
};

const castOf = (cardId: string, side: Side, speed = 1): SkillFx => {
  const card = SKILLS.find((each) => each.id === cardId);
  const fx = skillCastFx(
    {
      _tag: "CardPlayed",
      side,
      hero: { side, hero: 0 },
      handIndex: 0,
      card: { instanceId: 1, cardId, rank: "common" },
      target: targetOf(card?.target ?? "none", side),
    },
    view,
    2,
    0.7 / speed,
    speed
  );
  if (!fx) {
    throw new Error(`no cast for ${cardId}`);
  }
  return fx;
};

/** Times over the full life of a cast, and a little before and after it. */
const timesOf = (fx: SkillFx): number[] =>
  Array.from(
    { length: 41 },
    (_, index) => fx.start - 0.05 + (index / 36) * fx.duration
  );

const lookOf = (id: string) => {
  const card = SKILLS.find((each) => each.id === id);
  return card ? skillLook(card) : null;
};

describe("skillLook", () => {
  it("gives every Skill Card a look", () => {
    for (const card of SKILLS) {
      expect(skillLook(card).delivery).toBeTruthy();
    }
  });

  it("shows the Damage Type and the rider of a hit", () => {
    expect(lookOf("mage.fireball")).toEqual({
      delivery: "missile",
      element: "fire",
    });
    expect(lookOf("mage.spark")?.delivery).toBe("beam");
    expect(lookOf("priest.smite")?.delivery).toBe("smite");
    expect(lookOf("ranger.venomArrow")).toEqual({
      delivery: "arrow",
      element: "poison",
    });
    expect(lookOf("warrior.spearThrow")?.delivery).toBe("spear");
    expect(lookOf("warrior.groundSlam")).toEqual({
      delivery: "sweep",
      element: "earth",
    });
    expect(lookOf("mage.wildfire")?.delivery).toBe("meteor");
    expect(lookOf("mage.blizzard")?.delivery).toBe("blizzard");
    expect(lookOf("mage.thunderstorm")?.delivery).toBe("storm");
    expect(lookOf("warrior.warDrums")?.delivery).toBe("warcry");
  });
});

describe("skillPrims", () => {
  it.each(SKILLS.map((card) => card.id))(
    "draws a finite cast of %s from both sides over its full life",
    (cardId) => {
      for (const side of ["player", "enemy"] as const) {
        const fx = castOf(cardId, side);
        let drawn = 0;
        for (const time of timesOf(fx)) {
          const prims = skillPrims([fx], time);
          drawn += prims.length;
          expect(prims.length).toBeLessThan(160);
          for (const each of prims) {
            expect(STYLE[each.style]).toBeTypeOf("number");
            for (const value of [
              each.x,
              each.y,
              each.z,
              each.w,
              each.h,
              each.rot,
              each.intensity,
              each.age,
              each.extra,
            ]) {
              expect(Number.isFinite(value)).toBe(true);
            }
          }
        }
        expect(drawn).toBeGreaterThan(0);
        expect(skillPrims([fx], fx.start - 0.01)).toEqual([]);
        expect(skillPrims([fx], fx.start + fx.duration)).toEqual([]);
      }
    }
  );

  it("is a still look that fades with reduced motion", () => {
    const fx = castOf("mage.fireball", "player");
    const early = skillPrims([fx], fx.start + 0.05, true);
    const late = skillPrims([fx], fx.start + fx.duration * 0.9, true);
    expect(early.length).toBeGreaterThan(0);
    const total = (prims: typeof early) =>
      prims.reduce((sum, each) => sum + each.intensity, 0);
    expect(total(late)).toBeLessThan(total(early));
    expect(skillFlashes([fx], fx.start + 0.2, true)).toEqual([]);
  });
});

describe("skillCues", () => {
  it.each(SKILLS.map((card) => card.id))(
    "plays known particle recipes of %s in time order, inside the life of the cast",
    (cardId) => {
      const fx = castOf(cardId, "player");
      const cues = skillCues(fx);
      expect(cues.length).toBeGreaterThan(0);
      for (const [index, each] of cues.entries()) {
        expect(SKILL_RECIPES[each.recipe]).toBeTypeOf("function");
        expect(each.at).toBeGreaterThanOrEqual(0);
        expect(each.at).toBeLessThan(fx.duration);
        expect(each.at).toBeGreaterThanOrEqual(cues[index - 1]?.at ?? 0);
      }
    }
  );

  it("plays the impact twice as fast at speed ×2", () => {
    expect(castOf("mage.fireball", "player", 2).duration).toBeCloseTo(
      castOf("mage.fireball", "player", 1).duration / 2
    );
  });
});

describe("skill trails, light and ice", () => {
  it("gives a missile a trail head only while it flies", () => {
    const fx = castOf("mage.fireball", "player");
    expect(skillHeads([fx], fx.start + 0.05)).toEqual([]);
    expect(skillHeads([fx], fx.start + fx.reveal * 0.7).length).toBe(1);
  });

  it("lights the charge and the impact", () => {
    const fx = castOf("priest.smite", "enemy");
    expect(skillFlashes([fx], fx.start + fx.reveal * 0.25).length).toBe(1);
    expect(
      skillFlashes([fx], fx.start + fx.reveal * 0.9 + 0.05)[0]?.strength
    ).toBeGreaterThan(0.5);
  });

  it("grows ice on the Squares of a Frost cast, and none on other casts", () => {
    const wave = castOf("mage.frostWave", "player");
    expect(
      skillCrystals([wave], wave.start + wave.reveal * 0.9).length
    ).toBeGreaterThan(0);
    const fire = castOf("mage.fireball", "player");
    expect(skillCrystals([fire], fire.start + fire.reveal)).toEqual([]);
  });
});
