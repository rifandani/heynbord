import { describe, expect, it } from "vitest";

import type { FieldEffectView } from "@/features/battle/battle-view";
import type { Fx } from "@/features/battle/scene/fx";
import type { BurstName } from "@/features/battle/scene/particles";
import { STATUS_ORDER } from "@/features/battle/scene/status-visuals";
import {
  burstCrystals,
  frozenCrystals,
  FrozenTracker,
  THAW_TIME,
  thawCrystals,
} from "@/features/battle/scene/vfx/crystals";
import { flashesAt } from "@/features/battle/scene/vfx/flashes";
import {
  burstPrims,
  fieldPrims,
  flightPrims,
  fxPrims,
  HEARTBEAT,
  heartbeat,
  loopPrims,
} from "@/features/battle/scene/vfx/prims";
import { ALPHA_STYLES } from "@/features/battle/scene/vfx/styles";

const BURSTS: readonly BurstName[] = [
  ...STATUS_ORDER,
  "burn-tick",
  "poison-tick",
  "ward-hit",
  "hit:physical",
  "hit:fire",
  "hit:frost",
  "hit:holy",
  "hit:lightning",
  "hit:blocked",
  "push",
  "heal",
  "bulwark",
];

const burst = (name: BurstName, start = 1, scale = 1): Fx => ({
  kind: "particles",
  burst: name,
  scale,
  x: 2,
  z: 1,
  height: 0.7,
  start,
  duration: 0.5,
});

const at = (age: number) => ({
  x: 2,
  y: 0.7,
  z: 1,
  age,
  scale: 1,
  seed: 4,
  mirror: false,
});

const lightningStrength = (age: number) =>
  burstPrims("hit:lightning", at(age)).reduce(
    (total, each) => total + each.intensity,
    0
  );

const melee = (dir: 1 | -1): Fx => ({
  kind: "attack",
  tier: "melee",
  damageType: "physical",
  dir,
  from: { x: -dir, z: 0, height: 1.45 },
  to: { x: 0, z: 0, height: 1.45 },
  start: 0,
  event: 0.4,
  linger: 0.5,
  seed: 3,
});

const slashOf = (fx: Fx) =>
  fxPrims([fx], 0.22).find((each) => each.style === "slash");

const unit = (statuses: (typeof STATUS_ORDER)[number][]) => ({
  id: 3,
  x: 1,
  y: 0,
  z: 0,
  statuses,
});

describe("burstPrims", () => {
  it("gives each burst a look while it plays", () => {
    for (const name of BURSTS) {
      expect(burstPrims(name, at(0.2)).length, name).toBeGreaterThan(0);
    }
  });

  it("gives the same primitives for the same age", () => {
    expect(burstPrims("hit:fire", at(0.3))).toEqual(
      burstPrims("hit:fire", at(0.3))
    );
    expect(burstPrims("hit:fire", at(0.3))).not.toEqual(
      burstPrims("hit:fire", at(0.6))
    );
  });

  it("flashes up fast and fades by the end", () => {
    expect(lightningStrength(0.05)).toBeGreaterThan(lightningStrength(0.9));
  });

  it("keeps a fire at the feet of the figure", () => {
    const flames = burstPrims("burn", at(0.1)).filter(
      (each) => each.style === "flame" || each.style === "blaze"
    );
    expect(flames.length).toBeGreaterThan(1);
    for (const flame of flames) {
      expect(flame.y - flame.h / 2).toBeLessThan(0.1);
    }
  });
});

describe("fxPrims", () => {
  it("shows a burst only from its start until it ends", () => {
    expect(fxPrims([burst("hit:fire", 2)], 1.9)).toEqual([]);
    expect(fxPrims([burst("hit:fire", 2)], 2.1).length).toBeGreaterThan(0);
    expect(fxPrims([burst("hit:fire", 2)], 2.5)).toEqual([]);
  });

  it("shows a slash for a melee attack, mirrored for an attacker on the right", () => {
    expect(slashOf(melee(1))?.w).toBeGreaterThan(0);
    expect(slashOf(melee(-1))?.w).toBeLessThan(0);
  });

  it("shows a ring, a sigil and a light column for a ring", () => {
    const ring: Fx = { kind: "ring", color: "#ff0000", x: 1, z: 2, start: 0 };
    const styles = fxPrims([ring], 0.2).map((each) => each.style);
    expect(styles).toEqual(["ring", "sigil", "pillar"]);
  });

  it("shows no movement dust, and a still look that fades, with reduced motion", () => {
    expect(fxPrims([burst("push", 0)], 0.1, true)).toEqual([]);
    const early = fxPrims([burst("hit:fire", 0)], 0.05, true);
    const late = fxPrims([burst("hit:fire", 0)], 0.4, true);
    expect(early.map((each) => each.age)).toEqual(late.map((each) => each.age));
    expect(late[0]?.intensity ?? 0).toBeLessThan(early[0]?.intensity ?? 0);
  });
});

describe("loopPrims", () => {
  it("gives each Status a steady look on the Unit", () => {
    for (const status of STATUS_ORDER) {
      if (status === "paralyze") {
        continue;
      }
      expect(loopPrims([unit([status])], 2).length, status).toBeGreaterThan(0);
    }
  });

  it("stops the motion with reduced motion", () => {
    expect(loopPrims([unit(["burn"])], 2, true)).toEqual(
      loopPrims([unit(["burn"])], 9, true)
    );
  });

  it("draws the dark looks (brambles, chains, blood, poison) with the alpha blend", () => {
    const styles = loopPrims(
      [unit(["entangle", "hobble", "bleed", "poison"])],
      1
    ).map((each) => each.style);
    expect(styles).toContain("chain");
    expect(styles).toContain("tether");
    expect(styles.every((style) => ALPHA_STYLES.has(style))).toBe(true);
  });
});

describe("flightPrims", () => {
  const head = { x: 2, y: 1, z: 0, color: "#ff0000", size: 1 };

  it("draws a head, and a trail when the projectile has flown", () => {
    expect(flightPrims(head, null).map((each) => each.style)).toEqual([
      "glow",
      "orb",
    ]);
    const withTrail = flightPrims(head, { ...head, x: 0 });
    expect(withTrail.map((each) => each.style)).toEqual([
      "streak",
      "glow",
      "orb",
    ]);
    expect(withTrail[0]?.x).toBeCloseTo(1);
  });
});

describe("fieldPrims", () => {
  const field: FieldEffectView = {
    id: 1,
    owner: "enemy",
    cardId: "mage.wildfire",
    lane: 0,
    position: 7,
    damageType: "fire",
    turns: 2,
  };
  const fields = [field, { ...field, id: 2, position: 6 }];

  it("burns each Square of a fire field and freezes each Square of a frost field", () => {
    expect(
      fieldPrims(fields, 1, 0).filter((each) => each.style === "scorch")
    ).toHaveLength(2);
    expect(
      fieldPrims(
        fields.map((each) => ({ ...each, damageType: "frost" as const })),
        1,
        0
      ).map((each) => each.style)
    ).toEqual(["frost", "frost"]);
    expect(fieldPrims([{ ...field, damageType: "holy" }], 1, 0)).toEqual([]);
  });
});

/** The sum of the distances of the crystals from the middle. */
const spread = (crystals: readonly { x: number; z: number }[]): number =>
  crystals.reduce((sum, each) => sum + Math.hypot(each.x, each.z), 0);

describe("crystals", () => {
  it("rings a Frozen Unit with crystals at its feet", () => {
    const crystals = frozenCrystals(4, { x: 1, y: 0, z: 0 }, 2);
    expect(crystals.length).toBeGreaterThan(4);
    for (const crystal of crystals) {
      expect(Math.hypot(crystal.x - 1, crystal.z)).toBeLessThan(0.5);
      expect(crystal.y).toBe(0);
    }
  });

  it("grows the ice of a Unit that just became Frozen, tall at the back", () => {
    const feet = { x: 0, y: 0, z: 0 };
    const grown = frozenCrystals(4, feet, 2);
    const start = frozenCrystals(4, feet, 2, 0);
    expect(start.every((each) => each.height === 0)).toBe(true);
    expect(frozenCrystals(4, feet, 2, 5)).toEqual(grown);
    const tallest = grown.reduce((best, each) =>
      each.height > best.height ? each : best
    );
    // +z is to the camera: the tall crystals stand behind the figure.
    expect(tallest.z).toBeLessThan(0);
  });

  it("shatters the ice outward when the Freeze ends, and fades it", () => {
    const feet = { x: 0, y: 0, z: 0 };
    const whole = frozenCrystals(4, feet, 0);
    const late = thawCrystals(4, feet, 0.9);
    expect(late).toHaveLength(whole.length);
    expect(spread(late)).toBeGreaterThan(spread(whole));
    expect(late.every((each) => each.light < 0.1)).toBe(true);
  });

  it("follows when each Unit becomes Frozen and when its ice shatters", () => {
    const tracker = new FrozenTracker();
    const frozen = { id: 7, x: 1, y: 0, z: 0 };
    expect(tracker.update([frozen], 10)).toEqual([]);
    expect(tracker.frozenFor(7, 10.5)).toBeCloseTo(0.5);
    expect(tracker.frozenFor(8, 10.5)).toBe(Number.POSITIVE_INFINITY);
    const [thaw] = tracker.update([], 11);
    expect(thaw).toEqual({ id: 7, feet: { x: 1, y: 0, z: 0 }, at: 11 });
    expect(tracker.thawing(11.2).length).toBeGreaterThan(0);
    tracker.update([], 11 + THAW_TIME);
    expect(tracker.thawing(11 + THAW_TIME)).toEqual([]);
  });

  it("throws shards at a Freeze, and spikes and shards at a Frost hit", () => {
    expect(burstCrystals([burst("freeze", 0)], 0.2).length).toBeGreaterThan(0);
    expect(burstCrystals([burst("hit:frost", 0)], 0.2).length).toBeGreaterThan(
      burstCrystals([burst("freeze", 0)], 0.2).length - 12
    );
    expect(burstCrystals([burst("hit:fire", 0)], 0.2)).toEqual([]);
    expect(burstCrystals([burst("freeze", 0)], 0.6)).toEqual([]);
  });
});

describe("flashesAt", () => {
  it("lights the strongest bursts, at most `count`", () => {
    const fxs = [
      burst("hit:physical", 0),
      burst("hit:lightning", 0),
      burst("hit:fire", 0),
      burst("move", 0),
    ];
    const flashes = flashesAt(fxs, 0.03, 2);
    expect(flashes).toHaveLength(2);
    expect(flashes[0]?.strength).toBeGreaterThanOrEqual(
      flashes[1]?.strength ?? 0
    );
  });

  it("gives no light outside a burst, and a soft steady light with reduced motion", () => {
    expect(flashesAt([burst("hit:fire", 1)], 0.5, 3)).toEqual([]);
    const [soft] = flashesAt([burst("hit:fire", 0)], 0.03, 3, true);
    const [full] = flashesAt([burst("hit:fire", 0)], 0.03, 3);
    expect(soft?.strength).toBeLessThan(full?.strength ?? 0);
  });
});

const bleedStylesAt = (time: number, still = false) =>
  loopPrims([unit(["bleed"])], time, still).map((each) => each.style);

describe("the Bleed look", () => {
  it("beats with a strong lub and a softer dub, then rests", () => {
    // Unit 3 has the seed 40, so its beats start at this offset.
    const start = (Math.ceil(40 * 0.37) - 40 * 0.37) * HEARTBEAT;
    expect(heartbeat(start, 40).pulse).toBeCloseTo(1, 5);
    expect(heartbeat(start + 0.28, 40).pulse).toBeGreaterThan(
      heartbeat(start + 0.26, 40).pulse
    );
    expect(heartbeat(start + 1.2, 40).pulse).toBeLessThan(0.05);
  });

  it("always shows a pool and a wound, and spurts blood on some beats", () => {
    const times = Array.from({ length: 60 }, (_, index) => index * 0.25);
    const looks = times.map((time) => bleedStylesAt(time));
    for (const styles of looks) {
      expect(styles).toContain("pool");
      expect(styles).toContain("wound");
    }
    expect(looks.some((styles) => styles.includes("spurt"))).toBe(true);
    expect(looks.some((styles) => !styles.includes("spurt"))).toBe(true);
  });

  it("does not spurt with reduced motion", () => {
    expect(bleedStylesAt(0, true)).toEqual(["pool", "wound"]);
  });

  it("cuts, gushes to the two sides and spreads a pool when it starts", () => {
    const styles = burstPrims("bleed", at(0.2)).map((each) => each.style);
    expect(styles.filter((style) => style === "spurt")).toHaveLength(2);
    expect(styles).toContain("slash");
    expect(styles).toContain("pool");
  });
});
