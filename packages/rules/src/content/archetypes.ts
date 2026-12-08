import { copies } from "./decks";
import type { Archetype } from "./schema";

/**
 * The player level of a Matchup by default. The Archetypes have the maximum
 * Deck size at this level (GDD 6).
 */
export const MATCHUP_LEVEL = 5;

/**
 * The Archetypes (GDD 13): one reference Deck for each style of play. A
 * Matchup plays each Archetype against each Archetype.
 * docs/game/08-archetypes.md gives the style of each one. An Archetype is not
 * a starter Deck: it is a full Deck of the same style, with at most 14 cards
 * and within the Countdown Limit of level 5 (35, ADR-0021). A Deck of slow
 * cards thus has fewer cards.
 *
 * Vanguard and Raiders hold the Skill Cards of the re-fit (issue #67,
 * Archetypes 2.3): 3 cards of their Class, picked by hand for their style.
 *
 * Deathless Host, Tunnel Rats and Thornwatch are main Archetypes from the
 * promotion of issue #68 (Archetypes 2.3): each one holds 3 Skill Cards of its
 * Class, picked by hand for its style, and passes the gate against each other
 * main Archetype. Wild Hunt failed that promotion with its re-fit Priest Skill
 * Cards. It is a main Archetype after the Feral Creature Card tuning of issue
 * #80 (Archetypes 3.1). Issue #189 gives all 6 main Archetypes new lists.
 * After the Ranged Unit Movement rule of issue #96
 * (Archetypes 2.3), Raiders holds Frost Shards in place of Frost Wave, and
 * Tunnel Rats held a second Pinning Shot in place of Warning Shot until issue
 * #189 gave it a new list. Breakneck Company is a diagnostic
 * Deck of mixed Undead and Orc cards with Mage Skill Cards. Vanguard
 * Full and Raiders Full are diagnostic Decks with the full Human and Orc sets,
 * so that a Matchup tests most cards. They keep the old 3 Skill Cards of their
 * Class, because they are also the Warrior and Mage swap Decks. Human Heavy (Countdown 3 to 4) and Human
 * Light (Countdown 1 to 3) are diagnostic Decks of one Race, so that a Matchup
 * tests the Power Budget for each Countdown (ADR-0020). The results of a
 * diagnostic Deck are for review, and they do not gate release.
 *
 * The 6 Specialist Decks (ADR-0048, issue #110) are Diagnostic Decks, one for
 * each Specialist: 1 copy at Legendary, with the creature style of the Main
 * Archetype of its Race and Skill Cards of its Class. A Specialist Deck never
 * becomes a main Archetype. The 6 entries start after the other diagnostic
 * Decks, in the order of ADR-0048: Human, Orc, Goblin, Feral, Elf and Undead.
 * docs/game/08-archetypes.md 2.4 gives each list.
 */
export const ARCHETYPES: readonly Archetype[] = [
  {
    id: "vanguard",
    kind: "main",
    classId: "warrior",
    deck: [
      ...copies(1, "human.townBarricade", "common"),
      ...copies(1, "human.militiaRecruit", "common"),
      ...copies(1, "human.bannerChaplain", "uncommon"),
      ...copies(1, "human.militiaRecruit", "common"),
      ...copies(1, "human.crossbowGuard", "common"),
      ...copies(1, "human.crossbowGuard", "common"),
      ...copies(1, "human.halberdier", "common"),
      ...copies(1, "human.halberdier", "common"),
      ...copies(1, "human.dawnCleric", "uncommon"),
      ...copies(1, "human.riverKnight", "uncommon"),
      ...copies(1, "human.riverKnight", "uncommon"),
      ...copies(1, "warrior.shieldWall", "common"),
      ...copies(1, "warrior.onslaught", "epic"),
      ...copies(1, "warrior.callToArms", "rare"),
    ],
  },
  {
    id: "raiders",
    kind: "main",
    classId: "mage",
    deck: [
      ...copies(1, "orc.badlandRunt", "common"),
      ...copies(1, "orc.packStalker", "uncommon"),
      ...copies(1, "orc.cinderhornBreaker", "uncommon"),
      ...copies(1, "orc.scrapRaider", "common"),
      ...copies(1, "orc.cinderhornBreaker", "uncommon"),
      ...copies(1, "orc.emberShaman", "common"),
      ...copies(1, "orc.howlingCharger", "uncommon"),
      ...copies(1, "orc.skyreaver", "uncommon"),
      ...copies(1, "orc.tuskBrute", "common"),
      ...copies(1, "orc.emberShaman", "common"),
      ...copies(1, "mage.frostBolt", "common"),
      ...copies(1, "mage.fireball", "common"),
      ...copies(1, "mage.frostShards", "common"),
    ],
  },
  {
    id: "tunnelRats",
    kind: "main",
    classId: "ranger",
    deck: [
      ...copies(1, "goblin.ankleSnatcher", "common"),
      ...copies(1, "goblin.ankleSnatcher", "common"),
      ...copies(1, "ranger.pinningShot", "common"),
      ...copies(1, "goblin.junkSlinger", "common"),
      ...copies(1, "goblin.tunnelSaboteur", "common"),
      ...copies(1, "goblin.junkBarricade", "uncommon"),
      ...copies(1, "goblin.junkBarricade", "uncommon"),
      ...copies(1, "goblin.sidestepShiv", "uncommon"),
      ...copies(1, "goblin.greaseTrapper", "uncommon"),
      ...copies(1, "goblin.junkWalker", "rare"),
      ...copies(1, "goblin.grandGearjammer", "epic"),
      ...copies(1, "ranger.huntersFocus", "rare"),
      ...copies(1, "goblin.greaseTrapper", "uncommon"),
      ...copies(1, "ranger.barbedArrow", "uncommon"),
    ],
  },
  {
    id: "wildHunt",
    kind: "main",
    classId: "priest",
    deck: [
      ...copies(1, "feral.bristlebackBoar", "common"),
      ...copies(1, "feral.bristlebackBoar", "common"),
      ...copies(1, "feral.frostfangLynx", "common"),
      ...copies(1, "feral.frostfangLynx", "common"),
      ...copies(1, "feral.frostfangLynx", "common"),
      ...copies(1, "feral.webSpitter", "common"),
      ...copies(1, "feral.caveTroll", "uncommon"),
      ...copies(1, "feral.cragRhino", "uncommon"),
      ...copies(1, "feral.mountainColossus", "epic"),
      ...copies(1, "feral.tailsweepBasilisk", "uncommon"),
      ...copies(1, "priest.mend", "common"),
      ...copies(1, "priest.sanctuary", "uncommon"),
      ...copies(1, "feral.bristlebackBoar", "common"),
    ],
  },
  {
    id: "thornwatch",
    kind: "main",
    classId: "ranger",
    deck: [
      ...copies(1, "elf.mosspitcherLookout", "common"),
      ...copies(1, "elf.thornlineArcher", "uncommon"),
      ...copies(1, "elf.fernwingCourier", "common"),
      ...copies(1, "elf.mosspitcherLookout", "common"),
      ...copies(1, "elf.gladeTurnblade", "uncommon"),
      ...copies(1, "elf.brambleDuelist", "common"),
      ...copies(1, "ranger.quickShot", "common"),
      ...copies(1, "elf.brambleDuelist", "common"),
      ...copies(1, "elf.brambleDuelist", "common"),
      ...copies(1, "elf.fernwingCourier", "common"),
      ...copies(1, "elf.amberwingDart", "rare"),
      ...copies(1, "ranger.huntersFocus", "rare"),
      ...copies(1, "elf.dewkeeper", "uncommon"),
      ...copies(1, "ranger.skybreaker", "uncommon"),
    ],
  },
  {
    id: "deathlessHost",
    kind: "main",
    classId: "priest",
    deck: [
      ...copies(1, "undead.hushbow", "common"),
      ...copies(1, "undead.graveBellTender", "common"),
      ...copies(1, "undead.graveBellTender", "common"),
      ...copies(1, "undead.chatteringCohort", "uncommon"),
      ...copies(1, "undead.chatteringCohort", "uncommon"),
      ...copies(1, "undead.ossuaryPiper", "uncommon"),
      ...copies(1, "undead.coffinLancer", "rare"),
      ...copies(1, "undead.winterMaw", "rare"),
      ...copies(1, "undead.graveyardDrudge", "common"),
      ...copies(1, "undead.chatteringCohort", "uncommon"),
      ...copies(1, "undead.boneRampart", "epic"),
      ...copies(1, "priest.sanctuary", "uncommon"),
      ...copies(1, "priest.smite", "common"),
      ...copies(1, "priest.blessingOfLight", "common"),
    ],
  },
  {
    id: "breakneckCompany",
    kind: "diagnostic",
    classId: "mage",
    deck: [
      ...copies(1, "undead.coffinLidSkater", "common"),
      ...copies(1, "undead.rattleknife", "common"),
      ...copies(2, "undead.chatteringCohort", "uncommon"),
      ...copies(1, "undead.paleGalloper", "uncommon"),
      ...copies(1, "undead.rimeEyeReaper", "uncommon"),
      ...copies(1, "undead.winterMaw", "rare"),
      ...copies(2, "orc.scrapRaider", "common"),
      ...copies(1, "orc.howlingCharger", "uncommon"),
      ...copies(1, "orc.cinderhornBreaker", "uncommon"),
      ...copies(1, "mage.fireball", "common"),
      ...copies(1, "mage.frostBolt", "common"),
      ...copies(1, "mage.flameWave", "uncommon"),
    ],
  },
  {
    id: "vanguardFull",
    kind: "diagnostic",
    classId: "warrior",
    deck: [
      ...copies(1, "human.townBarricade", "common"),
      ...copies(1, "human.militiaRecruit", "common"),
      ...copies(1, "human.shieldbearer", "common"),
      ...copies(2, "human.crossbowGuard", "common"),
      ...copies(1, "human.halberdier", "common"),
      ...copies(1, "human.bridgePikeman", "uncommon"),
      ...copies(1, "human.bannerChaplain", "uncommon"),
      ...copies(1, "human.kingsCourier", "rare"),
      ...copies(1, "human.dawnReliquary", "rare"),
      ...copies(1, "warrior.warDrums", "uncommon"),
      ...copies(1, "warrior.shieldWall", "common"),
      ...copies(1, "warrior.spearThrow", "uncommon"),
    ],
  },
  {
    id: "raidersFull",
    kind: "diagnostic",
    classId: "mage",
    deck: [
      ...copies(1, "orc.badlandRunt", "common"),
      ...copies(2, "orc.scrapRaider", "common"),
      ...copies(1, "orc.tuskBrute", "common"),
      ...copies(1, "orc.cinderhornBreaker", "uncommon"),
      ...copies(1, "orc.warhowlerDrummer", "uncommon"),
      ...copies(1, "orc.skyreaver", "uncommon"),
      ...copies(1, "orc.ashspitHunter", "rare"),
      ...copies(1, "orc.mesaPitFighter", "rare"),
      ...copies(1, "mage.fireball", "common"),
      ...copies(1, "mage.frostBolt", "common"),
      ...copies(1, "mage.flameWave", "uncommon"),
    ],
  },
  {
    id: "humanHeavy",
    kind: "diagnostic",
    classId: "warrior",
    deck: [
      ...copies(2, "human.halberdier", "common"),
      ...copies(1, "human.gateWarden", "uncommon"),
      ...copies(1, "human.bridgePikeman", "uncommon"),
      ...copies(1, "human.dawnCleric", "uncommon"),
      ...copies(2, "human.riverKnight", "uncommon"),
      ...copies(2, "human.kingsCourier", "rare"),
      ...copies(1, "human.paviseArbalist", "rare"),
    ],
  },
  {
    id: "humanLight",
    kind: "diagnostic",
    classId: "warrior",
    deck: [
      ...copies(3, "human.militiaRecruit", "common"),
      ...copies(1, "human.townBarricade", "common"),
      ...copies(3, "human.shieldbearer", "common"),
      ...copies(3, "human.crossbowGuard", "common"),
      ...copies(2, "human.halberdier", "common"),
      ...copies(1, "human.bannerChaplain", "uncommon"),
      ...copies(1, "human.dawnCleric", "uncommon"),
    ],
  },
  {
    id: "serAldricStonewall",
    kind: "diagnostic",
    classId: "warrior",
    deck: [
      ...copies(1, "human.gateWarden", "uncommon"),
      ...copies(1, "human.shieldbearer", "common"),
      ...copies(2, "human.crossbowGuard", "common"),
      ...copies(2, "human.halberdier", "common"),
      ...copies(1, "human.dawnCleric", "uncommon"),
      ...copies(1, "human.riverKnight", "uncommon"),
      ...copies(1, "warrior.shieldWall", "common"),
      ...copies(1, "warrior.shieldBash", "common"),
      ...copies(1, "warrior.callToArms", "rare"),
      ...copies(1, "human.serAldricStonewall", "legendary"),
    ],
  },
  {
    id: "ashcallerGrosh",
    kind: "diagnostic",
    classId: "mage",
    deck: [
      ...copies(1, "orc.packStalker", "uncommon"),
      ...copies(2, "orc.scrapRaider", "common"),
      ...copies(2, "orc.emberShaman", "common"),
      ...copies(2, "orc.skyreaver", "uncommon"),
      ...copies(1, "orc.cinderhornBreaker", "uncommon"),
      ...copies(1, "mage.frostBolt", "common"),
      ...copies(1, "mage.fireball", "common"),
      ...copies(1, "mage.frostShards", "common"),
      ...copies(1, "orc.ashcallerGrosh", "legendary"),
    ],
  },
  {
    id: "grixRatwhistle",
    kind: "diagnostic",
    classId: "ranger",
    deck: [
      ...copies(1, "goblin.ankleSnatcher", "common"),
      ...copies(2, "goblin.junkSlinger", "common"),
      ...copies(1, "goblin.tunnelSaboteur", "common"),
      ...copies(1, "goblin.scrapPlateGuard", "common"),
      ...copies(2, "goblin.greaseTrapper", "uncommon"),
      ...copies(1, "goblin.mineSapper", "rare"),
      ...copies(2, "ranger.pinningShot", "common"),
      ...copies(1, "ranger.skybreaker", "uncommon"),
      ...copies(1, "goblin.grixRatwhistle", "legendary"),
    ],
  },
  {
    id: "gorehornRedMaw",
    kind: "diagnostic",
    classId: "warrior",
    deck: [
      ...copies(2, "feral.bristlebackBoar", "common"),
      ...copies(1, "feral.frostfangLynx", "common"),
      ...copies(1, "feral.caveBear", "common"),
      ...copies(1, "feral.webSpitter", "common"),
      ...copies(1, "feral.cragRhino", "uncommon"),
      ...copies(1, "feral.frostElkMatriarch", "uncommon"),
      ...copies(1, "warrior.shieldWall", "common"),
      ...copies(1, "warrior.warDrums", "uncommon"),
      ...copies(1, "warrior.callToArms", "rare"),
      ...copies(1, "feral.gorehornRedMaw", "legendary"),
    ],
  },
  {
    id: "wardenSaelith",
    kind: "diagnostic",
    classId: "ranger",
    deck: [
      ...copies(1, "elf.rootboundGuard", "common"),
      ...copies(2, "elf.brambleDuelist", "common"),
      ...copies(2, "elf.fernwingCourier", "common"),
      ...copies(1, "elf.thornlineArcher", "uncommon"),
      ...copies(1, "elf.gladeTurnblade", "uncommon"),
      ...copies(1, "elf.brambleNest", "uncommon"),
      ...copies(1, "ranger.pinningShot", "common"),
      ...copies(1, "ranger.warningShot", "common"),
      ...copies(1, "ranger.huntersFocus", "rare"),
      ...copies(1, "elf.wardenSaelith", "legendary"),
    ],
  },
  {
    id: "paleCantorYsolde",
    kind: "diagnostic",
    classId: "priest",
    deck: [
      ...copies(1, "undead.hushbow", "common"),
      ...copies(1, "undead.graveBellTender", "common"),
      ...copies(2, "undead.chatteringCohort", "uncommon"),
      ...copies(1, "undead.ossuaryPiper", "uncommon"),
      ...copies(1, "undead.coffinLancer", "rare"),
      ...copies(1, "undead.lanternWidow", "rare"),
      ...copies(1, "undead.sirOdoLastTaxman", "epic"),
      ...copies(1, "undead.boneRampart", "epic"),
      ...copies(1, "priest.prayerOfHealing", "uncommon"),
      ...copies(1, "priest.radiantStrike", "common"),
      ...copies(1, "priest.blessingOfLight", "common"),
      ...copies(1, "undead.paleCantorYsolde", "legendary"),
    ],
  },
];
