/**
 * The colors of the Skill Card cast effects (`skill/prims.ts`) that the
 * Battle effects do not have yet. The design-token check allows raw colors
 * only in a `tokens.ts` file.
 */
export const SKILL_COLORS = {
  arcane: "#c08cff",
  arcaneDeep: "#2c0f63",
  cleanseDeep: "#3d6f9a",
  cleanseLight: "#f4fbff",
  earthDeep: "#3a1c08",
  earthGlow: "#ffb14a",
  exposedDeep: "#5a0a26",
  exposedSpark: "#ffd0e0",
  feather: "#fffaf0",
  healDeep: "#0f5a2c",
  huntLight: "#e9ff8a",
  leafLight: "#c8f58a",
  lightningCore: "#e8fffd",
  rock: "#6b5a48",
  stormDeep: "#151a2a",
  stormFrost: "#2a4a6e",
  warDeep: "#5a0f04",
  warFlame: "#ff7a1f",
  warGold: "#ffd36a",
  windDeep: "#1d6b52",
  windLight: "#d8fff0",
} as const;
