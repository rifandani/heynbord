# 25 — Boss Illustrations

## Accepted scope

The maintainer accepted these decisions on 2026-11-11 in the
grill-with-docs design review. The maintainer then accepted the new cast,
screen placements and sample review below.

- Make a full image set for five Region Bosses and seven Dungeon Bosses.
- Keep Baron Brassbelly, Lady Glimmerbough, Old Bramble and Queen Marrow
  as Region Bosses. Gilda Gleamgrab replaces Boss Snikkit as the Red Mesas
  Region Boss.
- Keep Foreman Gritjaw, Rootwarden Sylla, Abbot Knell and Seer Vell as
  Dungeon Bosses. Replace the three reused Region Bosses in the Broken Vault
  with three new characters. See [ADR-0060](../adr/0060-region-and-dungeon-bosses-have-separate-identities.md).
- A Boss is a different character from every Creature Card. Gilda
  Gleamgrab must not look like Creature Card `goblin.bossSnikkit`. See
  [ADR-0062](../adr/0062-bosses-are-not-creature-cards.md).
- Keep the current battle designs. The new characters change names, art
  and story. Their Decks, stats, Gear, Fronts, Start Units, Boss Rules and
  rewards stay the same.
- Add the art to the Campaign and Dungeon screens. Replace the Broken
  Vault painting so that it shows the new characters.
- This pass produces 2D art. It does not build 3D Boss models.

## Image set for each Boss

1. One full-body Boss Illustration.
2. One transparent Illustration Cutout.
3. Front, three-quarter, side and back views, plus a detail sheet.
4. Saved prompts, source references and an approval record.

Use the same painted fantasy style and production patterns as Creature
Cards. The main illustration has a right-facing three-quarter pose,
upper-left light, a simple background and a silhouette that is clear at
128 pixels. Full illustrations and opaque views use the established
600 × 800 WebP export. Dossier face crops are 128 × 128 WebP. Keep each
transparent cutout as a full-size PNG with a clear margin around its props.

Generate each Turnaround view separately from the selected Boss
Illustration. All images must keep the same face, body, clothes, palette
and props. Record approval separately from file generation.

## Existing sources

- [Art direction](./05-art-direction.md): style and Creature Card workflow.
- [Town Concepts, section 13](./11-town-concepts.md#13-dungeons): Dungeon
  painting layouts and existing Dungeon characters.
- [Region Story Scenes](./23-region-story-scenes.md): Region Boss story
  context and the linked storyboards.
- [Creature art scripts](../../scripts/creature-art/): concepts, subjects,
  prompts and style references.
- [Unit Model instructions](../../scripts/unit-model/README.md): separate
  Turnaround views, source records and approval.

## Screen placement and sample review

Show the full-body illustration in the Campaign Boss Stage panel. Use a
face crop in each Dungeon Boss dossier. Keep Illustration Cutouts as
reusable source art. Replace the Broken Vault painting with the new cast,
then measure the positions of its hover and focus lights again.

First generate only the main illustrations for Baron Brassbelly and
Captain Tamsin Lockbolt. The maintainer reviews these samples before their
Illustration Cutouts and Turnarounds are generated. Use the approved style
for the remaining ten Bosses. A generated file is not an approved file.

## Character briefs

The three Broken Vault Bosses were vault keepers. Tamsin guards its
supplies, Torv guards the roots that hold it together, and Nera guards its
records. They refuse to let an expedition take anything without their
agreement. Their motive replaces the old Campaign revenge story.

Each heading starts with the Boss ID. The prompt writer reads the tables.
The replacement IDs below are connected to the Dungeon rules and text.

### baronBrassbelly — Baron Brassbelly

| Field | Brief |
| --- | --- |
| Role | Region Boss |
| Place | Hearthvale |
| Race | Human |
| Class | Warrior |
| Subject | A round middle-aged Human bandit lord with a broad face, curled dark moustache and smug smile. |
| Costume | A very large plum hat with red and cream feathers, rounded brass belly breastplate, red coat with cream fur trim, purple breeches and heavy boots. |
| Props | An ornate crossbow, loaded with one bolt, held low in both hands, a leather belt and a small coin purse. |
| Pose | Full body in a three-quarter stance, chest and lead foot toward the right. He lifts his chin as if announcing another toll. |
| Palette | Warm brass, red, plum, cream and worn brown leather. |
| Setting | A simple sunny farm-road toll gate and a soft distant timber hall. |
| Humor note | His polished belly armor and enormous feathered hat make him look much grander than his little toll gate. |
| Identity reference | apps/web/art/bosses/reference/legacy/stop-3.webp |
| Identity note | Keep the short round Human at the front left of the legacy painting: hat, feathers, moustache, brass breastplate and red fur-trimmed coat. The other two figures are separate characters. |

### gildaGleamgrab — Gilda Gleamgrab

| Field | Brief |
| --- | --- |
| Role | Region Boss |
| Place | Red Mesas |
| Race | Goblin |
| Class | Ranger |
| Subject | A young, plump Goblin woman with bright green skin, round cheeks, a wide gap-toothed grin with gold-painted teeth, large pointed ears with gold rings and quick amber eyes. Her hair is a thick black bun. |
| Costume | A crown of red rocks painted gold, with drips of wet gold paint. A short dark brown work dress with a wide apron that is covered in gold paint drips and handprints, brown leather gloves painted gold at the fingertips, a belt with a small paint pot, and bare feet with gold-painted toenails. |
| Props | A large paint brush with a long wooden handle and gold bristles, held up like a royal scepter, and a leather sling loaded with a gold-painted rock. |
| Pose | Full body in a right-facing three-quarter stance on a small pile of gold-painted rocks, chest toward the right. The brush is raised high in her right hand, and the sling hangs ready from her left hand. |
| Palette | Dusty red stone, wet bright gold, warm brown, green Goblin skin and a little orange torch light. |
| Setting | A simple red-stone landing at the top of the mine rails, with a soft scrap-metal gate behind her. |
| Humor note | She paints everything gold, also her own teeth, and the paint is never dry. |
| Identity reference | none |
| Identity note | A new character, not Creature Card goblin.bossSnikkit (ADR-0062). Keep her young, plump shape, green skin, wet gold paint and rock crown distinct from Snikkit's old grey body, white beard, bucket crown, torch and mine cart. She has no mount. |

### ladyGlimmerbough — Lady Glimmerbough

| Field | Brief |
| --- | --- |
| Role | Region Boss |
| Place | Glowcap Hollows |
| Race | Elf |
| Class | Priest |
| Subject | A tall graceful Elf woman with long pale hair, long ears, clear cyan eyes and a composed face. |
| Costume | A mantle of broad green leaves over a flowing moss-green gown, with small violet glowcap details. |
| Props | A slender root-wood staff topped with a softly glowing cyan mushroom cap. |
| Pose | Full body in a right-facing three-quarter stance, the staff upright and her free hand held out to stop a visitor. |
| Palette | Moss green, pale hair, violet, warm brown and soft cyan light. |
| Setting | A simple grove among tall glowing mushrooms. |
| Humor note | She treats one tiny glowcap as if it were the most important guest in the grove. |
| Identity reference | none |
| Identity note | Keep the long pale hair, leaf mantle, glowcap staff and cyan eyes from the Glowcap Hollows storyboard. |

### oldBramble — Old Bramble

| Field | Brief |
| --- | --- |
| Role | Region Boss |
| Place | Thornwood |
| Race | Feral |
| Class | Warrior |
| Subject | A huge old tree giant with a face in thick bark, heavy bark brows, amber eyes and one eye half open. |
| Costume | A long moss beard, a loose crown of red leaves and brambles woven through his broad trunk. |
| Props | His branch arms and root feet are part of his body. No separate weapon. |
| Pose | His whole root-footed body in a right-facing three-quarter stance, one great branch hand raised slowly from sleep. |
| Palette | Warm bark brown, moss green, deep emerald, amber and autumn red. |
| Setting | A simple old forest clearing with a low thorn hedge. |
| Humor note | His half-open eye suggests that the visitor woke him much too early. |
| Identity reference | apps/web/art/bosses/reference/legacy/stop-3.webp |
| Identity note | Keep the huge tree at the back of the legacy painting, with the bark face and branch crown. Use the Thornwood storyboard for amber eyes, moss beard and red leaves. |

### queenMarrow — Queen Marrow

| Field | Brief |
| --- | --- |
| Role | Region Boss |
| Place | Hollow Marches |
| Race | Undead |
| Class | Mage |
| Subject | A tall thin Undead queen with a pale face, high cheekbones, long light hair and a proud, calm expression. |
| Costume | Long violet robes with gold and bone-white trim, a branching bone-white crown and a dark feathered collar. |
| Props | A slender staff that holds a small soft green light. |
| Pose | Full body in a right-facing three-quarter stance, staff upright, her free hand making a precise command. |
| Palette | Violet, bone white, pale teal, old gold and soft green light. |
| Setting | A simple stone causeway with a soft distant marsh castle. |
| Humor note | Her royal dignity survives even when a reed catches the hem of her robe. |
| Identity reference | apps/web/art/bosses/reference/legacy/stop-3.webp |
| Identity note | Keep the tall violet-robed figure at the front right of the legacy painting, with the branching crown and green staff light. |

### foremanGritjaw — Foreman Gritjaw

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Rootdeep Mine |
| Race | Orc |
| Class | Warrior |
| Subject | A broad muscular Orc foreman with a strong jaw, short tusks and a wide working grin. |
| Costume | Burnt-orange leather work clothes, iron plates, heavy gloves and a hard hat with a small lamp. |
| Props | One large battered sledgehammer, with the head resting on the ground. |
| Pose | Full body in a right-facing three-quarter stance, one hand on the hammer handle and the other on his hip. |
| Palette | Burnt orange, worn iron, leather brown, muted Orc green and warm lamp light. |
| Setting | A simple timber mine landing with thick roots in the rock. |
| Humor note | His grin says that every problem can be fixed with the hammer. |
| Identity reference | apps/web/public/dungeons/stop-1.webp |
| Identity note | Keep the broad Orc at the left of the pair in the Rootdeep Mine painting. |

### rootwardenSylla — Rootwarden Sylla

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Rootdeep Mine |
| Race | Elf |
| Class | Ranger |
| Subject | A tall alert Elf woman with long pointed ears and a watchful expression. |
| Costume | Leaf-green and warm-brown ranger clothes, a short leaf mantle and practical leather boots. |
| Props | A longbow made from living root wood and a small quiver. |
| Pose | Full body in a right-facing three-quarter stance, bow held at rest while she checks the roots overhead. |
| Palette | Leaf green, warm brown, moss and restrained amber trim. |
| Setting | A simple root-lined mine passage with warm daylight. |
| Humor note | A tiny leaf grows from the bow where her hand wants to grip it. |
| Identity reference | apps/web/public/dungeons/stop-1.webp |
| Identity note | Keep the tall Elf at the right of the pair in the Rootdeep Mine painting. |

### abbotKnell — Abbot Knell

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Rimebarrow |
| Race | Undead |
| Class | Priest |
| Subject | A tall friendly Undead abbot with a clear bone face and a patient smile. |
| Costume | Long pale-teal robes, a soft hood and simple bronze clasps. |
| Props | A bronze hand bell with a wooden handle. |
| Pose | Full body in a right-facing three-quarter stance, lifting the bell as if bringing a choir into time. |
| Palette | Pale teal, bone white, warm bronze and soft ice blue. |
| Setting | A simple stone barrow landing with icicles and a warm lantern. |
| Humor note | He looks like a kindly choir teacher whose singers never quite enter together. |
| Identity reference | apps/web/public/dungeons/stop-2.webp |
| Identity note | Keep the tall robed Undead at the left of the Rimebarrow pair. |

### seerVell — Seer Vell

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Rimebarrow |
| Race | Elf |
| Class | Mage |
| Subject | A slim Elf frost seer with long pointed ears and a calm, thoughtful face. |
| Costume | White and ice-blue layered robes, a soft winter mantle and warm boots. |
| Props | A staff topped with an ice crystal. A small yeti cub is a scene companion, not part of her body or Turnaround. |
| Pose | Full body in a right-facing three-quarter stance, staff upright and her gaze lowered toward the cub. |
| Palette | White, ice blue, pale silver and warm skin tones. |
| Setting | A simple cold cavern landing with one warm lantern and the cub near her feet. |
| Humor note | The yeti cub tries to lick the ice crystal while she remains serious. |
| Identity reference | apps/web/public/dungeons/stop-2.webp |
| Identity note | Keep the slim Elf at the right of the Rimebarrow pair. Keep the cub out of isolated character images. |

### captainTamsinLockbolt — Captain Tamsin Lockbolt

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Broken Vault |
| Race | Human |
| Class | Ranger |
| Subject | A lean older Human woman with a long narrow face, sharp grey eyes, a short silver braid and a dry, confident expression. |
| Costume | A practical blue captain's coat with cream panels and small brass fasteners, a brown leather shoulder guard, fitted trousers and worn tall boots. No hat or crown. |
| Props | A large mechanical crossbow held low in both hands, and a ring of oversized vault keys at her left hip. |
| Pose | Full body in a right-facing three-quarter stance, chest and lead foot to the right, crossbow angled safely down and forward. Her head turns slightly toward the viewer. |
| Palette | Clear blue, cream, warm brown, worn brass and silver hair. |
| Setting | A simple warm stone vault landing, with a soft round brass door behind her. |
| Humor note | The keys at her hip are much too large for any normal lock, and she acts as if this is entirely practical. |
| Identity reference | none |
| Identity note | A new character. Keep her lean shape, silver braid, blue coat and key ring distinct from Brassbelly's round body, red coat and giant feathered hat. She guards the vault supplies. |

### rootkeeperTorv — Rootkeeper Torv

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Broken Vault |
| Race | Elf |
| Class | Warrior |
| Subject | A broad-shouldered Elf man with a visible Elf face, long pointed ears, cropped dark hair and a steady expression. |
| Costume | Large living-root armor fitted around an Elf body, held by worn copper clamps, with moss-green cloth and heavy boots. |
| Props | One broad root shield and a short root-wood blade. |
| Pose | Full body in a right-facing three-quarter stance, root shield forward and both feet firmly planted. |
| Palette | Warm root brown, moss green, copper and natural skin tones. |
| Setting | A simple cracked vault column held together by thick roots. |
| Humor note | A small new shoot has escaped one carefully tightened copper clamp. |
| Identity reference | none |
| Identity note | A new Elf in armor, with normal Elf hands, face and feet. He is not a tree giant and has no branch crown or moss beard. He guards the roots that support the vault. |

### archivistNeraQuill — Archivist Nera Quill

| Field | Brief |
| --- | --- |
| Role | Dungeon Boss |
| Place | Broken Vault |
| Race | Undead |
| Class | Mage |
| Subject | A slim Undead woman with a pale friendly bone face, small round spectacles and an exact, patient expression. |
| Costume | Ink-blue archivist robes with parchment-colored trim, a practical leather belt and soft shoes. No crown. |
| Props | A large floating closed ledger with blank covers, a quill-tipped staff and a little sealed ink bottle on her belt. |
| Pose | Full body in a right-facing three-quarter stance, one hand directing the ledger while the other holds the quill staff. |
| Palette | Ink blue, parchment ochre, bone white, warm brown and small brass details. |
| Setting | A simple warm vault archive alcove with closed books and plain stone. |
| Humor note | Her ledger floats obediently at the exact height needed for a very strict inventory. |
| Identity reference | none |
| Identity note | A new character with no royal symbols, violet gown or green staff light. She guards the vault records. Keep all pages and covers free of letters or symbols. |

## Implementation facts

The Campaign Boss Stage panel shows the full illustration in its enemy
row. Each Dungeon Boss dossier shows a face crop beside the name and
Class. The Broken Vault uses `stop-3-v2.webp`, with measured positions for
the three new figures and their hover and focus lights.

Dungeon results in the Profile use the Dungeon ID. Keep `dungeon-3` so
that saved wins stay attached to the same Dungeon. The existing Replay
version policy hashes the rules source files. A change to Boss IDs in
`dungeons.ts` changes that hash, and older Replay Links then fail the
version check even when battle values stay the same.

## Production status

The maintainer approved both corrected pilot samples on 2026-11-11 and
authorized the remaining production:

- [Baron Brassbelly](../../apps/web/art/bosses/reference/baron-brassbelly/illustration-4ea668fc933b.png).
- [Captain Tamsin Lockbolt](../../apps/web/art/bosses/reference/captain-tamsin-lockbolt/illustration-d26863dfa5da.png).

Both samples now have two complete curved bow limbs and two clear tan
string segments joined at one rear fitting. The extra cord lines are
removed. The implementation agent inspected each full 1086 × 1448 PNG
and its crossbow at native resolution. Each sample folder keeps the
close-up, exact edit prompt, source hashes, 600 × 800 WebP and per-image
review. The current `review.json` points to the corrected sample and has
visual status `ready-for-maintainer-review`. Human approval is
`approved` for the two pilot main illustrations. New files keep human
approval `pending`; a separate visual selection record permits their use
as references under the accepted pilot style.

The overall character identities, poses, clothes and scenes remain.
Small painted details changed between edits; exact pixel preservation is
not claimed. The maintainer accepted the corrected samples and said
“cool, continue.”

The first samples were rejected because Brassbelly lacked a near bow limb
and string, and Tamsin lacked the near string. Their files and rejection
snapshots remain. The first two edit attempts per image failed with
`moderation_blocked`, category `violence`; `crossbow-correction.json`
keeps the request IDs. Short character and prop wording from the Creature
Card pipeline then succeeded. Those first edits restored the missing
parts but left separate string joins and extra cords. Their
`crossbow-correction-creature-style.json` records and per-image reviews
retain those findings. Further local edits joined the main strings and
removed the extra cords. All generated edits used the built-in image_gen
tool. No CLI or API-key workflow was used.

`bun boss:prompts` writes main, cutout and Turnaround prompts for all
twelve characters. `bun boss:export` keeps versioned sources and records
approval against an exact image hash. The scripts and production steps
are in [Boss art](../../scripts/boss-art/README.md).

All 12 sets are complete: 84 assets, each with its exact prompt and source
record. Each character folder has a
seven-image contact sheet. The implementation agent checked the sheets
against the main paintings and inspected Tamsin's crossbow crops at native
resolution. New assets keep human approval pending.

The [main contact sheet](../../apps/web/art/bosses/reference/illustrations-contact-sheet.png)
shows all 12 characters. The game uses 12 full illustrations and 12 face
crops. The new Dungeon 3 painting shows Tamsin, Torv and Nera. Their Boss
IDs, names and story text are connected. All battle values and rewards
match the earlier values. `dungeon-3` stays the same save ID.

In #219 the Red Mesas Boss was Boss Snikkit, and his set reused the art of
Creature Card `goblin.bossSnikkit`. Issue #221 replaces him with Gilda
Gleamgrab and makes her full set from her own Boss Illustration.

`bun boss:check` passes for all 84 assets and 24 public images. It checks
file and prompt hashes, dimensions, transparent pixels and exact main
references. Visual review and human approval are separate records.

Validation also passed for the 148 related unit tests, both Campaign and
Dungeon UI tests, application and art-script type checks, lint, design
tokens and whitespace checks. The UI detector found no issues. The
[desktop and phone review](../../apps/web/art/bosses/reference/ui/review.json)
records the four checked screenshots. The Dungeon rules check confirmed
seven distinct Boss IDs, with no Region Boss ID in a Dungeon.
