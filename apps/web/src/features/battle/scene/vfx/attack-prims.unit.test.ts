import { describe, expect, it } from "vitest";

import type { AttackTier } from "@/features/battle/scene/attack-tiers";
import { ATTACK_TIMING } from "@/features/battle/scene/attack-tiers";
import type { AttackFx } from "@/features/battle/scene/fx";
import {
  attackCues,
  attackFlashes,
  attackHead,
  attackPrims,
} from "@/features/battle/scene/vfx/attack-prims";

const TIERS: readonly AttackTier[] = [
  "melee",
  "thrown",
  "arrow",
  "lance",
  "meteor",
];

const attack = (tier: AttackTier, dir: 1 | -1 = 1): AttackFx => ({
  kind: "attack",
  tier,
  damageType: "fire",
  dir,
  from: { x: -2 * dir, z: 0, height: 1.45 },
  to: { x: 2 * dir, z: 0, height: 1.45 },
  start: 1,
  event: 0.8,
  linger: 0.5,
  seed: 11,
});

/** The camera shake of the impact of a tier. */
const shake = (tier: AttackTier) => attackCues(attack(tier)).at(-1)?.shake ?? 0;

/** The scene time at progress `p` of the attack event. */
const at = (fx: AttackFx, p: number) => fx.start + p * fx.event;

const stylesAt = (fx: AttackFx, p: number) =>
  new Set(attackPrims(fx, at(fx, p)).map((each) => each.style));

describe("attackPrims", () => {
  it("shows nothing before the attack, and nothing after its impact ends", () => {
    for (const tier of TIERS) {
      const fx = attack(tier);
      expect(attackPrims(fx, fx.start - 0.01), tier).toEqual([]);
      expect(attackPrims(fx, at(fx, 1) + fx.linger + 0.001), tier).toEqual([]);
    }
  });

  it("gives each Range tier its own projectile or blade", () => {
    expect(stylesAt(attack("melee"), 0.6)).toContain("slash");
    expect(stylesAt(attack("thrown"), 0.6)).toContain("chakram");
    expect(stylesAt(attack("arrow"), 0.7)).toContain("dart");
    expect(stylesAt(attack("arrow"), 0.7)).toContain("ribbon");
    expect(stylesAt(attack("lance"), 0.8)).toContain("beam");
    expect(stylesAt(attack("meteor"), 0.7)).toContain("comet");
  });

  it("locks a reticle on the target before a far attack hits", () => {
    expect(stylesAt(attack("arrow"), 0.6)).toContain("reticle");
    expect(stylesAt(attack("lance"), 0.5)).toContain("reticle");
    expect(stylesAt(attack("meteor"), 0.6)).toContain("reticle");
    expect(stylesAt(attack("melee"), 0.4)).not.toContain("reticle");
  });

  it("leaves a crater after a lance or a meteor", () => {
    expect(stylesAt(attack("lance"), 1.1)).toContain("crater");
    expect(stylesAt(attack("meteor"), 1.1)).toContain("crater");
    expect(stylesAt(attack("arrow"), 1.1)).not.toContain("crater");
  });

  it("charges with energy that rushes in", () => {
    const charge = attackPrims(attack("lance"), at(attack("lance"), 0.3));
    const lines = charge.find((each) => each.style === "speedlines");
    expect(lines?.extra).toBeLessThan(0);
  });

  it("shows only a still impact glow with reduced motion", () => {
    const fx = attack("meteor");
    expect(attackPrims(fx, at(fx, 0.5), true)).toEqual([]);
    const still = attackPrims(fx, at(fx, 0.95), true);
    expect(still.map((each) => each.style)).toEqual(["glow"]);
  });
});

describe("attackHead", () => {
  it("flies from the attacker to the target in a ranged attack", () => {
    const fx = attack("arrow");
    const { release } = ATTACK_TIMING.arrow;
    const early = attackHead(fx, at(fx, release + 0.05));
    const late = attackHead(fx, at(fx, 0.95));
    expect(early?.x).toBeLessThan(late?.x ?? 0);
    expect(attackHead(fx, at(fx, 0.1))).toBeNull();
  });

  it("has no flying head for a melee attack or a beam", () => {
    expect(attackHead(attack("melee"), at(attack("melee"), 0.5))).toBeNull();
    expect(attackHead(attack("lance"), at(attack("lance"), 0.7))).toBeNull();
  });

  it("falls on the target from the sky in a meteor attack", () => {
    const fx = attack("meteor");
    const high = attackHead(fx, at(fx, 0.5));
    const low = attackHead(fx, at(fx, 0.88));
    expect(high?.y).toBeGreaterThan(low?.y ?? 0);
  });
});

describe("attackCues", () => {
  it("ends each tier with an impact at its impact time, in order", () => {
    for (const tier of TIERS) {
      const cues = attackCues(attack(tier));
      const last = cues.at(-1);
      expect(last?.recipe, tier).toBe(`impact:${tier}`);
      expect(last?.at, tier).toBe(ATTACK_TIMING[tier].impact);
      const times = cues.map((each) => each.at);
      expect(times).toEqual(times.toSorted((a, b) => a - b));
    }
  });

  it("shakes the camera more for a heavier attack", () => {
    expect(shake("meteor")).toBeGreaterThan(shake("lance"));
    expect(shake("lance")).toBeGreaterThan(shake("melee"));
  });
});

describe("attackFlashes", () => {
  it("lights the target at the impact", () => {
    const fx = attack("lance");
    const light = attackFlashes(
      fx,
      at(fx, ATTACK_TIMING.lance.impact + 0.02)
    ).at(-1);
    expect(light?.x).toBeCloseTo(fx.to.x);
    expect(light?.strength).toBeGreaterThan(0.5);
  });
});
