import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";

import { ROOT } from "../../creature-art/concepts.ts";
import contracts from "../source-contracts.json";
import {
  mountViewPromptOf,
  PROPORTION_RULES,
  promptFileOf,
  propSheetBriefOf,
  setupPromptOf,
  viewPromptOf,
} from "./prompts.ts";
import {
  poseGroupOf,
  heldItemsOf,
  mountFileOf,
  mountOf,
  paletteLimitOf,
  PROP_VIEWS,
  propFileOf,
  propViewsOf,
  propsRowOf,
  sourceOf,
  cardBodyOf,
  unitsOf,
  VIEWS,
} from "./turnaround.ts";

const units = unitsOf();
const unit = (name: string) => {
  const found = units.find((each) => each.name === name);
  if (!found) {
    throw new Error(name);
  }
  return found;
};

describe("the Turnaround prompts", () => {
  test("cover each Unit Model and its card painting", () => {
    expect(units.map(({ name }) => `${name}.glb`).toSorted()).toEqual(
      Object.keys(contracts).toSorted()
    );
    expect(
      units.filter((each) => !existsSync(path.join(ROOT, sourceOf(each))))
    ).toEqual([]);
  });

  test("give one prompt and one file name for each of the 5 views", () => {
    const file = promptFileOf(unit("warden-saelith"));

    for (const view of VIEWS) {
      expect(file).toContain(`## ${view} → save as \`${view}.png\``);
    }
    expect(file).toContain(sourceOf(unit("warden-saelith")));
  });

  test("turn to the right only in the three-quarter view", () => {
    const turning = VIEWS.filter((view) =>
      viewPromptOf(unit("warden-saelith"), view).includes("turns to the right")
    );

    expect(turning).toEqual(["three-quarter"]);
    expect(setupPromptOf(unit("warden-saelith"))).not.toContain(
      "turns to the right"
    );
  });

  test("ask for heroic proportions, so no figure looks like a chibi toy", () => {
    const rules = [
      ["ser-aldric-stonewall", PROPORTION_RULES.heroic],
      ["warden-saelith", PROPORTION_RULES.heroic],
      ["fuse-runner", PROPORTION_RULES.goblin],
      ["cave-troll", PROPORTION_RULES.card],
      ["crag-rhino", PROPORTION_RULES.card],
      ["bone-rampart", PROPORTION_RULES.card],
    ] as const;

    for (const [name, rule] of rules) {
      expect(setupPromptOf(unit(name))).toContain(rule);
    }
    expect(setupPromptOf(unit("river-knight"))).toContain(
      `${PROPORTION_RULES.heroic}\n- The mount keeps the body proportions of the card painting.`
    );
    for (const each of units) {
      expect(setupPromptOf(each)).not.toContain("with a large head. A");
    }
  });

  test("define the front of a fortification", () => {
    expect(viewPromptOf(unit("bone-rampart"), "front")).toContain(
      "A fortification shows its blocking face to the viewer, and its base is on the ground."
    );
  });

  test("leave out the scene of the card", () => {
    const setup = setupPromptOf(unit("bone-rampart"));

    expect(setup).not.toContain("Setting:");
    expect(setup).not.toContain("Pose:");
    expect(setup).toContain("Props: Rusted shields");
  });

  test("use the character sheet of a card that has one", () => {
    const withSheet = units.find(
      ({ concept }) =>
        "characterSheet" in concept && concept.characterSheet.length > 0
    );

    expect(withSheet && setupPromptOf(withSheet)).toContain("Character sheet:");
  });

  test.each(VIEWS.filter((view) => view !== "details"))(
    "ask a biped for a T-pose with empty hands in the %s view",
    (view) => {
      const prompt = viewPromptOf(unit("shieldbearer"), view);

      expect(prompt).toContain("T-pose");
      expect(prompt).toContain("palms down");
      expect(prompt).toContain("feet at shoulder width");
      expect(prompt).toContain("empty hands");
    }
  );

  test("keep worn items and take held items out of the hands", () => {
    const setup = setupPromptOf(unit("shieldbearer"));

    expect(setup).toContain(
      "Do not show these held items: short sword, large round shield."
    );
    expect(setup).toContain(
      "Armor, clothes and worn items (a quiver, a backpack, a scabbard) stay on the figure."
    );
  });

  test("give one Prop Sheet section for each held item, with 3 views", () => {
    const file = promptFileOf(unit("shieldbearer"));

    for (const { item } of heldItemsOf(unit("shieldbearer"))) {
      expect(file).toContain(`## Prop Sheet: ${item}`);
      for (const view of PROP_VIEWS) {
        expect(file).toContain(`save as \`${propFileOf(item, view)}.png\``);
      }
    }
    expect(file.match(/## Prop Sheet: /gu)).toHaveLength(2);
  });

  test("give an upright item a front, a side and a back view", () => {
    const sword = { item: "short sword", scale: "" };

    expect(propViewsOf(sword)).toEqual(["front", "side", "back"]);
    expect(propSheetBriefOf(sword, "front")).toContain("stands upright");
  });

  test("give a level item, such as a crossbow, a side, a top and a front view", () => {
    const crossbow = {
      item: "crossbow",
      scale: "",
      stance: "level" as const,
      detail: "It is loaded with one bolt.",
    };
    const briefs = propViewsOf(crossbow).map((view) =>
      propSheetBriefOf(crossbow, view)
    );

    expect(propViewsOf(crossbow)).toEqual(["side", "top", "front"]);
    for (const brief of briefs) {
      expect(brief).toContain("lies level");
      expect(brief).not.toContain("stands upright");
      expect(brief).toContain("It is loaded with one bolt.");
    }
    expect(new Set(briefs).size).toBe(3);
    expect(briefs[0]).toContain("does not rise above the stock");
    for (const brief of briefs) {
      expect(brief).toContain("The tips are behind the center of the bow");
    }
    expect(briefs[1]).toContain("from directly above");
    expect(briefs[2]).toContain("along the line of the bolt");
  });

  test("give an Illustration Cutout section: the front figure on alpha", () => {
    const file = promptFileOf(unit("shieldbearer"));

    expect(file).toContain("## Illustration Cutout → save as `cutout.png`");
    expect(file).toContain("transparent pixels");
    expect(file).toContain("Do not paint the figure again");
  });

  test("give no Prop Sheet section to a unit with no held item", () => {
    expect(heldItemsOf(unit("bone-rampart"))).toEqual([]);
    expect(promptFileOf(unit("bone-rampart"))).not.toContain("## Prop Sheet");
  });

  test("give a mounted unit a mount Turnaround section, with 5 views", () => {
    const rider = unit("rocket-barrel-rider");
    const file = promptFileOf(rider);

    expect(mountOf(rider)?.item).toBe("powder barrel");
    expect(file).toContain("## Mount Turnaround: powder barrel");
    for (const view of VIEWS) {
      expect(file).toContain(`save as \`${mountFileOf(view)}.png\``);
    }
    expect(file.match(/## Mount Turnaround: /gu)).toHaveLength(1);
  });

  test("ask the rider of a mounted unit to stand in a T-pose, off the mount", () => {
    const rider = unit("rocket-barrel-rider");
    const setup = setupPromptOf(rider);

    expect(setup).toContain(
      "The rider stands on the ground in a T-pose, with no mount under her or him. The powder barrel has its own mount Turnaround later in this conversation."
    );
    for (const view of VIEWS.filter((each) => each !== "details")) {
      const prompt = viewPromptOf(rider, view);

      expect(prompt).toContain("T-pose");
      expect(prompt).toContain("flat on the ground");
    }
  });

  test.each(VIEWS)(
    "show the mount alone, with no rider and no T-pose, in the %s view",
    (view) => {
      const rider = unit("rocket-barrel-rider");
      const mount = mountOf(rider);
      const prompt = mount ? mountViewPromptOf(rider, mount, view) : "";

      expect(prompt).toContain("Mount Turnaround: the powder barrel");
      expect(prompt).toContain("no rider");
      expect(prompt).not.toContain("T-pose");
    }
  );

  test("give no mount Turnaround section to a unit with no mount", () => {
    expect(mountOf(unit("shieldbearer"))).toBeUndefined();
    expect(promptFileOf(unit("shieldbearer"))).not.toContain(
      "## Mount Turnaround"
    );
  });

  test("take the pose group from the Body Plan of the Unit Spec", () => {
    expect(poseGroupOf(unit("shieldbearer"))).toBe("biped");
    expect(poseGroupOf(unit("cave-bear"))).toBe("quadruped");
    expect(poseGroupOf(unit("amberwing-dart"))).toBe("flyer");
    expect(poseGroupOf(unit("junk-walker"))).toBe("machine");
    expect(poseGroupOf(unit("bone-rampart"))).toBe("structure");
  });

  test("treat a unit with no Unit Spec as a biped", () => {
    expect(poseGroupOf({ name: "no-unit-spec" })).toBe("biped");
    expect(viewPromptOf(unit("banner-chaplain"), "front")).toContain("T-pose");
  });

  test.each(VIEWS.filter((view) => view !== "details"))(
    "ask a quadruped for a neutral stance in the %s view",
    (view) => {
      const prompt = viewPromptOf(unit("cave-bear"), view);

      expect(prompt).toContain("neutral stance");
      expect(prompt).toContain("four straight legs");
      expect(prompt).toContain("the head points forward");
      expect(prompt).not.toContain("T-pose");
    }
  );

  test.each(VIEWS.filter((view) => view !== "details"))(
    "ask a flyer for spread wings and legs down in the %s view",
    (view) => {
      const prompt = viewPromptOf(unit("amberwing-dart"), view);

      expect(prompt).toContain("wings fully spread");
      expect(prompt).toContain("the legs hang down");
      expect(prompt).not.toContain("T-pose");
    }
  );

  test("keep the body parts of a flyer and make a Prop Sheet of its lance", () => {
    const flyer = unit("amberwing-dart");
    const setup = setupPromptOf(flyer);

    expect(heldItemsOf(flyer).map(({ item }) => item)).toEqual(["thorn lance"]);
    expect(setup).toContain("Do not show these held items: thorn lance.");
    expect(setup).toContain(
      "Body parts (wings, horns, tails, vines) stay on the figure."
    );
    expect(promptFileOf(flyer).match(/## Prop Sheet: /gu)).toHaveLength(1);
  });

  test("give the banner of the Banner Chaplain a Prop Sheet", () => {
    const file = promptFileOf(unit("banner-chaplain"));

    expect(file).toContain("## Prop Sheet: sun-disc banner");
    expect(file.match(/## Prop Sheet: /gu)).toHaveLength(1);
  });

  test("keep the pose and the built-in weapon of a machine, with no Prop Sheet", () => {
    const machine = unit("junk-walker");
    const setup = setupPromptOf(machine);

    expect(heldItemsOf(machine)).toEqual([]);
    expect(setup).toContain(
      "A weapon or a tool that is built into the machine is part of it and stays."
    );
    expect(setup).not.toContain("Empty hands");
    for (const view of VIEWS.filter((each) => each !== "details")) {
      const prompt = viewPromptOf(machine, view);
      expect(prompt).toContain("the pose of the card painting, at rest");
      expect(prompt).not.toContain("T-pose");
      expect(prompt).not.toContain("empty hands");
    }
    expect(promptFileOf(machine)).not.toContain("## Prop Sheet");
  });

  test("keep the pose and the built-in parts of a structure, with no Prop Sheet", () => {
    const structure = unit("bone-rampart");

    expect(setupPromptOf(structure)).toContain(
      "A weapon or a part that is built into the structure is part of it and stays."
    );
    for (const view of VIEWS.filter((each) => each !== "details")) {
      expect(viewPromptOf(structure, view)).toContain(
        "the pose of the card painting, at rest"
      );
      expect(viewPromptOf(structure, view)).not.toContain("T-pose");
    }
    expect(promptFileOf(structure)).not.toContain("## Prop Sheet");
  });

  test.each([
    ["militia-recruit", ["pitchfork"]],
    ["crossbow-guard", ["crossbow"]],
    ["halberdier", ["halberd"]],
    ["dawn-cleric", ["staff"]],
    ["river-knight", ["lance"]],
    ["gate-warden", ["glaive"]],
    ["iron-bulwark", ["tower shield", "heavy mace"]],
    ["town-barricade", []],
    ["bridge-pikeman", ["long pike"]],
    ["kings-courier", ["short spear"]],
    ["pavise-arbalist", ["windlass crossbow", "ornate pavise"]],
    ["dawn-reliquary", []],
    ["marshal-elian-voss", ["command sword", "banner"]],
    ["ser-aldric-stonewall", ["tower shield", "short steel sword"]],
  ])("give each held item of the Human %s a Prop Sheet", (name, items) => {
    const human = unit(name);
    const row = propsRowOf(human).toLowerCase();

    expect(heldItemsOf(human).map(({ item }) => item)).toEqual(items);
    for (const item of items) {
      expect(row).toContain(item);
    }
    expect(promptFileOf(human).match(/## Prop Sheet: /gu) ?? []).toHaveLength(
      items.length
    );
  });

  test.each([
    ["rootbound-guard", ["leaf shield", "branch spear"]],
    ["bramble-duelist", ["thorn rapier"]],
    ["fernwing-courier", ["official parcel"]],
    ["mosspitcher-lookout", []],
    ["acorn-tender", ["crooked watering can", "pruning knife"]],
    ["glade-turnblade", ["crescent glaive"]],
    ["canopy-skirmisher", ["short spear"]],
    ["thornline-archer", ["recurved thorn bow", "poisoned arrow"]],
    ["dewkeeper", ["crystal bowl", "reed staff"]],
    ["bramble-nest", []],
    ["elderreed-dartmaster", ["reed blowpipe"]],
    ["seedwind-shepherd", ["seed sail", "ornate staff", "tiny baton"]],
    ["canopy-vinewarden", []],
    ["lethiel-first-gardener", ["luminous staff", "tiny ruler"]],
    ["warden-saelith", ["longbow", "green and amber arrow"]],
  ])("give each held item of the Elf %s a Prop Sheet", (name, items) => {
    const elf = unit(name);
    const row = propsRowOf(elf).toLowerCase();

    expect(heldItemsOf(elf).map(({ item }) => item)).toEqual(items);
    for (const item of items) {
      expect(row).toContain(item);
    }
    expect(promptFileOf(elf).match(/## Prop Sheet: /gu) ?? []).toHaveLength(
      items.length
    );
  });

  test.each([
    ["badland-runt", ["short bone knife"]],
    ["scrap-raider", ["cleaver", "sack"]],
    ["ember-shaman", ["large wooden ladle"]],
    ["howling-charger", ["orc war banner", "spiked round shield"]],
    ["skyreaver", ["glider wings", "long snatching hook"]],
    ["pack-stalker", ["hooked hand axe"]],
    ["tusk-brute", ["big wooden club"]],
    ["warchief-grukka", ["big double axe", "roast leg"]],
    ["bonestake-palisade", []],
    ["cinderhorn-breaker", ["battering ram"]],
    ["warhowler-drummer", ["bone stick"]],
    ["ashspit-hunter", ["iron fire tube"]],
    ["mesa-pit-fighter", []],
    ["pyreaxe-ravager", ["ember-grooved axe"]],
    ["warband-standard-bearer", ["hide banner"]],
    ["ashcaller-grosh", ["ash-caked staff"]],
  ])("give each held item of the Orc %s a Prop Sheet", (name, items) => {
    const orc = unit(name);
    const row = propsRowOf(orc).toLowerCase();

    expect(heldItemsOf(orc).map(({ item }) => item)).toEqual(items);
    for (const item of items) {
      expect(row).toContain(item);
    }
    expect(promptFileOf(orc).match(/## Prop Sheet: /gu) ?? []).toHaveLength(
      items.length
    );
    expect(mountOf(orc)).toBeUndefined();
  });

  test.each([
    ["ankle-snatcher", ["hook"]],
    ["fuse-runner", ["round black bomb"]],
    ["junk-slinger", ["sling"]],
    ["tunnel-saboteur", ["big pliers", "hourglass"]],
    ["scrap-plate-guard", ["cart-wheel shield", "short pick"]],
    ["sidestep-shiv", ["small knives"]],
    ["junk-barricade", []],
    ["bomb-lobber", ["racket"]],
    ["grease-trapper", ["mop", "bucket of black grease"]],
    ["mine-sapper", ["long pick"]],
    ["spyglass-sniper", ["long crossbow"]],
    ["junk-walker", []],
    ["grand-gearjammer", []],
    ["boss-snikkit", ["scepter"]],
    ["grix-ratwhistle", ["long rifle"]],
  ])("give each held item of the Goblin %s a Prop Sheet", (name, items) => {
    const goblin = unit(name);
    const row = propsRowOf(goblin).toLowerCase();

    expect(heldItemsOf(goblin).map(({ item }) => item)).toEqual(items);
    for (const item of items) {
      expect(row).toContain(item);
    }
    expect(promptFileOf(goblin).match(/## Prop Sheet: /gu) ?? []).toHaveLength(
      items.length
    );
  });

  test("give the long crossbow of the Spyglass Sniper a level, loaded Prop Sheet", () => {
    const [crossbow] = heldItemsOf(unit("spyglass-sniper"));

    expect(crossbow?.stance).toBe("level");
    expect(crossbow?.detail).toContain("loaded");
    expect(crossbow?.detail).toContain("spyglass");
  });

  test("put Boss Snikkit on the ground and give the mine-cart throne a mount Turnaround", () => {
    const snikkit = unit("boss-snikkit");

    expect(mountOf(snikkit)?.item).toBe("mine-cart throne");
    expect(propsRowOf(snikkit).toLowerCase()).toContain("mine-cart throne");
    expect(poseGroupOf(snikkit)).toBe("biped");
    expect(viewPromptOf(snikkit, "front")).toContain("T-pose");
    expect(promptFileOf(snikkit)).toContain(
      "## Mount Turnaround: mine-cart throne"
    );
  });

  test.each(["junk-walker", "grand-gearjammer"])(
    "keep the Goblin machine %s with its crew in the card pose, with no mount",
    (name) => {
      const machine = unit(name);

      expect(poseGroupOf(machine)).toBe("machine");
      expect(mountOf(machine)).toBeUndefined();
      expect(viewPromptOf(machine, "front")).not.toContain("T-pose");
    }
  );

  test.each([
    ["avalanche-yeti", "biped", []],
    ["boulder-tortoise", "quadruped", []],
    ["bristleback-boar", "quadruped", []],
    ["cave-troll", "biped", ["broken stalactite"]],
    ["crag-lizard", "quadruped", []],
    ["crag-rhino", "quadruped", ["broken shield"]],
    ["frost-elk-matriarch", "quadruped", []],
    ["frostfang-lynx", "quadruped", []],
    ["gorehorn-red-maw", "quadruped", []],
    ["mountain-colossus", "biped", []],
    ["old-frostmaw", "quadruped", []],
    ["rimebreath-drake", "flyer", []],
    ["tailsweep-basilisk", "quadruped", []],
    ["web-spitter", "quadruped", []],
    ["woolly-mammoth", "quadruped", []],
  ])(
    "give the Feral %s the pose group %s and a Prop Sheet for each held item",
    (name, group, items) => {
      const beast = unit(name);
      const row = propsRowOf(beast).toLowerCase();

      expect(poseGroupOf(beast)).toBe(group);
      expect(heldItemsOf(beast).map(({ item }) => item)).toEqual(items);
      for (const item of items) {
        expect(row).toContain(item);
      }
      expect(promptFileOf(beast).match(/## Prop Sheet: /gu) ?? []).toHaveLength(
        items.length
      );
      expect(mountOf(beast)).toBeUndefined();
    }
  );

  test.each(["avalanche-yeti", "cave-troll", "mountain-colossus"])(
    "give the Feral biped %s a T-pose with the proportions of the card",
    (name) => {
      const giant = unit(name);

      expect(viewPromptOf(giant, "front")).toContain("T-pose");
      expect(setupPromptOf(giant)).toContain(PROPORTION_RULES.card);
    }
  );

  test("tell the prompts that the Web Spitter stands on eight legs, not four", () => {
    const spider = unit("web-spitter");

    expect(cardBodyOf(spider)).toContain("eight legs");
    expect(setupPromptOf(spider)).toContain(`Body: ${cardBodyOf(spider)}`);
  });

  test.each([
    ["backwatch-bailiff", "biped", ["hooked polearm"]],
    ["bone-rampart", "structure", []],
    ["chattering-cohort", "biped", ["oversized sword"]],
    ["coffin-lancer", "biped", ["ornate lance", "coffin"]],
    ["coffin-lid-skater", "biped", ["coffin lid", "bent-spoon rudder"]],
    ["grave-bell-tender", "biped", ["large bell"]],
    ["graveyard-drudge", "biped", ["blunt shovel"]],
    ["hushbow", "biped", ["bow"]],
    ["lantern-widow", "biped", ["lantern", "empty tea cup"]],
    ["ossuary-piper", "biped", ["pipe bundle"]],
    ["pale-cantor-ysolde", "biped", ["silver hymn book"]],
    ["pale-galloper", "biped", []],
    ["rattleknife", "biped", ["chipped dinner knife"]],
    ["rime-eye-reaper", "biped", ["frosted grave scythe"]],
    ["sir-odo-last-taxman", "biped", ["quill lance", "ledger shield"]],
    ["winter-maw", "quadruped", []],
    ["skeleton", "biped", ["chipped sword", "round wooden lid"]],
    ["restless-wisp", "flyer", []],
  ])(
    "give the Undead %s the pose group %s and a Prop Sheet for each held item",
    (name, group, items) => {
      const undead = unit(name);
      const row = propsRowOf(undead).toLowerCase();

      expect(poseGroupOf(undead)).toBe(group);
      expect(heldItemsOf(undead).map(({ item }) => item)).toEqual(items);
      for (const item of items) {
        expect(row).toContain(item);
      }
      expect(
        promptFileOf(undead).match(/## Prop Sheet: /gu) ?? []
      ).toHaveLength(items.length);
    }
  );

  test("give the coffin lid that the Coffin-Lid Skater rides an upright Prop Sheet, not a mount", () => {
    const skater = unit("coffin-lid-skater");
    const [lid] = heldItemsOf(skater);

    expect(propViewsOf(lid ?? { stance: "level" })).toEqual(PROP_VIEWS);
    expect(mountOf(skater)).toBeUndefined();
    expect(viewPromptOf(skater, "front")).toContain("T-pose");
  });

  test("put the Pale Galloper on the ground and give the spectral marsh pony a mount Turnaround", () => {
    const galloper = unit("pale-galloper");

    expect(mountOf(galloper)?.item).toBe("spectral marsh pony");
    expect(viewPromptOf(galloper, "front")).toContain("T-pose");
    expect(promptFileOf(galloper)).toContain(
      "## Mount Turnaround: spectral marsh pony"
    );
  });

  test("stand the three skeletons of the Chattering Cohort apart, each in a T-pose", () => {
    const cohort = unit("chattering-cohort");

    expect(cardBodyOf(cohort)).toContain("Three");
    expect(setupPromptOf(cohort)).toContain(`Body: ${cardBodyOf(cohort)}`);
    expect(viewPromptOf(cohort, "front")).toContain("T-pose");
  });

  test("tell the prompts that the Restless Wisp floats with no wings and no legs", () => {
    const wisp = unit("restless-wisp");

    expect(cardBodyOf(wisp)).toContain("no wings");
    expect(setupPromptOf(wisp)).toContain(`Body: ${cardBodyOf(wisp)}`);
    expect(setupPromptOf(wisp)).toContain(PROPORTION_RULES.card);
  });

  test("keep the card pose of the Bramble Nest structure, which has no Unit Spec", () => {
    const nest = unit("bramble-nest");

    expect(poseGroupOf(nest)).toBe("structure");
    expect(viewPromptOf(nest, "front")).not.toContain("T-pose");
  });

  test.each(["fernwing-courier", "mosspitcher-lookout", "badland-runt"])(
    "keep the card proportions and give the body of %s, which is not an adult person",
    (name) => {
      const figure = unit(name);
      const setup = setupPromptOf(figure);

      expect(poseGroupOf(figure)).toBe("biped");
      expect(setup).toContain(PROPORTION_RULES.card);
      expect(setup).not.toContain(PROPORTION_RULES.heroic);
      expect(setup).toContain(`Body: ${cardBodyOf(figure)}`);
    }
  );

  test("give an adult person no body note", () => {
    expect(cardBodyOf(unit("bramble-duelist"))).toBeUndefined();
    expect(setupPromptOf(unit("bramble-duelist"))).not.toContain("Body: ");
    expect(cardBodyOf(unit("mosspitcher-lookout"))).toContain("It has no arms");
    expect(cardBodyOf(unit("badland-runt"))).toContain("Do not make an adult");
  });

  test("give a loaded crossbow of a Human a level Prop Sheet", () => {
    for (const name of ["crossbow-guard", "pavise-arbalist"]) {
      const [crossbow] = heldItemsOf(unit(name));

      expect(crossbow?.stance).toBe("level");
      expect(crossbow?.detail).toContain("loaded");
    }
  });

  test("put the River Knight on the ground and give the horse a mount Turnaround", () => {
    const knight = unit("river-knight");

    expect(mountOf(knight)?.item).toBe("horse");
    expect(propsRowOf(knight).toLowerCase()).toContain("horse");
    expect(poseGroupOf(knight)).toBe("biped");
    expect(promptFileOf(knight)).toContain("## Mount Turnaround: horse");
  });

  test.each([
    "town-barricade",
    "dawn-reliquary",
    "bonestake-palisade",
    "junk-barricade",
  ])(
    "keep the card pose of the %s structure, which has no Unit Spec",
    (name) => {
      const structure = unit(name);

      expect(poseGroupOf(structure)).toBe("structure");
      expect(viewPromptOf(structure, "front")).toContain(
        "the pose of the card painting, at rest"
      );
      expect(viewPromptOf(structure, "front")).not.toContain("T-pose");
    }
  );

  test("give Ser Aldric Stonewall, in a sunset card painting, his own palette limits", () => {
    const limit = paletteLimitOf(unit("ser-aldric-stonewall"));

    expect(limit?.max).toBe(0.2);
    expect(limit?.propMax).toBe(0.62);
    expect(limit?.calibration).toContain("sunset");
    expect(paletteLimitOf(unit("shieldbearer"))).toBeUndefined();
  });

  test("show the spread wings of a flyer in the side view", () => {
    expect(viewPromptOf(unit("amberwing-dart"), "side")).toContain(
      "show them short and foreshortened above the body"
    );
  });
});
