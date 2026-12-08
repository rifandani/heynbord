import manifest from "./boss-art.manifest.json";

/** File hashes keep an older offline image from replacing a new art revision. */
const BOSS_ART = new Map(Object.entries(manifest));

const REGION_BOSSES = new Map([
  [1, "baronBrassbelly"],
  [2, "gildaGleamgrab"],
  [3, "ladyGlimmerbough"],
  [4, "oldBramble"],
  [5, "queenMarrow"],
]);

export const bossArt = (id: string) => BOSS_ART.get(id);

export const regionBossArt = (region: number) => {
  const id = REGION_BOSSES.get(region);
  return id ? bossArt(id) : undefined;
};
