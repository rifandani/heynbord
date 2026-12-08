# Achievement badges

These 40 SVG files are the editable source art. Each filename is a fixed ID from `packages/rules/src/content/achievements.ts`. Each file has a transparent outer area, a 96 × 96 view box, a title and a description. No file needs an external resource.

The files are optimized with [SVGO 4.1.0](https://svgo.dev/docs/usage/) and shared stroke attributes. They keep their view boxes, dimensions, accessible labels and descriptions. Pixel checks at 40, 56, 96, 192 and 384 px match the original files exactly. After an art change, optimize the file again and compare its pixels before saving it.

The badges use enamel fields, gold rims, cream symbols and ink outlines. The broad symbols stay clear at the row sizes of 56 px and 40 px. The six Race colors match the game palette. The four-point star is reserved for star goals, the collection seal and a polished shield.

Colors are fixed SVG paint values, so each file also works outside the app. Gold, cream, ink, night plate, pewter and the six Race fields match their named `--color-*` tokens in `apps/web/src/core/styles/globals.css`. The five Damage Type symbols use the `--color-damage-*` values; Lightning has a white core. The Goblin spring uses acid green (`#b9d64c`), the secondary paint specified in `docs/game/05-art-direction.md`, section 3. This is asset paint, not a new UI token.

`AchievementBadge` lists every public URL and checks it against `ACHIEVEMENTS`. It shows unfinished badges in silver, completed badges in full color and claimed badges with less color. The row's text and claim controls still give the state. The row image is decorative; standalone files have accessible names.

| Fixed ID | Symbol |
| --- | --- |
| `campaign.hearthvale` | A river bridge below a blue town banner and a rising sun. |
| `campaign.redMesas` | Two red sandstone mesas with a winding gold trail. |
| `campaign.glowcapHollows` | An amber lantern beneath the wide cap of a cave mushroom. |
| `campaign.thornwood` | A bright leaf rises through a broken thorn ring. |
| `campaign.hollowMarches` | A broken bone-white castle above the marsh. |
| `campaign.regionStars` | Three stars guide a winding road through one region. |
| `campaign.allStars` | A crowned world ring with a large guiding star. |
| `campaign.allChests` | An open star chest with treasure on both sides. |
| `dungeon.rootdeepMine` | A mine opening under tangled roots, with a miner pick. |
| `dungeon.rimebarrow` | A frozen burial mound with a snowflake above its sealed door. |
| `dungeon.brokenVault` | A fractured vault door with a broken lock and a gold key. |
| `heynspire.floor25` | A low tower and a stair that turns at the middle landing. |
| `heynspire.floor50` | A tall tapering spire with a pennant above the clouds. |
| `level.max` | A veteran medal with a winged helmet and a blue ribbon. |
| `collection.half` | An open collection book, with one filled page and one empty page. |
| `collection.all` | A complete collection book, clasped with a gold seal and leaf crown. |
| `packs.fifty` | Three paper card packs, with the front pack open. |
| `workshop.legendary` | A gold legendary card beneath a jewelled crown. |
| `workshop.combines` | Two cards join at a gold clamp on a wooden workbench. |
| `workshop.craft` | Essence grains rise from a bowl and form a new card. |
| `gear.ten` | A bright steel sword crosses a whetstone. |
| `gear.max` | A forge hammer over a complete set of sword, helm, armor and boots. |
| `feat.onlyHuman` | A river-town helmet over a blue heraldic banner. |
| `feat.onlyElf` | A leaf-shaped bow with a branching arrow. |
| `feat.onlyUndead` | A crowned skull above two crossed bones. |
| `feat.onlyOrc` | A tusked war drum with crossed beaters. |
| `feat.onlyGoblin` | A tinkered bomb with a crooked fuse and a trap spring. |
| `feat.onlyFeral` | A broad bear paw with ivory claws. |
| `feat.creaturesOnly` | A horned creature fills a Creature Card. |
| `feat.commonOnly` | A plain wooden shield and a farm spear, bound with simple cord. |
| `feat.untouched` | An unbroken heart protected by a polished shield. |
| `feat.swiftBoss` | A winged hourglass passes above a castle gate. |
| `feat.lastStand` | A chipped heart hangs from one frayed thread. |
| `feat.rout` | An abandoned enemy banner lies across an empty field. |
| `feat.fullZone` | Nine allied shields fill three battle lines. |
| `feat.allDamageTypes` | Steel, flame, ice, sunlight and lightning surround one battle stone. |
| `feat.fourCards` | Four fanned cards meet at a clock hand. |
| `feat.keywords` | A scroll of different battle marks is tied to a ring of linked counters. |
| `feat.noLosses` | Three overlapping shields guard a dungeon arch. |
| `feat.untouchedVault` | An intact vault door holds a protected heart within a laurel. |
