import { existsSync } from "node:fs";
import path from "node:path";

import type { CardDefinition, RaceId } from "@workspace/rules";
import {
  CARDS,
  KEYWORD_ACTIVATES,
  RACE_KEYWORDS,
  RANKS,
} from "@workspace/rules";
import { Predicate } from "effect";
import { describe, expect, it } from "vitest";

import { initI18n } from "@/core/libs/i18n/init";
import type { LanguageMessages } from "@/core/libs/i18n/init";
import enUS from "@/core/libs/i18n/locales/en-US";
import idID from "@/core/libs/i18n/locales/id-ID";
import type { TextRef } from "@/features/battle/card-text";
import {
  cardText,
  FLAG_KEYWORDS,
  KEYWORDS,
  resolveText,
  unitStatusText,
  VALUE_KEYWORDS,
} from "@/features/battle/card-text";
import { STATUS_ORDER } from "@/features/battle/scene/status-visuals";
import { CLASSES_WITH_CARDS, RACES_WITH_CARDS } from "@/features/deck/deck";
import type { Entry, EntryId, SearchItem } from "@/features/handbook/handbook";
import {
  ALIASED_ENTRIES,
  aliasKey,
  CHAPTER_ICONS,
  chapterEntries,
  CHAPTERS,
  damageEntryId,
  ENTRIES,
  FIRST_ENTRY,
  firstTokenRank,
  getEntry,
  keywordEntryId,
  keywordIcon,
  nameAliasKeys,
  openPlace,
  RANK_TABLE,
  rankTableKeywords,
  searchEntries,
  showChapter,
  showEntry,
  splitAliases,
  statusEntryId,
  summonersAt,
  TOKEN_GALLERY,
  tokenGallery,
  toEntryId,
} from "@/features/handbook/handbook";
import type { DiagramId } from "@/features/handbook/handbook-diagrams";
import { DIAGRAMS } from "@/features/handbook/handbook-diagrams";
import { openFromBar, openFromLink } from "@/features/handbook/handbook.atoms";

const catalogs = {
  "en-us": enUS,
  "id-id": idID,
} satisfies Record<string, LanguageMessages>;

type Locale = keyof typeof catalogs;

const LOCALES: readonly Locale[] = ["en-us", "id-id"];

/** A message or a group of messages in a Message Catalog. */
type CatalogNode = LanguageMessages[string];

const isMessage = (node: CatalogNode) =>
  Predicate.isString(node) || Array.isArray(node);

const lookup = (
  catalog: LanguageMessages,
  key: string
): CatalogNode | undefined => {
  let node: CatalogNode | undefined = catalog;
  for (const part of key.split(".")) {
    node = node === undefined || isMessage(node) ? undefined : node[part];
  }
  return node;
};

const keysUnder = (catalog: LanguageMessages, key: string): string[] => {
  const node = lookup(catalog, key);
  return node === undefined || isMessage(node) ? [] : Object.keys(node);
};

const translator = (locale: Locale) => {
  const { t } = initI18n({
    locale,
    fallbackLocale: [],
    translations: catalogs,
  });
  // SAFETY: the keys come from game data, as in `useGameText`.
  return (key: string, args?: Record<string, string | number>) =>
    t(key as never, args as never);
};

const textIn = (locale: Locale) => {
  const translate = translator(locale);
  return (ref: TextRef) => resolveText(translate, ref);
};

/** The text of the first line of an Entry: the rule of a Keyword. */
const ruleText = (id: EntryId, locale: Locale = "en-us") => {
  const [ref] = getEntry(id).body;
  return ref && textIn(locale)(ref);
};

const allRefs = (ref: TextRef): TextRef[] => [
  ref,
  ...Object.values(ref.args ?? {}).flatMap((value) =>
    Predicate.isString(value) || Predicate.isNumber(value) ? [] : allRefs(value)
  ),
];

const entryRefs = (entry: Entry): TextRef[] =>
  [entry.name, ...entry.body].flatMap(allRefs);

const searchItems = (locale: Locale): SearchItem[] => {
  const text = textIn(locale);
  const translate = translator(locale);
  return ENTRIES.map((entry) => ({
    id: entry.id,
    name: text(entry.name),
    aliases: [
      ...(ALIASED_ENTRIES.has(entry.id)
        ? splitAliases(translate(aliasKey(entry.id)))
        : []),
      ...nameAliasKeys(entry.id).map((key) => translate(key)),
    ],
  }));
};

describe("ENTRIES", () => {
  it("has the 8 Chapters in the order that a new Player learns them, each with Entries", () => {
    expect(CHAPTERS).toEqual([
      "battle",
      "cards",
      "units",
      "keywords",
      "statuses",
      "kinds",
      "ranks",
      "progress",
    ]);
    for (const chapter of CHAPTERS) {
      expect(
        ENTRIES.some((entry) => entry.chapter === chapter),
        chapter
      ).toBe(true);
    }
    expect(ENTRIES.map((entry) => entry.chapter)).toEqual(
      ENTRIES.map((entry) => entry.chapter).toSorted(
        (a, b) => CHAPTERS.indexOf(a) - CHAPTERS.indexOf(b)
      )
    );
    expect(Object.keys(CHAPTER_ICONS)).toEqual([...CHAPTERS]);
  });

  it("starts at Chapter Battle, Entry Board", () => {
    expect(FIRST_ENTRY).toBe("board");
    expect(ENTRIES[0]?.id).toBe("board");
    expect(getEntry(FIRST_ENTRY).chapter).toBe("battle");
  });

  it("gives each Entry one ID and one Chapter, and links only to other Entries", () => {
    const ids = ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of ENTRIES) {
      for (const link of entry.seeAlso) {
        expect(toEntryId(link), `${entry.id} → ${link}`).toBe(link);
        expect(link).not.toBe(entry.id);
      }
    }
    // SAFETY: a wrong ID on purpose, to test the error.
    expect(() => getEntry("keywordNope" as EntryId)).toThrow(/keywordNope/u);
    expect(toEntryId("keywordNope")).toBeNull();
    expect(toEntryId(7)).toBeNull();
  });

  it("has an Entry only for a feature in the game: the Races and Classes that have cards", () => {
    const kinds = ENTRIES.filter((entry) => entry.chapter === "kinds").map(
      (entry) => entry.id
    );
    for (const race of RACES_WITH_CARDS) {
      expect(kinds).toContain(`race${race[0]?.toUpperCase()}${race.slice(1)}`);
    }
    expect(kinds.filter((id) => id.startsWith("race")).length).toBe(
      RACES_WITH_CARDS.length + 1
    );
    expect(kinds.filter((id) => id.startsWith("class")).length).toBe(
      CLASSES_WITH_CARDS.length + 1
    );
  });

  it("names the Race Keyword of each Race in its Entry and links to it (ADR-0025)", () => {
    for (const race of RACES_WITH_CARDS) {
      // SAFETY: the first letter in upper case is the definition of `Capitalize`.
      const name = (race.charAt(0).toUpperCase() +
        race.slice(1)) as Capitalize<RaceId>;
      const entry = getEntry(`race${name}`);
      const keyword = getEntry(keywordEntryId(RACE_KEYWORDS[race]));
      expect(entry.seeAlso, race).toContain(keyword.id);
      for (const locale of LOCALES) {
        const text = textIn(locale);
        expect(
          entry.body.map(text).join("\n\n"),
          `${race} ${locale}`
        ).toContain(text(keyword.name));
      }
    }
    expect(textIn("en-us")(getEntry("raceGoblin").body[1] ?? { key: "" })).toBe(
      "Race Keyword: Sabotage N. Only a Unit of this Race can have it."
    );
  });
});

describe("Entries of Keywords, Statuses and Damage Types", () => {
  it("has an Entry for each Keyword, with the rule key of the Details Panel", () => {
    expect(KEYWORDS).toHaveLength(40);
    for (const card of CARDS) {
      const text = cardText(card.id, card.baseRank);
      if (text.kind !== "creature") {
        continue;
      }
      for (const line of text.keywords) {
        const entry = getEntry(keywordEntryId(line.keyword));
        expect(entry.chapter).toBe("keywords");
        expect(entry.name.key).toBe(line.name.key);
        expect(entry.body[0]?.key).toBe(line.rule.key);
      }
    }
    for (const keyword of KEYWORDS) {
      expect(getEntry(keywordEntryId(keyword)).chapter).toBe("keywords");
    }
  });

  it("has an Entry for each Status, with the name and rule keys of the Details Panel", () => {
    const lines = unitStatusText({
      bonusBulwark: 0,
      bonusBulwarkTurns: 0,
      bonusAttack: 0,
      bonusAttackTurns: 0,
      bonusRange: 0,
      bonusRangeTurns: 0,
      burn: 2,
      frozen: true,
      paralyzed: true,
      entangled: true,
      ward: 4,
      steadfast: true,
      hobbled: 1,
      bleeding: 1,
      grounded: 2,
      poisoned: 3,
      exposed: 2,
      exposedTurns: 2,
      rallyBonus: 0,
      swarmBonus: 0,
      reborn: false,
    });
    expect(lines.map((line) => line.status).toSorted()).toEqual(
      [...STATUS_ORDER].toSorted()
    );
    for (const line of lines) {
      if (
        line.status === "bonusBulwark" ||
        line.status === "bonusAttack" ||
        line.status === "bonusRange" ||
        line.status === "rallyBonus" ||
        line.status === "swarmBonus" ||
        line.status === "reborn"
      ) {
        continue;
      }
      const entry = getEntry(statusEntryId(line.status));
      expect(entry.chapter).toBe("statuses");
      expect(entry.name.key).toBe(line.name.key);
      expect(entry.body.map((ref) => ref.key)).toEqual([line.rule.key]);
      expect(entry.icon).toEqual({ kind: "status", status: line.status });
    }
  });

  it("gives each Keyword Entry an icon: the Status icon for a Keyword that is a Status, else its own art", () => {
    const statusKeywords = new Set(["bleed", "entangle", "hobble", "poison"]);
    for (const keyword of KEYWORDS) {
      const entry = getEntry(keywordEntryId(keyword));
      expect(entry.icon, keyword).toEqual(keywordIcon(keyword));
      if (statusKeywords.has(keyword)) {
        expect(entry.icon, keyword).toEqual({
          kind: "status",
          status: keyword,
        });
      } else {
        expect(entry.icon, keyword).toEqual({ kind: "keyword", keyword });
        expect(
          existsSync(
            path.join(
              import.meta.dirname,
              "../../../public/keywords",
              `${keyword}.webp`
            )
          ),
          keyword
        ).toBe(true);
      }
    }
  });

  it("gives each Damage Type a rule in its Entry, and Physical a text of its own", () => {
    for (const card of CARDS) {
      if (card.kind !== "creature") {
        continue;
      }
      const entry = getEntry(damageEntryId(card.damageType));
      expect(entry.chapter, card.id).toBe("statuses");
      expect(entry.body, card.id).toHaveLength(1);
    }
    for (const damageType of ["fire", "frost", "holy", "lightning"] as const) {
      expect(getEntry(damageEntryId(damageType)).body).toEqual([
        { key: `keywordRules.${damageType}` },
      ]);
    }
    expect(getEntry("damagePhysical").body).toEqual([
      { key: "handbook.entries.damagePhysical" },
    ]);
  });

  it("shows N for the value of a value Keyword", () => {
    const text = textIn("en-us");
    const charge = getEntry("keywordCharge");
    expect(text(charge.name)).toBe("Charge N");
    expect(text(charge.body[0] ?? charge.name)).toBe(
      "+N Speed in the Turn when you summon this Unit."
    );
    expect(text(getEntry("keywordFlying").name)).toBe("Flying");
    expect(text(getEntry("keywordSwarm").name)).toBe("Swarm N");
    expect(text(getEntry("statusPoison").name)).toBe("Poison N");
    expect(text(getEntry("statusFreeze").name)).toBe("Frozen");
  });

  it("counts N Turns and N Squares in the rules of Bleed, Hobble and Knockback (#198)", () => {
    expect(ruleText("keywordBleed")).toBe(
      "The enemy Unit it hits gets half of each heal, rounded down, for N Turns. Retaliate does not apply Bleed."
    );
    expect(ruleText("keywordHobble")).toBe(
      "The enemy Unit it hits has a maximum Speed of 1 for N Turns. Retaliate does not apply Hobble."
    );
    expect(ruleText("keywordKnockback")).toBe(
      "Pushes the enemy Unit it hits N Squares back. Retaliate does not apply Knockback."
    );
    expect(ruleText("keywordKnockback", "id-id")).toBe(
      "Mendorong Unit musuh yang diserangnya N Petak ke belakang. Balas tidak menerapkan Hentakan."
    );
  });
});

describe("the Keyword Plate line (#75)", () => {
  const activated = new Set(
    Object.entries(KEYWORD_ACTIVATES)
      .filter(([, active]) => active)
      .map(([keyword]) => keyword)
  );

  it("says in each Keyword that occurs in a Battle that its name shows over the Unit", () => {
    expect(activated.size).toBe(29);
    for (const keyword of KEYWORDS) {
      const keys = getEntry(keywordEntryId(keyword)).body.map((ref) => ref.key);
      expect(keys).toEqual(
        activated.has(keyword)
          ? [`keywordRules.${keyword}`, "handbook.keywordPlate"]
          : [`keywordRules.${keyword}`]
      );
    }
  });

  it("has the line in both Message Catalogs", () => {
    const line = getEntry("keywordSwarm").body[1] ?? { key: "" };
    expect(textIn("en-us")(line)).toBe(
      "When a Keyword occurs in a Battle, its name shows over the Unit."
    );
    expect(textIn("id-id")(line)).toBe(
      "Saat sebuah Kata Kunci terjadi dalam Pertempuran, namanya muncul di atas Unit."
    );
  });
});

describe("the Entries of Summon X and Token", () => {
  it("shows X for the Token of Summon, and links Summon and Token", () => {
    const text = textIn("en-us");
    const summon = getEntry("keywordSummon");
    expect(text(summon.name)).toBe("Summon X");
    expect(text(summon.body[0] ?? summon.name)).toContain(
      "a Token X of the same Rank also appears"
    );
    expect(summon.seeAlso).toContain("token");
    const token = getEntry("token");
    expect(token.chapter).toBe("units");
    expect(text(token.name)).toBe("Token");
    expect(token.seeAlso).toContain("keywordSummon");
    expect(text(getEntry("keywordRebirth").name)).toBe("Rebirth");
    expect(textIn("id-id")(summon.name)).toBe("Panggil X");
  });
});

describe("the Token gallery", () => {
  it("shows the Token gallery in the Token Entry only", () => {
    expect(getEntry("token").value).toBe("tokenGallery");
    expect(
      ENTRIES.filter((entry) => entry.value === "tokenGallery").map(
        (entry) => entry.id
      )
    ).toEqual(["token"]);
  });

  it("lists each Token that a card summons, with its summoners in card order", () => {
    expect(
      TOKEN_GALLERY.map((token) => ({
        tokenId: token.tokenId,
        summoners: token.summoners.map((card) => card.id),
      }))
    ).toEqual([
      {
        tokenId: "token.skeleton",
        summoners: ["undead.hushbow", "undead.graveBellTender"],
      },
      { tokenId: "token.restlessWisp", summoners: ["undead.lanternWidow"] },
    ]);
  });

  it("leaves out a Token that no card summons", () => {
    const noWidow = CARDS.filter((card) => card.id !== "undead.lanternWidow");
    expect(tokenGallery(noWidow).map((token) => token.tokenId)).toEqual([
      "token.skeleton",
    ]);
  });

  it("gives a Token only the summoners that exist at the Rank", () => {
    const [skeleton, wisp] = TOKEN_GALLERY;
    if (!(skeleton && wisp)) {
      throw new Error("The gallery has 2 Tokens");
    }
    expect(firstTokenRank(skeleton)).toBe("common");
    expect(firstTokenRank(wisp)).toBe("rare");
    expect(summonersAt(wisp, "uncommon")).toEqual([]);
    expect(summonersAt(wisp, "rare").map((card) => card.id)).toEqual([
      "undead.lanternWidow",
    ]);
    for (const rank of RANKS) {
      expect(summonersAt(skeleton, rank)).toHaveLength(2);
    }
  });

  it("finds the Token Entry by a Token name in each Locale", () => {
    expect(searchEntries("skeleton", searchItems("en-us"))[0]).toEqual({
      id: "token",
      alias: "Skeleton",
    });
    expect(searchEntries("wisp", searchItems("en-us"))[0]).toEqual({
      id: "token",
      alias: "Restless Wisp",
    });
    expect(searchEntries("kerangka", searchItems("id-id"))[0]).toEqual({
      id: "token",
      alias: "Kerangka",
    });
  });
});

describe("rankTableKeywords", () => {
  it("finds the Keywords that follow the shared Rank table in the card data", () => {
    expect([...rankTableKeywords(CARDS)].toSorted()).toEqual([
      "charge",
      "knockback",
    ]);
  });

  it("gives the shared table to those Keywords, and no table to the other value Keywords", () => {
    const table = rankTableKeywords(CARDS);
    for (const keyword of VALUE_KEYWORDS) {
      expect(getEntry(keywordEntryId(keyword)).value, keyword).toBe(
        table.has(keyword) ? "rankTable" : "card"
      );
    }
    for (const keyword of FLAG_KEYWORDS) {
      expect(getEntry(keywordEntryId(keyword)).value, keyword).toBeUndefined();
    }
    expect(RANK_TABLE).toEqual([
      { rank: "common", value: 1 },
      { rank: "uncommon", value: 1 },
      { rank: "rare", value: 1 },
      { rank: "epic", value: 2 },
      { rank: "legendary", value: 3 },
    ]);
  });

  it("moves a Keyword out of the table when one card gives it another value", () => {
    const charger = CARDS.find(
      (card) => card.kind === "creature" && card.keywords.charge !== undefined
    );
    if (charger?.kind !== "creature") {
      throw new Error("No card has Charge");
    }
    const odd: CardDefinition = {
      ...charger,
      id: "test.oddCharger",
      keywords: { charge: 2 },
    };
    expect(rankTableKeywords([...CARDS, odd]).has("charge")).toBe(false);
    expect(rankTableKeywords([]).size).toBe(0);
  });
});

describe("the Message Catalogs", () => {
  it("have each key that an Entry uses, in en-US and id-ID", () => {
    const keys = new Set<string>();
    for (const entry of ENTRIES) {
      for (const ref of entryRefs(entry)) {
        keys.add(ref.key);
      }
      if (ALIASED_ENTRIES.has(entry.id)) {
        keys.add(aliasKey(entry.id));
      }
    }
    for (const chapter of CHAPTERS) {
      keys.add(`handbook.chapter.${chapter}.name`);
      keys.add(`handbook.chapter.${chapter}.short`);
    }
    for (const locale of LOCALES) {
      for (const key of keys) {
        const node = lookup(catalogs[locale], key);
        expect(node !== undefined && isMessage(node), `${locale} ${key}`).toBe(
          true
        );
      }
    }
  });

  it("have no Handbook text that no Entry uses", () => {
    const ids = new Set<string>(ENTRIES.map((entry) => entry.id));
    for (const locale of LOCALES) {
      const catalog = catalogs[locale];
      for (const id of keysUnder(catalog, "handbook.aliases")) {
        const entry = toEntryId(id);
        expect(
          entry !== null && ALIASED_ENTRIES.has(entry),
          `${locale} alias ${id}`
        ).toBe(true);
      }
      for (const group of ["names", "entries"]) {
        for (const id of keysUnder(catalog, `handbook.${group}`)) {
          // The Races and Classes that have no cards yet keep their text.
          const later = /^(?:race|class)[A-Z]/u.test(id);
          expect(ids.has(id) || later, `${locale} ${group} ${id}`).toBe(true);
        }
      }
      expect(keysUnder(catalog, "handbook.names")).toEqual(
        keysUnder(catalogs["en-us"], "handbook.names")
      );
      expect(keysUnder(catalog, "handbook.entries")).toEqual(
        keysUnder(catalogs["en-us"], "handbook.entries")
      );
      expect(keysUnder(catalog, "handbook.aliases")).toEqual(
        keysUnder(catalogs["en-us"], "handbook.aliases")
      );
    }
  });

  it("give each Entry a different name in each Locale, so that the list is clear", () => {
    for (const locale of LOCALES) {
      const text = textIn(locale);
      const byChapter = new Map<string, Set<string>>();
      for (const entry of ENTRIES) {
        const names = byChapter.get(entry.chapter) ?? new Set();
        const name = text(entry.name);
        expect(names.has(name), `${locale} ${name}`).toBe(false);
        names.add(name);
        byChapter.set(entry.chapter, names);
      }
    }
  });

  it("put the values of the rules into the text", () => {
    const text = textIn("en-us");
    const body = (id: EntryId) =>
      getEntry(id)
        .body.map((ref) => text(ref))
        .join(" ");
    expect(body("handLimit")).toContain("8 cards at most");
    expect(body("summonZone")).toContain("Columns 1 to 3");
    expect(body("summonZone")).toContain("Columns 4 and 5");
    expect(body("suddenDeath")).toContain("From Turn 20");
    expect(body("recall")).toContain("from 7% at Common to 35% at Legendary");
    expect(body("rankCommon")).toContain("baseline for the Attack and HP");
    expect(body("rankCommon")).toContain(
      "1 Rank Gems on the frame. Attack and HP ×1. Skill Card Recall: 7%."
    );
    expect(body("rankRare")).toContain("Rare sits in the middle");
    expect(body("rankRare")).toContain(
      "3 Rank Gems on the frame. Attack and HP ×1.45. Skill Card Recall: 21%."
    );
    expect(
      getEntry("rankRare")
        .body.map((ref) => textIn("id-id")(ref))
        .join("")
    ).toContain("×1,45");
  });
});

const nameIn = (locale: Locale) => {
  const text = textIn(locale);
  return (entry: Entry) => text(entry.name);
};

describe("chapterEntries", () => {
  it("lists the Keywords as an index, in the order of their names in the Locale", () => {
    for (const locale of LOCALES) {
      const names = chapterEntries("keywords", nameIn(locale), locale).map(
        nameIn(locale)
      );
      expect(names).toHaveLength(40);
      expect(names).toEqual(
        names.toSorted((a, b) => a.localeCompare(b, locale))
      );
    }
    expect(chapterEntries("keywords", nameIn("en-us"), "en-us")[0]?.id).toBe(
      "keywordBleed"
    );
  });

  it("keeps the learning order in the other Chapters", () => {
    expect(
      chapterEntries("battle", nameIn("en-us"), "en-us")
        .slice(0, 3)
        .map((entry) => entry.id)
    ).toEqual(["board", "lane", "square"]);
    expect(
      chapterEntries("ranks", nameIn("id-id"), "id-id").map((entry) => entry.id)
    ).toEqual([
      "rank",
      ...RANKS.map((rank) => `rank${rank[0]?.toUpperCase()}${rank.slice(1)}`),
      "rankGems",
    ]);
  });

  it("lists the Statuses in two groups, the Buffs then the Debuffs, and the Damage Types in a third", () => {
    const statuses = chapterEntries("statuses", nameIn("en-us"), "en-us");
    const grouped = statuses.flatMap((entry) =>
      entry.group && entry.group !== "damageType"
        ? [[entry.id, entry.group]]
        : []
    );
    expect(statuses[0]?.id).toBe("status");
    expect(statuses[0]?.group).toBeUndefined();
    expect(
      statuses
        .filter((entry) => entry.group === "damageType")
        .map((entry) => entry.id)
    ).toEqual([
      "damageType",
      "damagePhysical",
      "damageFire",
      "damageFrost",
      "damageHoly",
      "damageLightning",
    ]);
    expect(grouped).toEqual([
      ["statusWard", "buff"],
      ["statusSteadfast", "buff"],
      ["statusFreeze", "debuff"],
      ["statusParalyze", "debuff"],
      ["statusBurn", "debuff"],
      ["statusPoison", "debuff"],
      ["statusEntangle", "debuff"],
      ["statusBleed", "debuff"],
      ["statusHobble", "debuff"],
      ["statusGrounded", "debuff"],
      ["statusExposed", "debuff"],
    ]);
    expect(nameIn("en-us")(getEntry("statusWard"))).toBe("Ward N");
    expect(nameIn("id-id")(getEntry("statusWard"))).toBe("Pelindung N");
    expect(nameIn("en-us")(getEntry("statusSteadfast"))).toBe("Steadfast");
    expect(nameIn("id-id")(getEntry("statusSteadfast"))).toBe("Teguh");
  });
});

describe("searchEntries", () => {
  it("finds an Entry by its name in the current Locale", () => {
    const hits = searchEntries("countdown", searchItems("en-us"));
    expect(hits[0]).toEqual({ id: "countdown", alias: null });
    expect(hits.map((hit) => hit.id)).toContain("countdownLimit");
    expect(searchEntries("hitung", searchItems("id-id"))[0]).toEqual({
      id: "countdown",
      alias: null,
    });
  });

  it("finds an Entry by the words of other games, and says which alias matched", () => {
    expect(searchEntries("mana", searchItems("en-us"))).toEqual([
      { id: "countdown", alias: "mana" },
      { id: "countdownLimit", alias: "mana cap" },
    ]);
    expect(searchEntries("rarity", searchItems("en-us"))).toEqual([
      { id: "rank", alias: "rarity" },
    ]);
    expect(searchEntries("Spell", searchItems("en-us"))[0]).toEqual({
      id: "skillCard",
      alias: "spell",
    });
    expect(searchEntries("minion", searchItems("en-us"))[0]).toEqual({
      id: "creatureCard",
      alias: "minion card",
    });
    expect(searchEntries("debuff", searchItems("id-id"))).toEqual([
      { id: "status", alias: "debuff" },
    ]);
    expect(searchEntries("biaya", searchItems("id-id"))[0]).toEqual({
      id: "countdown",
      alias: "biaya",
    });
  });

  it("puts a name match before an alias match, and a word start before a match in a word", () => {
    const items: SearchItem[] = [
      { id: "lane", name: "Lane", aliases: ["mana"] },
      { id: "square", name: "Remana", aliases: [] },
      { id: "column", name: "Mana Column", aliases: [] },
    ];
    expect(searchEntries("mana", items).map((hit) => hit.id)).toEqual([
      "column",
      "square",
      "lane",
    ]);
  });

  it("ignores case, accents and extra spaces, and finds nothing for an empty search", () => {
    const items: SearchItem[] = [
      { id: "board", name: "Énergie Board", aliases: ["big   field"] },
    ];
    expect(searchEntries("  energie ", items)).toEqual([
      { id: "board", alias: null },
    ]);
    expect(searchEntries("BIG FIELD", items)).toEqual([
      { id: "board", alias: "big   field" },
    ]);
    expect(searchEntries("   ", items)).toEqual([]);
    expect(searchEntries("zzz", searchItems("en-us"))).toEqual([]);
  });

  it("reads a list of aliases from one string", () => {
    expect(splitAliases("mana, cost ,, cooldown")).toEqual([
      "mana",
      "cost",
      "cooldown",
    ]);
  });
});

describe("the place in the Handbook", () => {
  it("opens at the list from the bars, and at the Entry page from a link", () => {
    expect(openPlace(openFromBar("statusBurn"))).toEqual({
      chapter: "statuses",
      entry: "statusBurn",
      page: "list",
    });
    expect(openPlace(openFromLink("keywordCharge"))).toEqual({
      chapter: "keywords",
      entry: "keywordCharge",
      page: "entry",
    });
  });

  it("opens the page of an Entry from the list, a search result or a link", () => {
    expect(showEntry("coin")).toEqual({
      chapter: "progress",
      entry: "coin",
      page: "entry",
    });
  });

  it("keeps the open Entry when its Chapter tab is selected, else opens the first Entry", () => {
    const place = showEntry("lane");
    expect(showChapter(place, "battle", "board")).toEqual({
      chapter: "battle",
      entry: "lane",
      page: "list",
    });
    expect(showChapter(place, "ranks", "rank")).toEqual({
      chapter: "ranks",
      entry: "rank",
      page: "list",
    });
  });
});

describe("DIAGRAMS", () => {
  const diagramIds: DiagramId[] = [
    "summonZone",
    "front",
    "movement",
    "flying",
    "knockback",
    "trample",
    "pivot",
    "wall",
    "ranged",
    "firstStrike",
    "dungeon",
  ];

  it("belongs to about 10 Entries, one Entry each", () => {
    expect(Object.keys(DIAGRAMS).toSorted()).toEqual(diagramIds.toSorted());
    for (const id of diagramIds) {
      expect(
        ENTRIES.filter((entry) => entry.diagram === id).map(
          (entry) => entry.id
        ),
        id
      ).toHaveLength(1);
    }
  });

  it("keeps each Unit, arrow and tint on the strip, with one Unit in a Square", () => {
    for (const id of diagramIds) {
      const { lanes, columns, units, arrows, zones } = DIAGRAMS[id];
      const squares = new Set<string>();
      for (const unit of units) {
        expect(unit.lane, id).toBeGreaterThanOrEqual(0);
        expect(unit.lane, id).toBeLessThan(lanes);
        expect(unit.column, id).toBeGreaterThanOrEqual(1);
        expect(unit.column, id).toBeLessThanOrEqual(columns);
        const square = `${unit.lane}:${unit.column}`;
        expect(squares.has(square), `${id} ${square}`).toBe(false);
        squares.add(square);
      }
      for (const arrow of arrows) {
        expect(arrow.lane, id).toBeLessThan(lanes);
        for (const end of [arrow.from, arrow.to]) {
          expect(end, id).toBeGreaterThanOrEqual(0);
          expect(end, id).toBeLessThanOrEqual(columns + 1);
        }
        expect(arrow.from, id).not.toBe(arrow.to);
      }
      for (const zone of zones) {
        expect(zone.from, id).toBeGreaterThanOrEqual(1);
        expect(zone.to, id).toBeLessThanOrEqual(columns);
      }
    }
  });
});
