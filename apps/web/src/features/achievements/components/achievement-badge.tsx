import type { AchievementState } from "@workspace/rules";
import { ACHIEVEMENTS } from "@workspace/rules";
import { cn } from "cn";

/** Fixed IDs and public assets. A catalog change must also supply its art. */
const BADGE_PATHS = new Map<string, `/achievements/${string}.svg`>([
  ["campaign.hearthvale", "/achievements/campaign.hearthvale.svg"],
  ["campaign.redMesas", "/achievements/campaign.redMesas.svg"],
  ["campaign.glowcapHollows", "/achievements/campaign.glowcapHollows.svg"],
  ["campaign.thornwood", "/achievements/campaign.thornwood.svg"],
  ["campaign.hollowMarches", "/achievements/campaign.hollowMarches.svg"],
  ["campaign.regionStars", "/achievements/campaign.regionStars.svg"],
  ["campaign.allStars", "/achievements/campaign.allStars.svg"],
  ["campaign.allChests", "/achievements/campaign.allChests.svg"],
  ["dungeon.rootdeepMine", "/achievements/dungeon.rootdeepMine.svg"],
  ["dungeon.rimebarrow", "/achievements/dungeon.rimebarrow.svg"],
  ["dungeon.brokenVault", "/achievements/dungeon.brokenVault.svg"],
  ["heynspire.floor25", "/achievements/heynspire.floor25.svg"],
  ["heynspire.floor50", "/achievements/heynspire.floor50.svg"],
  ["level.max", "/achievements/level.max.svg"],
  ["collection.half", "/achievements/collection.half.svg"],
  ["collection.all", "/achievements/collection.all.svg"],
  ["packs.fifty", "/achievements/packs.fifty.svg"],
  ["workshop.legendary", "/achievements/workshop.legendary.svg"],
  ["workshop.combines", "/achievements/workshop.combines.svg"],
  ["workshop.craft", "/achievements/workshop.craft.svg"],
  ["gear.ten", "/achievements/gear.ten.svg"],
  ["gear.max", "/achievements/gear.max.svg"],
  ["feat.onlyHuman", "/achievements/feat.onlyHuman.svg"],
  ["feat.onlyElf", "/achievements/feat.onlyElf.svg"],
  ["feat.onlyUndead", "/achievements/feat.onlyUndead.svg"],
  ["feat.onlyOrc", "/achievements/feat.onlyOrc.svg"],
  ["feat.onlyGoblin", "/achievements/feat.onlyGoblin.svg"],
  ["feat.onlyFeral", "/achievements/feat.onlyFeral.svg"],
  ["feat.creaturesOnly", "/achievements/feat.creaturesOnly.svg"],
  ["feat.commonOnly", "/achievements/feat.commonOnly.svg"],
  ["feat.untouched", "/achievements/feat.untouched.svg"],
  ["feat.swiftBoss", "/achievements/feat.swiftBoss.svg"],
  ["feat.lastStand", "/achievements/feat.lastStand.svg"],
  ["feat.rout", "/achievements/feat.rout.svg"],
  ["feat.fullZone", "/achievements/feat.fullZone.svg"],
  ["feat.allDamageTypes", "/achievements/feat.allDamageTypes.svg"],
  ["feat.fourCards", "/achievements/feat.fourCards.svg"],
  ["feat.keywords", "/achievements/feat.keywords.svg"],
  ["feat.noLosses", "/achievements/feat.noLosses.svg"],
  ["feat.untouchedVault", "/achievements/feat.untouchedVault.svg"],
]);

// AchievementDefinition.id is a string, so TypeScript cannot check catalog
// coverage. Fail at module load for missing or extra entries; never use a
// generic badge that hides an incomplete catalog.
if (
  BADGE_PATHS.size !== ACHIEVEMENTS.length ||
  ACHIEVEMENTS.some(({ id }) => !BADGE_PATHS.has(id))
) {
  throw new Error("Achievement badges must match the Achievement catalog");
}

/** The row's words and claim controls give all meaning; the art is decoration. */
export const AchievementBadge = ({
  id,
  state,
}: {
  readonly id: string;
  readonly state: AchievementState;
}) => {
  const src = BADGE_PATHS.get(id);
  if (src === undefined) {
    throw new RangeError(`No Achievement badge has the ID ${id}`);
  }
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      width={56}
      height={56}
      decoding="async"
      draggable={false}
      className={cn(
        "pointer-events-none row-span-2 size-14 shrink-0 self-start object-contain select-none [@media(max-height:500px)]:size-10",
        state === "inProgress" && "saturate-0",
        state === "claimed" && "opacity-80 saturate-50"
      )}
    />
  );
};
