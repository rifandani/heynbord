/**
 * The procedural styles of the effect shader (`prim-shader.ts`). This module
 * has no Three.js code, so pure modules and tests can use it.
 */
export const STYLE = {
  glow: 0,
  ring: 1,
  flame: 2,
  sigil: 3,
  dome: 4,
  bolt: 5,
  slash: 6,
  pillar: 7,
  miasma: 8,
  crack: 9,
  chain: 10,
  bramble: 11,
  frost: 12,
  star: 13,
  orb: 14,
  scorch: 15,
  splat: 16,
  streak: 17,
  smoke: 18,
  tether: 19,
  speedlines: 20,
  chakram: 21,
  dart: 22,
  beam: 23,
  reticle: 24,
  comet: 25,
  crater: 26,
  ribbon: 27,
  blaze: 28,
  pyre: 29,
  // The Poison look: a pool of venom, toxic fumes, veins of venom, a skull
  // of fumes and the fangs of the bite.
  venom: 30,
  fume: 31,
  blight: 32,
  skull: 33,
  fang: 34,
  // The Skill Card casts (`skill/shader.ts`).
  missile: 40,
  spectral: 41,
  nova: 42,
  quake: 43,
  vortex: 44,
  rays: 45,
  cloud: 46,
  lock: 47,
  fissure: 48,
  // The Bleed look (`blood-shader.ts`).
  pool: 50,
  wound: 51,
  spurt: 52,
  // The Frozen look (`ice-shader.ts`): a sheet of ice and cold vapor.
  icefloor: 60,
  chill: 61,
} as const;

export type StyleName = keyof typeof STYLE;

/**
 * The styles that blend over the scene: they can be darker than the scene
 * (smoke, brambles, chains, blood). The other styles are light, and add.
 */
export const ALPHA_STYLES: ReadonlySet<StyleName> = new Set<StyleName>([
  "miasma",
  "chain",
  "tether",
  "bramble",
  "frost",
  "splat",
  "smoke",
  "crater",
  "cloud",
  "pyre",
  "blaze",
  "venom",
  "fume",
  "blight",
  "skull",
  "fang",
  "pool",
  "wound",
  "spurt",
  "icefloor",
  "chill",
]);

/** The styles of the ice shader (`ice-shader.ts`); they draw in their own batch. */
export const ICE_STYLES: ReadonlySet<StyleName> = new Set<StyleName>([
  "icefloor",
  "chill",
]);

/** How a quad is placed: facing the camera, flat on the ground, or upright. */
export const MODE = { billboard: 0, ground: 1, upright: 2 } as const;

export type ModeName = keyof typeof MODE;
