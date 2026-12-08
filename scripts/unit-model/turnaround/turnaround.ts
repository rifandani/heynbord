import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import type {
  CreatureConcept,
  RaceArt,
  TokenConcept,
} from "../../creature-art/concepts.ts";
import { fileOf, readConcepts, ROOT } from "../../creature-art/concepts.ts";

/** The approved WebP files and the records. Git keeps this folder. */
export const REFERENCE_DIR = path.join(ROOT, "apps/web/art/units/reference");

/** The prompts and the source PNG files. Git ignores this folder. */
export const RAW_DIR = path.join(ROOT, "apps/web/art/units/raw/turnaround");

/**
 * A square view, because a T-pose is as wide as it is tall (ADR-0023). It is
 * the Real-ESRGAN upscale of the largest square generation (1254 × 1254 on
 * 2026-11-16), scaled to this size. No runtime code reads a reference file, so
 * its size is not a cost to the player.
 */
export const VIEW_SIZE = { width: 2048, height: 2048 } as const;

/** The detail sheet is the fifth view: the glossary makes it part of a Turnaround. */
export const VIEWS = [
  "front",
  "three-quarter",
  "side",
  "back",
  "details",
] as const;

export type View = (typeof VIEWS)[number];

/** The file of the Illustration Cutout, in the same folder as the record. */
export const CUTOUT_FILE = "cutout.webp";

/** A camera of a Prop Sheet. A Prop Sheet has 3 orthographic views: enough for a hard object. */
export type PropView = "front" | "side" | "back" | "top";

/**
 * The stance of a held item: how it rests on its Prop Sheet. An upright item (a sword, a shield,
 * a banner, a lance) stands on its end. A level item (a crossbow) is built
 * along a level line that points forward: its front and back views show the
 * same outline, so its third view is from the top.
 */
export type PropStance = "upright" | "level";

/** The 3 views of an upright item. */
export const PROP_VIEWS = ["front", "side", "back"] as const;

const STANCE_VIEWS: Readonly<Record<PropStance, readonly PropView[]>> = {
  upright: PROP_VIEWS,
  level: ["side", "top", "front"],
};

/**
 * An item that the card painting shows in a hand, or a stiff board that the
 * unit stands on (the lid of Coffin-Lid Skater). The Turnaround leaves it out.
 */
export interface HeldItem {
  /** The words of the Props row of the card. A mount can use the words of the Subject row. */
  readonly item: string;
  /** The size of the item against the character, for a later 3D build. */
  readonly scale: string;
  /** How the item lies on its Prop Sheet. The default is `upright`. */
  readonly stance?: PropStance;
  /** A fact of the item that its Prop Sheet must show, such as a loaded bolt. */
  readonly detail?: string;
}

/** The views of the Prop Sheet of a held item, in the order of the prompt file. */
export const propViewsOf = (held: {
  readonly stance?: PropStance | undefined;
}): readonly PropView[] => STANCE_VIEWS[held.stance ?? "upright"];

/**
 * The held items of each unit (ADR-0023): a weapon, a shield, a banner, a
 * staff, a wand or a bow. Worn items and body parts are not held items. A unit
 * that is not in this table holds nothing.
 */
const HELD_ITEMS = new Map<string, readonly HeldItem[]>([
  [
    "shieldbearer",
    [
      {
        item: "short sword",
        scale:
          "About one third of her height from the pommel to the tip. The grip fits one gloved fist.",
      },
      {
        item: "large round shield",
        scale:
          "The diameter is about half of her height: from her shoulder to her knee.",
      },
    ],
  ],
  [
    "banner-chaplain",
    [
      {
        item: "sun-disc banner",
        scale:
          "The staff is about one and a third of his height, from the spike at its foot to the top of the sun disc. The sun disc is about as wide as his shoulders. The grip fits one fist.",
      },
    ],
  ],
  [
    "militia-recruit",
    [
      {
        item: "pitchfork",
        scale:
          "About one and a quarter of his height, from the foot of the shaft to the tips of the tines. The grip fits one fist.",
      },
    ],
  ],
  [
    "crossbow-guard",
    [
      {
        item: "crossbow",
        scale:
          "The stock is about two fifths of her height. The bow is about as wide as her shoulders.",
        stance: "level",
        detail:
          "The crossbow is loaded: one bolt lies in its groove, as the card painting shows it.",
      },
    ],
  ],
  [
    // The small banner hangs from the halberd, so it is part of the item.
    "halberdier",
    [
      {
        item: "halberd",
        scale:
          "About one and a third of his height, from the butt to the top spike. The small blue and gold banner below the blade is about as long as his forearm.",
      },
    ],
  ],
  [
    "dawn-cleric",
    [
      {
        item: "staff",
        scale:
          "About one and a quarter of her height, from the foot to the top of the sun disc. The sun disc is about as wide as her head and shoulders.",
      },
    ],
  ],
  [
    "river-knight",
    [
      {
        item: "lance",
        scale:
          "About two and a half times his height, from the grip to the tip. The striped shaft is about as thick as his wrist, and the vamplate is about as wide as his fist.",
      },
    ],
  ],
  [
    "gate-warden",
    [
      {
        item: "glaive",
        scale:
          "About one and a quarter of her height, from the butt to the tip. The blade is about as long as her forearm and hand.",
      },
    ],
  ],
  [
    // The small rain cloud is part of the scene, so no image shows it.
    "iron-bulwark",
    [
      {
        item: "tower shield",
        scale:
          "About as tall as he is, and about two thirds of his height wide.",
      },
      {
        item: "heavy mace",
        scale:
          "About half of his height, from the pommel to the top of the spiked head. The head is about as wide as his helmet.",
      },
    ],
  ],
  [
    "bridge-pikeman",
    [
      {
        item: "long pike",
        scale:
          "About twice her height, from the butt to the tip. The shaft is about as thick as her wrist.",
      },
    ],
  ],
  [
    "kings-courier",
    [
      {
        item: "short spear",
        scale:
          "About as tall as she is, from the butt to the tip. The head is about as long as her hand.",
      },
    ],
  ],
  [
    "pavise-arbalist",
    [
      {
        item: "windlass crossbow",
        scale:
          "The stock is about half of his standing height. The bow is about as wide as his shoulders.",
        stance: "level",
        detail:
          "The crossbow is loaded: one barbed bolt lies in its groove, as the card painting shows it. The windlass sits at the back end of the stock.",
      },
      {
        item: "ornate pavise",
        scale:
          "About as tall as he is when he stands, and about half of his height wide.",
      },
    ],
  ],
  [
    // The forked sun-banner is a held item. The six speech scrolls hang from his belt, so they stay on the figure.
    "marshal-elian-voss",
    [
      {
        item: "command sword",
        scale:
          "About half of his height, from the pommel to the tip. The grip fits one gauntlet.",
      },
      {
        item: "banner",
        scale:
          "The pole is about one and a half of his height. The forked sun-banner is about as wide as his shoulders and about half of his height long.",
      },
    ],
  ],
  [
    // The broken banner and the spent arrows are part of the scene, so no image shows them.
    "ser-aldric-stonewall",
    [
      {
        item: "tower shield",
        scale:
          "About as tall as his shoulders, and about half of his height wide.",
      },
      {
        item: "short steel sword",
        scale:
          "About two fifths of his height, from the pommel to the tip. The grip fits one gauntlet.",
      },
    ],
  ],
  [
    // The boot-shaped training post is part of the scene, so no image shows it.
    "rootbound-guard",
    [
      {
        item: "leaf shield",
        scale:
          "About three quarters of its height, from its shoulder to its shin, and about half of its height wide. A frame of twisted vines holds the large leaves.",
      },
      {
        item: "branch spear",
        scale:
          "About one and a quarter of its height, from the root foot of the shaft to the sharp tip. The shaft is about as thick as its wrist.",
      },
    ],
  ],
  [
    // The worn green coat stays on the figure.
    "bramble-duelist",
    [
      {
        item: "thorn rapier",
        scale:
          "About half of her height, from the pommel to the tip. The grip fits one gloved hand, and a guard of curled thorns covers the hand.",
      },
    ],
  ],
  [
    // The fern wings are body parts and the satchel is worn, so they stay on the figure.
    "fernwing-courier",
    [
      {
        item: "official parcel",
        scale:
          "About as long as its forearm and hand. A paper parcel with string and a red wax seal, and a sandwich shows from its open end.",
      },
    ],
  ],
  [
    // The glowing acorn is not in the Props row: the Turnaround hand is empty, and no image shows it.
    "acorn-tender",
    [
      {
        item: "crooked watering can",
        scale:
          "The can is about as tall as her forearm, and its long crooked spout is about as long as her arm. The handle fits one hand.",
      },
      {
        item: "pruning knife",
        scale:
          "About as long as her forearm, from the pommel to the tip of the hooked blade. The grip fits one hand.",
      },
    ],
  ],
  [
    "glade-turnblade",
    [
      {
        item: "crescent glaive",
        scale:
          "About one and a quarter of his height, from the butt to the top of the blade. The crescent blade is about as long as his arm.",
      },
    ],
  ],
  [
    // The leaf-glider wings are worn on the harness, so they stay on the figure.
    "canopy-skirmisher",
    [
      {
        item: "short spear",
        scale:
          "About two thirds of her height, from the butt to the tip. The leaf-shaped head is about as long as her hand.",
      },
    ],
  ],
  [
    // The quiver is worn, so it stays on the figure.
    "thornline-archer",
    [
      {
        item: "recurved thorn bow",
        scale:
          "About three quarters of his height from tip to tip. The grip fits one fist. The string goes from one tip to the other tip.",
      },
      {
        item: "poisoned arrow",
        scale:
          "About as long as his arm. The barbed head has a green poison glow.",
      },
    ],
  ],
  [
    "dewkeeper",
    [
      {
        item: "crystal bowl",
        scale:
          "About as wide as her shoulders and about as deep as her hand. A clear shallow bowl with a rim of leaves.",
      },
      {
        item: "reed staff",
        scale:
          "About as tall as she is plus her head, from the foot to the top curl. The grip fits one fist.",
      },
    ],
  ],
  [
    // The dart case is worn, so it stays on the figure.
    "elderreed-dartmaster",
    [
      {
        item: "reed blowpipe",
        scale:
          "Longer than she is tall: about one and a quarter of her standing height. It is about as thick as two fingers, with gold-metal bands along its length.",
      },
    ],
  ],
  [
    // The gold-trim cloak is worn, so it stays on the figure.
    "seedwind-shepherd",
    [
      {
        item: "seed sail",
        scale:
          "About three times as wide as his shoulders, and about as tall as his torso. A broad canopy of leaf and seed fluff on a frame of thin branches, with cords that hang down from its rim.",
      },
      {
        item: "ornate staff",
        scale:
          "About as tall as he is, from the foot to the top of the seed-pod lantern. The grip fits one fist.",
      },
      {
        item: "tiny baton",
        scale:
          "About as long as his forearm, with a small gold leaf star at its tip. It fits between his fingers.",
      },
    ],
  ],
  [
    // The leaf mantle, the seed crown and the silver pruning hook at the belt are worn, so they stay on the figure.
    "lethiel-first-gardener",
    [
      {
        item: "luminous staff",
        scale:
          "About as tall as Lethiel plus the head, from the foot to the top of the glowing seed lantern in its cage of vines. The grip fits one fist.",
      },
      {
        item: "tiny ruler",
        scale:
          "About as long as the hand of Lethiel. A small flat wooden ruler.",
      },
    ],
  ],
  [
    // The root bridge and the summoning circle are part of the scene, so no image shows them.
    "warden-saelith",
    [
      {
        item: "longbow",
        scale:
          "About four fifths of her height from tip to tip. The grip fits one fist. The string goes from one tip to the other tip.",
      },
      {
        item: "green and amber arrow",
        scale:
          "About as long as her arm, with a green shaft and an amber head.",
      },
    ],
  ],
  [
    // The wings and the vines are body parts, so they stay on the figure.
    "amberwing-dart",
    [
      {
        item: "thorn lance",
        scale:
          "About half of its body length, from the head to the tail tip. The base is about as wide as its head.",
      },
    ],
  ],
  [
    // The spare knife in his boot is worn, so it stays on the figure.
    "badland-runt",
    [
      {
        item: "short bone knife",
        scale:
          "About as long as his forearm, from the pommel to the tip. A jagged blade of pale bone, a grip wrapped in leather and a small iron ring at the pommel. The grip fits his small fist.",
      },
    ],
  ],
  [
    // The stolen rings and necklaces and the scrap-metal armor are worn, so they stay on the figure.
    "scrap-raider",
    [
      {
        item: "cleaver",
        scale:
          "About as long as his arm, from the end of the grip to the tip. The broad, chipped steel blade is about as wide as his hand is long. The grip fits one fist.",
      },
      {
        item: "sack",
        scale:
          "A full round sack, about as tall as his torso and about as wide as his shoulders, tied shut at the neck. Spoons, pans, chains and a small brass bell show at its neck and hang from it.",
      },
    ],
  ],
  [
    // The cooking pot and the fire are part of the scene, so no image shows them.
    "ember-shaman",
    [
      {
        item: "large wooden ladle",
        scale:
          "About as long as her arm and torso together, from the end of the handle to the bowl. The deep bowl is about as wide as her head. The grip fits one fist.",
      },
    ],
  ],
  [
    // The war banner is tied to his back, but the maintainer wants no banner
    // in the body views, so it gets its own Prop Sheet. The leather straps stay.
    "howling-charger",
    [
      {
        item: "orc war banner",
        scale:
          "The pole is about one and a half times his height. A red hide banner with a dark painted war mark hangs from a crossbar near the top of the pole, and a horned skull is on the top of the pole.",
        detail:
          "Show the banner only, with no figure and no straps. The pole is straight and upright.",
      },
      {
        item: "spiked round shield",
        scale:
          "The diameter is about half of his height. Iron spikes stand out from its face and its rim. A grip and leather straps are on its back.",
      },
    ],
  ],
  [
    // The goggles and the hat on her head are worn, so they stay on the figure.
    "skyreaver",
    [
      {
        item: "glider wings",
        scale:
          "The span is about two and a half times her height, from one wing tip to the other. Two wings of stretched pale hide with orange and red tribal paint, on a bone frame with leather lashings and claw tips. A grip bar of bone is under the center of the frame.",
        detail:
          "The wings spread wide and flat, as the card painting shows them. The front view shows the painted top face of the hide, and the back view shows the bone frame and the grip bar.",
      },
      {
        item: "long snatching hook",
        scale:
          "About as long as she is tall, from the end of the pole to the curve of the hook. A thin pole with a steel hook at its end and short chains near the hook. The grip fits one fist.",
        detail:
          "The stolen blue hat with the white feather and the gold badge hangs from the hook by its chains, as the card painting shows it.",
      },
    ],
  ],
  [
    // The spare blade on the harness is worn, so it stays on the figure.
    "pack-stalker",
    [
      {
        item: "hooked hand axe",
        scale:
          "About as long as his forearm and hand, from the pommel to the top of the hooked blade. The grip is wrapped in red cloth and fits one fist. He holds one in each hand, and the two axes are the same.",
      },
    ],
  ],
  [
    // The broken door is part of the scene, so no image shows it.
    "tusk-brute",
    [
      {
        item: "big wooden club",
        scale:
          "About two thirds of her height, from the grip to the top of the head. The head is a thick log with iron bands and iron spikes, about as wide as her thigh. The grip fits one fist.",
      },
    ],
  ],
  [
    // The skull helmet, the war cloak and the trophy-tusk necklace are worn, so they stay on the figure.
    "warchief-grukka",
    [
      {
        item: "big double axe",
        scale:
          "About four fifths of her height, from the pommel to the top spike. The two curved steel blades with gold inlay are together about as wide as her shoulders. The grip fits one fist.",
      },
      {
        item: "roast leg",
        scale:
          "About as long as her forearm. A big roasted meat leg with a bone end that fits in one fist.",
      },
    ],
  ],
  [
    "cinderhorn-breaker",
    [
      {
        item: "battering ram",
        scale:
          "About as long as she is tall. The log of black wood is about as thick as her waist, with iron rings along it. The iron cap at its front end has two curled horns with glowing ember-red tips.",
      },
    ],
  ],
  [
    // The hide drum hangs at her hip on a strap, so it stays on the figure.
    "warhowler-drummer",
    [
      {
        item: "bone stick",
        scale:
          "About as long as her forearm and hand: a long bone with a round knob at its end, a wrapped grip and a tuft of red feathers. She holds one in each hand, and the two sticks are the same.",
      },
    ],
  ],
  [
    // The ember basket is worn on his back, so it stays on the figure.
    "ashspit-hunter",
    [
      {
        item: "iron fire tube",
        scale:
          "About two thirds of his height, from the back end to the muzzle. Brass bands along the iron tube and a grip with a trigger under it. The grip fits one fist.",
        detail:
          "A black hose comes from the back end of the tube and hangs in a loose loop: it is part of the tube.",
      },
    ],
  ],
  [
    // The roasted mushroom on the top spike is part of the axe, as the card painting shows it.
    "pyreaxe-ravager",
    [
      {
        item: "ember-grooved axe",
        scale:
          "About as tall as her shoulders, from the pommel to the top of the blade. The broad, jagged blade is about as long as her arm, with glowing ember grooves. A spike stands up from the top of the head, with one roasted mushroom on it. The grip fits two fists.",
      },
    ],
  ],
  [
    // The iron armor and the fur cloak are worn, so they stay on the figure.
    "warband-standard-bearer",
    [
      {
        item: "hide banner",
        scale:
          "The pole is about one and three quarters of his height. The horned crossbar at its top is about as wide as he is tall. The ragged hide banner hangs from the crossbar, with a round trophy shield and bone trophies on it. The grip fits one fist.",
      },
    ],
  ],
  [
    // The brass brazier and the fire bolts are part of the scene, so no image shows them.
    "ashcaller-grosh",
    [
      {
        item: "ash-caked staff",
        scale:
          "About as tall as he is plus his head, from the foot to the forked top. A charred, cracked wooden staff with glowing ember cracks. Iron runes and brass discs hang on chains from its top. The grip fits one fist.",
      },
    ],
  ],
  [
    // The coil of rope is worn on her back, so it stays on the figure.
    "ankle-snatcher",
    [
      {
        item: "hook",
        scale:
          "About one and a half times her height, from the grip to the top of the hook. A long hook made from a bent iron pipe, with brass bands and a wrapped grip. A stolen leather boot hangs from the hook, as the card painting shows it.",
      },
    ],
  ],
  [
    // The long scarf is worn, so it stays on the figure.
    "fuse-runner",
    [
      {
        item: "round black bomb",
        scale:
          "Bigger than his head: about one third of his height across. A round black iron bomb with riveted brass bands and a short lit fuse with green sparks at its top.",
      },
    ],
  ],
  [
    // The bag of junk and the patched apron are worn, so they stay on the figure.
    "junk-slinger",
    [
      {
        item: "sling",
        scale:
          "The two cords are each about as long as she is tall. A leather pouch with bent nails, bolts and small gears hangs between them, and a wrapped grip is at the end of each cord.",
      },
    ],
  ],
  [
    // The cut rope is worn over his shoulder, so it stays on the figure.
    "tunnel-saboteur",
    [
      {
        item: "big pliers",
        scale:
          "About half of his height, from the ends of the red-wrapped handles to the tips of the jaws. The jaws are open.",
      },
      {
        item: "hourglass",
        scale:
          "About as tall as his head. A brass frame with four posts and golden sand. It fits in one hand.",
      },
    ],
  ],
  [
    // The stove door on her chest and the kettle that steams on her shoulder plate are worn, so they stay on the figure.
    "scrap-plate-guard",
    [
      {
        item: "cart-wheel shield",
        scale:
          "The diameter is about as tall as she is. A wooden cart wheel with iron spokes, iron bands and a hub, with a grip on its back.",
      },
      {
        item: "short pick",
        scale:
          "About half of her height, from the foot of the handle to the top of the head. The curved iron head is about as wide as her shoulders.",
      },
    ],
  ],
  [
    // The hood and the belt with its pockets and keys are worn, so they stay on the figure.
    "sidestep-shiv",
    [
      {
        item: "small knives",
        scale:
          "Each knife is about as long as his forearm and hand. Show the two knives side by side, with space between them: the curved, serrated knife on the left and the straight knife with the brass guard ring on the right. Each grip fits one hand.",
      },
    ],
  ],
  [
    // The basket of small round bombs is worn at her hip, so it stays on the figure. The lit bomb in the air is part of the scene.
    "bomb-lobber",
    [
      {
        item: "racket",
        scale:
          "About as long as she is tall, from the end of the handle to the top of the hoop. The head is a barrel hoop with a net of crossed wire, about as wide as her shoulders. The wrapped grip fits one fist.",
      },
    ],
  ],
  [
    // The spring trap on his back and the small hourglass on his belt are worn, so they stay on the figure.
    "grease-trapper",
    [
      {
        item: "mop",
        scale:
          "About one and a quarter of his height, from the top of the handle to the end of the mop head. The mop head is a thick bundle of cords that drips black grease.",
      },
      {
        item: "bucket of black grease",
        scale:
          "About as tall as his thigh. An iron bucket with a wire handle, full of black grease that drips over the rim.",
      },
    ],
  ],
  [
    // The back frame of powder kegs is worn and the lit pipe is in his mouth, so they stay on the figure.
    "mine-sapper",
    [
      {
        item: "long pick",
        scale:
          "About as long as he is tall, from the foot of the handle to the top of the head. The iron head has brass trim and is about as wide as his shoulders.",
      },
    ],
  ],
  [
    // The notebook at her belt and the goggles are worn, so they stay on the figure. The small bird is part of the scene.
    "spyglass-sniper",
    [
      {
        item: "long crossbow",
        scale:
          "The stock is about as long as she is tall. The bow is about as wide as her shoulders.",
        stance: "level",
        detail:
          "The crossbow is loaded: one bolt lies in its groove. A long brass spyglass is mounted on top of the stock, on brass brackets.",
      },
    ],
  ],
  [
    // The whistle on its cord is worn, so it stays on the figure. The rat companions are part of the scene.
    "grix-ratwhistle",
    [
      {
        item: "long rifle",
        scale:
          "About one and a quarter of his height, from the butt to the muzzle. A patched wooden stock with brass bands and rope wraps, a bent brass scope on top, and a paper range chart that hangs from the barrel on a cord.",
      },
    ],
  ],
  [
    // The bucket crown and the stolen hourglass on its chain are worn, so they stay on the figure.
    "boss-snikkit",
    [
      {
        item: "scepter",
        scale:
          "About two thirds of his height, from the foot to the top of the cage. A brass torch with a cage at its top and a lit flame. The grip fits one fist.",
      },
    ],
  ],
  [
    // The Props row of his card does not name the shield in his teeth. It is a part of the card scene, so his mouth is empty.
    "cave-troll",
    [
      {
        item: "broken stalactite",
        scale:
          "About as long as his arm from the shoulder to the knuckles. A thick, pale grey stone club with a rough, broken top end and a narrow grip end that fits his fist.",
      },
    ],
  ],
  [
    // The shield is caught on its horn, so the horn of the Turnaround is clean.
    "crag-rhino",
    [
      {
        item: "broken shield",
        scale:
          "The diameter is about as long as its horn. A round wooden shield with blue paint, an iron rim and an iron boss. It is cracked, with splintered planks at its edge and a hole where the horn went through.",
      },
    ],
  ],
  [
    // The key ring and the teal-trimmed coat are worn, so they stay on the figure. The blank permit and the crow come from the humor note: they are part of the scene, so the hand is empty.
    "backwatch-bailiff",
    [
      {
        item: "hooked polearm",
        scale:
          "About one and a half times his height, from the butt to the hook. A long dark wooden haft with rusted iron bands and rope wraps, a curved rusted blade with a back hook at the top, a small iron bell and torn teal cloth strips that hang below the head.",
      },
    ],
  ],
  [
    // The mismatched helmets and the teal cloth are worn, so they stay on the figures.
    "chattering-cohort",
    [
      {
        item: "oversized sword",
        scale:
          "About as long as one skeleton is tall. A wide, rusted straight blade with a chipped edge, a short iron cross guard and a long leather-wrapped grip that three hands can hold.",
      },
    ],
  ],
  [
    // The pillow is inside the coffin, so it is a part of that item. The ghost behind him is part of the scene.
    "coffin-lancer",
    [
      {
        item: "ornate lance",
        scale:
          "About one and a half times his height. A tapered tarnished silver lance with a round hand guard, engraved rings and a long point.",
      },
      {
        item: "coffin",
        scale:
          "About as tall as his shoulder. A wooden coffin, six-sided, with tarnished silver trim at its edges, a gold fleur-de-lis on its lid and a gold cross pattern below it. It is open at the top, with a small pale pillow inside, and a torn teal cloth hangs on one side.",
      },
    ],
  ],
  [
    // He rides the coffin lid as a sled. It is a stiff board with no pose of its own, so it gets a Prop Sheet and not a mount Turnaround. The level stance is for a crossbow, so the lid stands on its end. The long scarf is worn, so it stays on the figure. The cart wheel is part of the scene.
    "coffin-lid-skater",
    [
      {
        item: "coffin lid",
        scale:
          "About as long as he is tall. A flat, six-sided wooden coffin lid of planks, with iron corner plates. He stands on it.",
        detail:
          "On its Prop Sheet the lid stands on its narrow end: the front view shows its top face, the side view its thin edge and the back view its plain underside.",
      },
      {
        item: "bent-spoon rudder",
        scale:
          "About as long as his arm. A big old iron spoon with a bent handle, scratched and dull.",
      },
    ],
  ],
  [
    // The key chain and the patched cloak are worn, so they stay on the figure. The new Skeleton with the dinner bowl is part of the scene.
    "grave-bell-tender",
    [
      {
        item: "large bell",
        scale:
          "About as tall as his skull and neck together. A rusted bronze handbell with a short iron handle, a round clapper and a dented rim.",
      },
    ],
  ],
  [
    // The rope belt and the rusted shoulder plate are worn, so they stay on the figure. The smaller skeleton with its box is part of the scene.
    "graveyard-drudge",
    [
      {
        item: "blunt shovel",
        scale:
          "About as tall as his chest. A long straight wooden handle and a rusted, blunt iron spade blade.",
      },
    ],
  ],
  [
    // The bells are wrapped on the bow, so they are a part of it. The bone-filled quiver is worn, so it stays on the figure. The arrow is not in the Props row: no image shows it.
    "hushbow",
    [
      {
        item: "bow",
        scale:
          "About as tall as its chest to its feet. A short recurve bow of dark wood with cloth wraps along both limbs and small brass bells tied near each tip.",
        detail:
          "The bow is strung at rest: the string goes straight from one tip to the other tip.",
      },
    ],
  ],
  [
    // The mourning dress and the veil pins are worn, so they stay on the figure. The Wisp is part of the scene.
    "lantern-widow",
    [
      {
        item: "lantern",
        scale:
          "About as tall as her skull and neck together, with its ring. A tall ornate lantern of dark bronze with a pointed roof, filigree panels, glass sides with a pale blue glow inside and a long hanging tassel.",
      },
      {
        item: "empty tea cup",
        scale:
          "A small porcelain tea cup on its saucer, about as wide as her hand. White with a faded blue pattern, and empty.",
      },
    ],
  ],
  [
    // The small drum hangs at the hip on a strap, so it stays on the figure. The marching skeletons, the banner and the frog are part of the scene.
    "ossuary-piper",
    [
      {
        item: "pipe bundle",
        scale:
          "About as tall as his torso. A fan of crooked bone pipes of different lengths, tied with leather bands, with one blowpipe, a small round medal on a chain and torn teal cloth strips.",
      },
    ],
  ],
  [
    // The tattered teal stole is worn, so it stays on the figure. The ring of ghostly heads and the pale threads are part of the scene.
    "pale-cantor-ysolde",
    [
      {
        item: "silver hymn book",
        scale:
          "About as tall as her forearm. A thick book with a silver filigree cover, a small amber stone on the clasp and cream pages. It is open.",
      },
    ],
  ],
  [
    // The empty purse and the worn hood are worn, so they stay on the figure. He holds a second small knife to throw, but the Props row names only the dinner knife. The small skeleton and the lantern post are part of the scene.
    "rattleknife",
    [
      {
        item: "chipped dinner knife",
        scale:
          "About as long as his forearm. A big old dinner knife with a rusted, chipped steel blade, a rounded tip and a dark wooden handle with brass rivets.",
      },
    ],
  ],
  [
    // The frozen moth rests on her eye and the rusted scale vest and the silver-teal clasp are worn, so they stay on the figure.
    "rime-eye-reaper",
    [
      {
        item: "frosted grave scythe",
        scale:
          "About as tall as she is. A long dark wooden snath with rusted iron bands and two short grips, and a long curved blade covered with frost and hanging icicles.",
      },
    ],
  ],
  [
    // The Coin chain, the ornate plate, the false mustache and the crown on the helmet are worn, so they stay on the figure. The receipt and the ghost come from the humor note and the scene: the hand is empty.
    "sir-odo-last-taxman",
    [
      {
        item: "quill lance",
        scale:
          "About as long as he is tall. A long gilded lance with a large white feather quill as its head and a gold hand grip.",
      },
      {
        item: "ledger shield",
        scale:
          "About as tall as his chest to his knees. A big square ledger book as a shield, with a dark wooden cover, gold corner fittings, gold fleur-de-lis marks and pale pages with paper slips at its edge.",
      },
    ],
  ],
  [
    // The bucket helmet and the pale teal neck cloth are worn, so they stay on the figure.
    "skeleton",
    [
      {
        item: "chipped sword",
        scale:
          "About as long as his arm from the shoulder to the fingertips. A rusted straight sword with a chipped edge, a short iron cross guard and a leather-wrapped grip.",
      },
      {
        item: "round wooden lid",
        scale:
          "The diameter is about as long as his thigh and shin together. A round lid of wooden planks used as a shield, with an iron rim, an iron boss in the middle, faded pale teal paint and a grip on the back.",
      },
    ],
  ],
]);

/**
 * The mount of each mounted unit (ADR-0023). The mount gets its own Turnaround
 * in a neutral pose, and its rider gets a standing Turnaround. A unit that is
 * not in this table rides nothing.
 */
const MOUNTS = new Map<string, HeldItem>([
  [
    "river-knight",
    {
      item: "horse",
      scale:
        "The horse is about one and a half times as tall as he is at the top of its head, and about twice his height long from the nose to the tail. It wears the blue and gold horse cloth, the saddle, the stirrups and the bridle of the card painting.",
    },
  ],
  [
    "rocket-barrel-rider",
    {
      item: "powder barrel",
      scale:
        "The barrel and its rocket are about one and a half times as long as she is tall. The barrel diameter is about two thirds of her height.",
    },
  ],
  [
    // The Props row does not name the pony: the Subject row does. The frosted saddle stays on the pony, and the scroll tube and the cap stay on the rider.
    "pale-galloper",
    {
      item: "spectral marsh pony",
      scale:
        "The pony is about one and a third times as tall as he is at the top of its head. A thin, long-legged pony of pale blue ice light, with a frosted mane and tail, glowing pale blue eyes, a rusted bridle and reins, and the frosted brown saddle with a wheel-shaped iron buckle.",
    },
  ],
  [
    // The Unit Spec Body Plan is a machine: it describes the king in his cart.
    "boss-snikkit",
    {
      item: "mine-cart throne",
      scale:
        "The cart is about one and a half times as long as he is tall, and its side is about as tall as his chest. A riveted iron and wood mine cart on four rail wheels, with the gold crown sign on its side, torn red banners, and the pile of black bombs with short fuses that fills it.",
    },
  ],
]);

/** The pose group of a Turnaround (ADR-0023). The 3 biped sizes share one pose group. */
export type PoseGroup =
  | "biped"
  | "quadruped"
  | "flyer"
  | "machine"
  | "structure";

const POSE_GROUPS = new Map<string, PoseGroup>([
  ["biped-small", "biped"],
  ["biped-medium", "biped"],
  ["biped-large", "biped"],
  ["quadruped", "quadruped"],
  ["flyer", "flyer"],
  ["machine", "machine"],
  ["structure", "structure"],
]);

const SPEC_DIR = path.join(ROOT, "scripts/unit-model/specs");

/**
 * The Body Plan of a unit that is not a biped and has no Unit Spec yet. Its
 * Migration writes the Unit Spec, and then the Unit Spec gives the Body Plan.
 */
const PLANNED_BODY_PLANS = new Map<string, string>([
  ["town-barricade", "structure"],
  ["dawn-reliquary", "structure"],
  ["bramble-nest", "structure"],
  ["bonestake-palisade", "structure"],
  ["junk-barricade", "structure"],
  ["boulder-tortoise", "quadruped"],
  ["bristleback-boar", "quadruped"],
  ["crag-lizard", "quadruped"],
  ["frost-elk-matriarch", "quadruped"],
  ["frostfang-lynx", "quadruped"],
  ["web-spitter", "quadruped"],
  ["winter-maw", "quadruped"],
  ["restless-wisp", "flyer"],
]);

/**
 * The body of a unit that the pose of its pose group does not fit: a biped
 * that is not an adult person (a plant spirit or a child), a unit of three
 * skeletons, a quadruped with more than four legs (a spider), or a flyer with
 * no wings (a wisp). It keeps the proportions of its card painting, and the
 * note tells how it takes the pose.
 */
const CARD_BODIES = new Map<string, string>([
  [
    "fernwing-courier",
    "A small leaf spirit with the slim body of the card painting. The fern wings grow from its back and stay on the figure: in each view they spread wide, up and out, above the arms of the T-pose.",
  ],
  [
    "mosspitcher-lookout",
    "It has no arms, so its T-pose has no arms: do not add arms. Its body is the pitcher, with the leaf lid as a hat, on two root legs. It stands upright on the two root legs, with the root toes spread flat at shoulder width. The curled root on its back and the two seed pods at its side stay on the figure.",
  ],
  [
    "badland-runt",
    "A young orc boy, the smallest of the warband, with the big ears, the small new tusks and the short, thin body of the card painting. The adult iron helmet is too big for him and falls over one eye. Do not make an adult.",
  ],
  [
    "web-spitter",
    "A spider with eight legs, four on each side of the body: where a prompt says four legs, use all eight. In the neutral stance, the eight legs stand apart in a wide, even ring, with each leg tip flat on the ground. The round, furry body and the big shiny eyes of the card painting stay. The two short palps at the front are not legs.",
  ],
  [
    "chattering-cohort",
    "Three skeleton soldiers of the same height, side by side in one row, with a gap between them: the fingertips of the T-posed arms do not touch. Each one has its own T-pose. From the viewer's left: the one in the round rusted helmet, the one in the tall crested helmet with a teal plume, and the one in the wide-brimmed kettle hat. Each wears rusted leather armor and a teal neck cloth. In the side view the near skeleton hides most of the other two.",
  ],
  [
    "restless-wisp",
    "A small floating spirit with no wings, no arms and no legs: where a prompt says wings or legs, it has none. A teardrop of pale teal light, with the friendly skull face at the round front end and a wavy flame-like tail that trails up and back. It floats level, with the face forward. The tiny rusted helmet hangs below the body on its short rusted chain, and it stays on the figure.",
  ],
]);

/** The body note of a unit that keeps its card proportions (CARD_BODIES), or `undefined` when the pose of its pose group fits it. */
export const cardBodyOf = (unit: {
  readonly name: string;
}): string | undefined => CARD_BODIES.get(unit.name);

/** The palette limits of one unit, with the measures that set them. */
export interface PaletteLimit {
  /** The limit of the views, the detail sheet and the mount views. */
  readonly max: number;
  /** The limit of the Prop Sheets, if it is not `max`. */
  readonly propMax?: number;
  /** The measures that set the limits, with their date. */
  readonly calibration: string;
}

/**
 * A palette limit above the shared limit of the admission, for a unit whose
 * card painting has a strong colored light. The views have a neutral light, so
 * their true colors leave the palette of the painting. Each limit records its
 * calibration, as the Boss table does.
 */
const PALETTE_LIMITS = new Map<string, PaletteLimit>([
  [
    "ser-aldric-stonewall",
    {
      max: 0.2,
      propMax: 0.62,
      calibration:
        "The card painting is in an orange sunset light, so its steel is orange. The maintainer chose grey steel for the plate and the sword, and a unit limit. On 2026-11-19 the grey steel views and the detail sheet measured 0.142 to 0.167. The tower shield measured 0.025 to 0.078. The short steel sword measured 0.444 to 0.589, because the painting shows it in few pixels. A wrong character measures 0.355 or more against a card, so the view limit stays below that value.",
    },
  ],
]);

/**
 * The Body Plan in the Unit Spec of a unit, or the planned Body Plan of a unit
 * with no Unit Spec. `undefined` if it has neither.
 */
const bodyPlanOf = (name: string): string | undefined => {
  const file = path.join(SPEC_DIR, `${name}.json`);
  if (!existsSync(file)) {
    return PLANNED_BODY_PLANS.get(name);
  }
  // SAFETY: the Unit Spec schema requires `bodyPlan`. `poseGroupOf` rejects a
  // value that is not a Body Plan name.
  const spec = JSON.parse(readFileSync(file, "utf-8")) as {
    readonly bodyPlan?: string;
  };
  return spec.bodyPlan;
};

/**
 * The pose group from the Body Plan of the Unit Spec. The rider of a mounted
 * unit stands as a biped: the Body Plan describes the rider on the mount. A unit
 * with no Unit Spec and no planned Body Plan is a biped, because most cards are
 * bipeds; its Migration gives it a Body Plan. A Body Plan with no pose group is
 * an error.
 */
export const poseGroupOf = (unit: { readonly name: string }): PoseGroup => {
  const bodyPlan = bodyPlanOf(unit.name);
  if (MOUNTS.has(unit.name) || bodyPlan === undefined) {
    return "biped";
  }
  const group = POSE_GROUPS.get(bodyPlan);
  if (!group) {
    throw new Error(
      `${unit.name}: the Body Plan ${bodyPlan} has no pose group`
    );
  }
  return group;
};

const APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;

type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

/** The 3 views of one held item, in the same folder as the record. */
export interface PropSheet {
  /** The words of the Props row of the card. */
  readonly item: string;
  /** The file of each view. The stance of the item gives the views. */
  readonly views: Readonly<Partial<Record<PropView, string>>>;
  readonly scale: string;
}

/** The Turnaround of the mount of a mounted unit, in the same folder as the record. */
export interface MountTurnaround {
  /** The words of the Props row of the card, or of its Subject row. */
  readonly item: string;
  readonly views: Readonly<Record<View, string>>;
  readonly scale: string;
}

/** The record of one Turnaround, in `<name>/turnaround.json`. */
export interface TurnaroundRecord {
  readonly id: string;
  /** The card painting, from the repository root. */
  readonly source: string;
  /** The file of each view, in the same folder as the record. */
  readonly views: Readonly<Record<View, string>>;
  /** The person who approves lists the props, with the words of the Props row. */
  readonly props: readonly string[];
  /** One Prop Sheet for each held item. */
  readonly propSheets: readonly PropSheet[];
  /** The mount Turnaround of a mounted unit. The views above show the rider. */
  readonly mount?: MountTurnaround;
  /** The Illustration Cutout: the front figure on transparent pixels. */
  readonly cutout: string;
  readonly approval: {
    readonly status: ApprovalStatus;
    readonly by: string;
    readonly date: string;
    readonly notes: string;
  };
}

/** One Unit Model and the card that it comes from. */
export interface TurnaroundUnit {
  /** The file name of the Unit Model, such as `warden-saelith`. */
  readonly name: string;
  /** The folder of the card painting: a Race, or `token`. */
  readonly folder: string;
  readonly race: RaceArt;
  readonly concept: CreatureConcept | TokenConcept;
}

const raceOf = (races: readonly RaceArt[], id: string, race: string) => {
  const found = races.find((each) => each.race === race);
  if (!found) {
    throw new Error(`${id}: no Race ${race}`);
  }
  return found;
};

/** All Unit Models: each Creature Card and each Token has one. */
export const unitsOf = (): readonly TurnaroundUnit[] => {
  const { races, concepts, tokens } = readConcepts();
  return [
    ...concepts.map((concept) => ({ concept, folder: concept.race })),
    ...tokens.map((concept) => ({ concept, folder: "token" })),
  ].map(({ concept, folder }) => ({
    name: fileOf(concept),
    folder,
    race: raceOf(races, concept.id, concept.race),
    concept,
  }));
};

export const sourceOf = (unit: TurnaroundUnit): string =>
  `apps/web/public/creature/${unit.folder}/${unit.name}.webp`;

/** The text of one row of the brief of a card, or "" if the card has no such row. */
const briefRowOf = (unit: TurnaroundUnit, field: string): string =>
  unit.concept.brief.find(([name]) => name === field)?.[1] ?? "";

/** The text of the Props row of a card. */
export const propsRowOf = (unit: TurnaroundUnit): string =>
  briefRowOf(unit, "Props");

/** The text of the Subject row of a card. It can name the mount of the unit. */
export const subjectRowOf = (unit: TurnaroundUnit): string =>
  briefRowOf(unit, "Subject");

/** The held items of a unit, in the order of the prompt file. */
export const heldItemsOf = (unit: {
  readonly name: string;
}): readonly HeldItem[] => HELD_ITEMS.get(unit.name) ?? [];

/** The palette limits of a unit, or `undefined` for the shared limit. */
export const paletteLimitOf = (
  unit: TurnaroundUnit
): PaletteLimit | undefined => PALETTE_LIMITS.get(unit.name);

/** The mount of a unit, or `undefined` for a unit that rides nothing. */
export const mountOf = (unit: {
  readonly name: string;
}): HeldItem | undefined => MOUNTS.get(unit.name);

/** The file of one mount Turnaround view, with no extension: `mount-front`. */
export const mountFileOf = (view: View): string => `mount-${view}`;

/** The file of one Prop Sheet view, with no extension: `prop-short-sword-front`. */
export const propFileOf = (item: string, view: PropView): string =>
  `prop-${item.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "-")}-${view}`;

const mountRecordOf = (unit: TurnaroundUnit) => {
  const mount = mountOf(unit);
  return mount
    ? {
        mount: {
          ...mount,
          views: {
            front: `${mountFileOf("front")}.webp`,
            "three-quarter": `${mountFileOf("three-quarter")}.webp`,
            side: `${mountFileOf("side")}.webp`,
            back: `${mountFileOf("back")}.webp`,
            details: `${mountFileOf("details")}.webp`,
          },
        },
      }
    : {};
};

/** The record of a Turnaround that no person has approved. */
export const pendingRecordOf = (unit: TurnaroundUnit): TurnaroundRecord => ({
  id: unit.name,
  source: sourceOf(unit),
  views: {
    front: "front.webp",
    "three-quarter": "three-quarter.webp",
    side: "side.webp",
    back: "back.webp",
    details: "details.webp",
  },
  props: [],
  propSheets: heldItemsOf(unit).map((held) => ({
    item: held.item,
    views: Object.fromEntries(
      propViewsOf(held).map((view) => [
        view,
        `${propFileOf(held.item, view)}.webp`,
      ])
    ),
    scale: held.scale,
  })),
  ...mountRecordOf(unit),
  cutout: CUTOUT_FILE,
  approval: { status: "pending", by: "", date: "", notes: "" },
});

/** A record with no mount is complete. A mount must name its item and its views. */
const isMountComplete = (mount: Partial<MountTurnaround> | undefined) =>
  mount === undefined || (Boolean(mount.item) && mount.views !== undefined);

const isComplete = (record: Partial<TurnaroundRecord>): boolean =>
  record.views !== undefined &&
  Array.isArray(record.props) &&
  Array.isArray(record.propSheets) &&
  isMountComplete(record.mount) &&
  Boolean(record.cutout) &&
  APPROVAL_STATUSES.some((status) => status === record.approval?.status);

/** The record in a file. A missing or an incomplete record gives `undefined`. */
export const readRecord = (file: string): TurnaroundRecord | undefined => {
  try {
    // SAFETY: `isComplete` checks the fields that the gate reads. A person edits
    // this file, so it can be wrong, and the gate must report that and not stop.
    const record = JSON.parse(readFileSync(file, "utf-8")) as TurnaroundRecord;
    return isComplete(record) ? record : undefined;
  } catch {
    return undefined;
  }
};
