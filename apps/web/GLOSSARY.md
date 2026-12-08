# web

React app on TanStack Start. The server renders and streams each page.

## Language

### Load performance

**First Load**: A direct visit to the Town with no saved browser cache and no active Service Worker. It ends at the first tap on Settings that opens the Settings dialog within 50 ms. _Avoid_: cold start, first paint, landing page load

**Warm Load**: A repeat visit to the Town with browser cache or Service Worker cache from an earlier visit. It uses the same Settings tap as First Load, but is extra context for the performance record. _Avoid_: hot load, cached start

### Internationalization

**Locale**: A lowercase BCP-47 language tag that selects which Message Catalog to use (`en-us`, `id-id`). The server picks it for each request: the `app-locale` cookie, then `Accept-Language`. _Avoid_: language, languageCode, lng, resolvedLanguage

**Message Catalog**: The set of Translation Keys and strings for one Locale, owned in `apps/web/src/core/libs/i18n`. _Avoid_: resources, locale JSON, dictionary, i18n file

**Translation Key**: A dot path to one string in a Message Catalog (e.g. `welcome`, `keywords.trample`, `cards.goblin.ankleSnatcher.name`). Game data builds some Translation Keys from IDs. _Avoid_: message ID, i18next paths

**Translation Provider**: React glue that reads the current Locale and exposes `t` / `setLocale`. _Avoid_: I18nextProvider, react-i18next

### Errors

**Error Envelope**: The `{ message }` body the API returns on a failed request. Present on most failures, absent on some — a caller may never assume it parsed. _Avoid_: error response, error body, error payload

### Performance

**First Load**: A visit to a screen with an empty browser cache and no active Service Worker. _Avoid_: cold start, cold load, fresh load

**Warm Load**: A visit to a screen with the Service Worker active and the browser cache ready. _Avoid_: second load, hot load, cached load

### Card presentation

**Facing**: The advance direction of a Creature Card painting. The painting advances to the right of the image, and an enemy Unit on the Board is a horizontal mirror of that painting. _Avoid_: flip, orientation

**Card Frame**: The border, badges and plates around the card art. All cards share one frame metal. The Race or Class shows on the emblem, and the Rank shows only on the gems and the inner trim. The card name is not on the frame. A Skill Card has a variant shape of the frame. _Avoid_: card template, border, card skin

**Hand Card**: The small card in the Hand. It shows the art, the Countdown, the Rank gems, the emblem, and Attack and HP for a Creature Card. _Avoid_: card face, mini card, card thumbnail

**Card Details**: A larger copy of a card with a Details Panel next to it. It shows on hover, long press and keyboard focus for a Hand Card and for a Unit on the Board of either Side, and in the Deck builder. For a Unit, the card shows the current Attack and HP of the Unit, and the Details Panel shows how the Unit is different from its card. _Avoid_: tooltip, card popup, card info, inspect view

**Details Panel**: The text panel next to the card in the Card Details. It starts with the card name, then the fields that the card itself does not show, for example Keywords and flavor text. _Avoid_: side panel, info box, ability box

**Card Thumbnail**: The small copy of the card art, 200 × 267, in `public/card-thumbs`. A grid of many cards shows it, so that the grid does not decode the full art. The Card Details show the full art. _Avoid_: small art, preview image

**Rank Gem**: One pip on the Card Frame, in the Rank color. A card shows 1 Rank Gem for Common and 5 for Legendary. _Avoid_: star, pip socket

**Hand Bar**: The panel at the bottom of the Battle screen. It holds the Deck Pile at the left, the Hand Slots in the middle and the Graveyard Pile at the right. _Avoid_: card tray, footer, hand panel

**Hand Slot**: One of the places for a Hand Card in the Hand Bar, one for each Card up to the Hand Limit. An empty Hand Slot shows that the Hand has room for one more card. _Avoid_: card socket, placeholder

**Card Back**: The face-down side of a card. All cards share one Card Back: the Active Cosmetic of the `cardBack` family, or the Standard Back. _Avoid_: sleeve, card cover

**Deck Pile**: The stack of Card Backs in the Hand Bar, with the number of cards in the Deck. It never shows which cards are in the Deck. _Avoid_: draw pile, library

**Graveyard Pile**: The stack in the Hand Bar that shows the last card that went into the Graveyard, and the number of cards in the Graveyard. _Avoid_: discard pile

### Battle screen

**Top Bar**: The panel at the top of the Battle screen. It holds the two Heroes, the Turn number, the Battle controls, the Handbook button and the Controls Guide button. _Avoid_: header, HUD top, status bar

**Boss Plate**: The plate of one enemy Boss in the Top Bar of a Dungeon Battle: its Lane Strip, name, HP with a notch at each Boss Rule threshold, and the Countdowns of its Hand. A Defeated Boss keeps its plate. _Avoid_: boss bar, boss card, hero panel (a Stage has one Hero panel for each Side)

**Lane Strip**: The column of cells on a Boss Plate, one for each Lane from Lane 1 at the top. The cells of the Front of the Boss are full. _Avoid_: lane map, mini-map, lane pips

**Front Bracket**: The rounded mark on the ground under a Boss across the Lanes of its Front (web ADR-0010). It grows when a Front moves to that Boss. _Avoid_: front zone, territory, lane highlight

**Battle Painting**: The painted ground and background behind the Board, one for each Region. It is a flat 2D image, not a 3D scene. The Squares are not drawn on it. _Avoid_: stage background, backdrop, arena, battlefield map, Board skin

**Status Badge**: The row of Status icons above a Unit on the Board, each with its count when the Status has one. It shows at most 3 Statuses, then "+N". The Details Panel shows the full list and the rules text. _Avoid_: debuff bar, buff icons, status bar, status icons

**Unit Model**: The animated 3D figure of a Unit on the Board. Every Creature Card and every Token has one. It is the only figure that the game shows for a Unit. _Avoid_: 3D unit, rig, mesh, avatar, living card, Cut-out Figure

**Hero Model**: The animated full-body figure of the Player's Hero on the Board, on the Hero screen and in the Bazaar preview. Its person matches the Hero portrait, and its four Gear items match the selected Gear look or the Standard kit. _Avoid_: Hero Unit, avatar, paper doll, character skin

**Raw Export**: The 3D file that Blender writes for a Unit Model or a Hero Model. It is working material for the artists and not a game asset. _Avoid_: source model, master file, original

**Published Model**: The 3D file that the game downloads for a Unit Model or a Hero Model. It keeps the rig, the animation and the appearance of its Raw Export, and it is smaller. _Avoid_: final model, optimized model, build model

**Source Contract**: The committed record of the bounds, the skeleton and the animation of a Raw Export. A Published Model must match its Source Contract. _Avoid_: manifest, checksum, metadata file

**Body Region**: One of the 9 named areas of a Unit Model that a Review Gate can check: head, torso, arm.L, arm.R, leg.L, leg.R, prop, base and effect. Each part has one Body Region. A Raw Export keeps it on each vertex, and a Published Model does not. It is not a **Region** of the Campaign. _Avoid_: zone, part group

**Body Plan**: The shared skeleton, proportions, IK and clip slots that a group of Unit Models uses. A Unit Model belongs to one Body Plan and changes only its own parts, palette and overrides. _Avoid_: rig family, archetype (a rules term), model type, base rig

**Clip Library**: The set of **Base Clips** of each **Body Plan**, and the override layer of each Unit Model. _Avoid_: animation pack, clip bank

**Base Clip**: One of the 9 clips of a **Body Plan**. It has the timing, the weight and the ground contact. _Avoid_: template clip, default animation

**Patch**: The record that a Unit Model changes one **Base Clip**. It names the clip and the override of the **Unit Spec**, and it can replace the timing. _Avoid_: mod, variant

**Unit Spec**: The build description of one Unit Model. It names the Body Plan, the height, the palette, the parts, the props and the clip overrides. _Avoid_: config, manifest, model data

**Turnaround**: The approved four-view drawing of one Unit or Boss character: front, three-quarter, side and back, with a detail sheet. It fixes the appearance of the character from each side. A biped stands in a T-pose, and a beast stands in a neutral pose. The character holds and rides nothing. It keeps its armor, clothes and worn items. _Avoid_: reference sheet, model sheet, concept sheet

**Boss Illustration**: The main full-body painting of one Region Boss or Dungeon Boss. It defines the appearance of that character for its other images. _Avoid_: boss card art, Boss portrait (for the full-body painting)

**Illustration Cutout**: The front figure of a **Turnaround**, painted on transparent pixels, with no background or ground shadow. It keeps the appearance of its source illustration, but not its pose or held items. _Avoid_: Cutout (a 3D review render), sprite, flat Unit Model

**Prop Sheet**: The three-view drawing of one item that a character holds, drawn apart from the character, at true scale to the character. An upright item (a sword, a shield, a banner) has a front, a side and a back view. A level item that points forward (a crossbow) has a side, a top and a front view, because its front and its back show the same outline. A weapon, a shield, a banner, a staff, a wand and a bow each get a Prop Sheet. A mount gets its own **Turnaround**. _Avoid_: weapon sheet, item sheet, prop turnaround

**Review Scene**: The fixed camera, light and clip setup that captures a Unit Model for review. It shows the Unit Model as the player sees it. _Avoid_: preview, viewer, render scene

**Cutout**: A capture of the **Review Scene** with the Unit Model on transparent pixels, with no Battle Painting and no shadow. A **Review Gate** reads it to find the silhouette. It is a full 3D render, not a flat cut-out figure. _Avoid_: mask, matte

**Review Gate**: A deterministic check that blocks a Unit Model from publication when it fails. Each Review Gate answers one question and leaves a JSON record. _Avoid_: check, test (test is code), gate (a Town word and a rules word)

**Low HP**: The state of a Unit or Hero with HP at 1/3 of its Max HP or less. Its Unit Model or Hero Model shows a tired pose at rest; it is presentation only and does not change the Battle. _Avoid_: wounded (that word is avoided for Bleeding), badly damaged, critical, dying

**Keyword Plate**: The small Night Plate with a Keyword name and its value that shows over a Unit in Live when that Keyword occurs, for example "Swarm 2". It shows each time a Keyword changes the Battle, for all Keywords that can occur. _Avoid_: keyword flash, keyword popup, keyword toast, activation

**Wind-up**: The rune ring and the particles at the caster Hero at the start of a Skill Card cast. It looks the same for all Classes: the position of the Hero shows who casts. _Avoid_: charge-up, cast circle, Class aura

**Spell Bolt**: The glow that flies from the caster Hero to the target Squares of a Skill Card, in the color of its effect. _Avoid_: projectile, missile

**Controls Guide**: The list of the keys and the controller buttons that play a full Battle, and what each input does. It opens from the info button in the Top Bar, on hover, on keyboard focus and on press. "Read more" on a Hint for a screen control opens it at the line of its input, and marks that line. _Avoid_: key guide, keyboard help, hotkeys, shortcuts, accessibility info, controls hint

**Controller button**: One button of a controller, named by its position: south, east, west, north, the two bumpers, the two triggers, Select and Start. The name stays the same on every controller: the Controls Guide shows the label of the connected controller for that position (web ADR-0015). _Avoid_: A button, X button, face button, gamepad key

**Battle Log**: The view-only mode of the Battle screen that shows the past moments of the current Battle, or of a Replay that the Player watches. It has the list of Log Entries, and the Board, the Hand Bar and the Heroes show the selected Log Entry. It shows only what the Player of that Battle saw at that moment. It never changes the Battle, and it goes away when the Player leaves the Battle. _Avoid_: replay, rewind, history, combat log, turn history, undo

**Watching a Replay**: The Battle Log of a Replay, not of the current Battle. It has no Live: all of the Battle is in the past. It plays from the first Log Entry, and it does not show the result until the last Log Entry. Then it shows the result with no rewards. It never sends a Command and never changes the Profile. _Avoid_: replay mode, spectate, playback, import

**Replay Link**: A link that holds one full Replay. The Player shares it from the result of a Stage Battle, a Dungeon Battle or a Floor Battle. To open it starts Watching a Replay at once, in place of the Town. _Avoid_: share code, battle export, Battle Log export, replay file

**Log Entry**: One past moment in the Battle Log: one card play, one Unit Action or one Phase effect, with all its results. The Log Entries are under one header for each Turn of a Side. _Avoid_: log line, event, step, history item

**Live**: The current moment of the Battle, as opposed to a Log Entry. "Back to Live" closes the Battle Log. _Avoid_: present, now, current turn

**Battle session**: The current Battle on the screen, from the first Turn to the result, with the Tutorial that plays in it. It is Live, not the Battle Log, and it is not saved. _Avoid_: battle state, game state, session object

### Cosmetics

**Hero portrait**: A Cosmetic of the `heroPortrait` family that defines the person shown by the Player's Hero: its face painting and matching Hero Model. The person stays the same for all Classes, and the Gear look sets the appearance of its Gear. _Avoid_: avatar, hero skin, portrait card, face

**Standard portrait**: The free look of the Hero portrait family, which every Player has: one Human person shared by all four Classes. _Avoid_: default portrait, base portrait

**Board skin**: A Cosmetic of the `boardSkin` family that puts a Lane runner under each Lane of the Board. The Battle Painting stays around the Board. The whole Board shows the Player's Board skin, also the half of the enemy Side. _Avoid_: battlefield skin, arena skin, Battle Painting, board theme

**Lane runner**: The painted strip on the ground under one Lane, with one tile for each Square and a joint between two Squares. Only a Board skin draws it. _Avoid_: lane mat, lane carpet, tile row, lane texture

**Standard ground**: The free look of the Board skin family, which every Player has: the bare Battle Painting with no Lane runner and no drawn Square. _Avoid_: default board, empty skin, no skin

**Gear look**: A Cosmetic of the `gearLook` family that sets one material and style for all four Gear items on the Hero Model and their painted icons. It changes no Gear level and no stat. _Avoid_: Gear skin, armor skin, equipment look, outfit

**Standard kit**: The free look of the Gear look family, which every Player has: the four Gear items and their icons in royal blue, gold and steel. _Avoid_: default Gear, standard Gear, base Gear look

### Town

**Town**: The hub screen of the game, and the first screen that the Player sees. It is a painted view of a town, with one Building for each screen that the Player can open. _Avoid_: Camp, city, hub, home, lobby, main menu

**Building**: One place in the Town that opens one screen when the Player selects it. A Building that has no screen yet is only decoration: it has no label and the Player cannot select it. The Town Gate, the Card shop, the Workshop, the Market, the Barracks, the Dungeons cave, the Heynspire tower and the Seaport quay can be selected. _Avoid_: hotspot, landmark, location, house

**Town Gate**: The Building that opens the Campaign: a large gate with a road that goes out of the Town. _Avoid_: Campaign Building, map house, exit

**Card shop**: The Building that opens the Packs screen: a small house with a purple roof. It opens at Player level 2. _Avoid_: Pack shop, store

**Market**: The Building that opens the Bazaar screen: an open market square with colored tents around a fountain, above the Workshop and right of the Card shop. It has no lock: it opens at any Player level. Its label is above the tents, in the safe area. _Avoid_: Bazaar Building, market square, bazaar stalls

**Barracks**: The Building that opens the Hero screen: a long stone barracks with a fenced training yard. It opens at Player level 5. _Avoid_: Hero Building, armory, training hall

**Dungeons cave**: The Building that opens the Dungeons screen: a cave in grey rocks with ruined pillars, at the right edge of the Town. It opens at Player level 10. It is outside the safe area, so a narrow screen crops it, and the Dungeons shortcut is the sure way in. _Avoid_: dungeon entrance, cave Building, mine

**Heynspire tower**: The Building that opens the Heynspire screen: the white castle with the tall tower and the blue roofs on the hill at the back of the Town. It opens with the first win of Stage 5-10, not at a Player level. Its label is on the walls of the castle, because a wide screen crops the top of the tower. _Avoid_: castle Building, spire Building, endless tower

**Hall of banners**: A wide hall with red roofs and long blue and gold banners in the Town painting, behind the Library and the Card shop. It is only decoration: it has no label and the Player cannot select it. _Avoid_: trophy hall, achievements Building, guild hall

**Seaport quay**: The Building that opens the Seaport screen: the harbour by the sea at the right edge of the Town, with the long piers, the moored ships and the towers with blue roofs, under the Balance Plate corner. It opens at Player level 8. It is outside the safe area, so a narrow screen crops it, and the Seaport shortcut is the sure way in. The current Town painting already has it. _Avoid_: harbour Building, port, dock, pier

**Lock Plate**: The small plate with a lock that replaces the name label of a Building whose screen the Player has not unlocked. It shows the level that opens the screen, or, for the Heynspire tower, the ID of the Boss Stage to win first with a small crown. It has the same tooltip as the Town Bar shortcut: "Opens at level N", or "Win Marrow Castle (5-10) to open". _Avoid_: level badge, locked label

**Town Bar**: The Royal Sash at the bottom of the Town and of each screen except the Battle: a thin blue cloth that holds the names, with the painted icons on it. It has one shortcut for each screen that has a Building, the screens that do not exist yet too, a shortcut back to the Town, and shortcuts to the Objectives dialog and the Handbook. The names that the Player sees are singular: Dungeon, Pack, Objective and Setting. _Avoid_: menu bar, nav bar, footer, dock

**Stowed Town Bar**: The Town Bar when the Player puts it away. It has no cloth and takes no room, so the screen fills the space. Only the roller stays, at the corner of the screen. _Avoid_: collapsed bar, hidden bar, minimized bar, rail

**Handbook**: The dialog that tells how the game works: the rules, the terms and the icons that the Player meets. It opens over the current screen, from the Town Bar and from the Top Bar of the Battle. It has no Building. It explains concepts and does not list cards: the Deck builder lists cards. It has an entry only for a feature that is in the game, and the Player can read all its entries from the start. _Avoid_: Wiki, codex, help, encyclopedia, rulebook, guide

**Chapter**: One group of Entries in the Handbook, for example Battle, Cards, Keywords or Statuses. _Avoid_: category, section, tab

**Entry**: One term in the Handbook, with its icon if it has one, its rule text and links to related Entries. Each Entry belongs to one Chapter. The search also finds an Entry by the words that players use in other games, for example "mana" for Countdown. _Avoid_: article, page, topic, wiki page

**Balance Plate**: The plate in the top-right corner of the Town that shows the Coin, Essence and Heynstone balances of the Player. Each balance tells what it pays for on hover, focus and tap. It shows information only. _Avoid_: wallet, purse, currency bar, resource bar

### Campaign screen

**Story Scene**: A fixed part of the Campaign story shown outside a Battle: the opening of a Region, the Boss scene before the first Fight on its Boss Stage, or the ending after the first Boss win. _Avoid_: cutscene, cinematic, story video

**Story Moment**: One part of a Story Scene, with its own illustration and one or more lines of text. A line is narration or a character's dialogue. The Player chooses when to continue to the next line and Story Moment. _Avoid_: Stage, Phase, frame, scene (for one part)

**Region Map**: The painted map of one Region, with its Trail and its Stage Markers. The Campaign screen shows one Region Map at a time. It is a flat 2D image. _Avoid_: Campaign map, world map, level map, stage map, battlefield map

**Trail**: The road on a Region Map from the first Stage to the Boss Stage, with one stop for each Stage. _Avoid_: path, route, track

**Stage Marker**: The mark on the Trail for one Stage. It shows the state of the Stage, and the Player selects it to play that Stage. _Avoid_: checkpoint, node, pin, level button

**Stage Panel**: The dialog that opens when the Player selects a Stage Marker. It shows the Stage, its enemy Hero, its rewards, the best Stars and the Deck, and it starts the Battle. _Avoid_: stage popup, stage details, pre-battle screen, lobby

**Sweep Result**: The dialog that shows the result of a Campaign Sweep or a Dungeon Sweep: the total rewards of all its Tickets, and the Tickets of that type that stay. _Avoid_: sweep report, auto-play summary, loot screen

### Packs screen

**Pack Stand**: One Pack on the Packs screen: the painted Pack on a wood ledge, then a plate with its name, its Rank bar, its Pack Guarantee line and the Open buttons. _Avoid_: pack card, shop item, offer

**Rank Bar**: The small bar of the Drop Rates of a Pack, with the Rank Gems and the rate of each Rank under it. _Avoid_: odds bar, rarity bar

**Race Stamp**: The round stamp with the Race emblem that the game puts on the Pack art of a Race Pack. A Race Pack has no art of its own. _Avoid_: faction badge, race sticker

**Class Stamp**: The round stamp with the Class emblem of a Skill Card (the Class glyph in ink on parchment) that the game puts on the Pack art of a Class Pack, in the place of the Race Stamp. There are no Class colors. _Avoid_: class badge, skill sticker

**Reveal**: The screen over the Packs screen that shows the cards of the opened Packs. One Pack: 5 face-down cards that flip. Open ×10: a full flip for each Epic and Legendary card, then a grid of all the cards. _Avoid_: pull animation, pack opening

### Hero screen

**Hero screen**: The screen that shows the Player's Hero: its Class, its Hero HP and its 4 Gear items. The Player does Gear upgrades there. It shows the Class of the Active Deck, and it opens the Deck dialog to change it. _Avoid_: Character screen, armory, equipment screen, Gear screen, profile

### Objectives dialog

**Objectives dialog**: The large dialog that opens over the current screen and has 2 tabs: Daily Quests and Achievements. The Player claims all Daily Quest and Achievement rewards there. It has no Building. Only the Objectives shortcut opens it. _Avoid_: Quests screen, Achievements screen, quest log, journal, missions screen, trophy room

**Activity bar**: The bar at the top of the Daily Quests tab that shows the Activity of the week and its Activity checkpoints. _Avoid_: progress bar, quest bar, point bar

**Claim**: The action that adds the reward of one Completed Achievement or Daily Quest to the Profile, on its row of the Objectives dialog. **Claim all** claims all rewards of the open tab: the Daily Quests tab also claims the reached Activity checkpoints. A press on the icon of a reached Activity checkpoint claims it and each reached checkpoint below it. The rules term is the same for a Star chest. _Avoid_: collect (a Collect is for an Expedition of the Seaport), redeem, receive

**Objectives badge**: The small gold count on the Objectives shortcut of the Town Bar: the number of rewards that the Player can claim in the Objectives dialog. It does not show at 0. _Avoid_: notification dot, red dot, alert

### Dungeons screen

**Mine**: The Dungeons screen as one mine that goes down into the earth: one Stop for each Dungeon, deeper with each number, in a column of shaft rock. When the Player selects another Dungeon, the lift stays in its well and the world moves, so the old Stop slides away, the rock goes past and the new Stop comes in. _Avoid_: dungeon list, level select, tabs, shaft section

**Stop**: One Dungeon on the Dungeons screen: the painted lair of that Dungeon, with the empty lift well at its left, the level floor line, the Bosses in the middle and calm rock at the right, under the Dungeon Panel. The Mine puts the same lift cut-out over the well of the selected Stop: the open lift, or the locked lift (gate shut, with a padlock) while the Dungeon is locked, over a dim Stop. _Avoid_: chamber, room, floor, stage

**Boss Mark**: The box of one Boss on a painted Stop, measured on the painting: its center and its top and its bottom, in percent of the Stop. The game lights it when the Player hovers or focuses the Boss Dossier. _Avoid_: boss hit box, boss region, boss glow

**Boss Dossier**: The entry of one Boss in the Dungeon Panel: its pin, its Class seal, its name, Class and wanted line, its Hero HP with a notch at each Boss Rule threshold, its Boss Rules, the Lanes of its Front and its Units at the start. Focus or hover on it lights the Boss on the painting. _Avoid_: boss profile, enemy card

**Depth Gauge**: The rope at the left of the Mine, with one marker for each Stop and the lift cage around the marker of the selected Stop. A press on a marker goes to that Stop. _Avoid_: spine, scrollbar, mini-map

### Heynspire screen

**Tower column**: The tower on the Heynspire screen: one column of 50 storeys, from Floor 1 at the bottom over the clouds to Floor 50 under the summit. It is a list of Floors that the Player selects; the Floor Panel shows the selected Floor. _Avoid_: floor list, ladder, level list, tower map, Floor rail

**Storey**: One Floor in the tower column: its stone, its door with "Floor" and the Floor number, and its status ribbon (Won, Current Floor or Locked). A Boss Floor is a Boss storey: a grander storey with a crown and the banners of its Boss. _Avoid_: floor tile, floor stone, step

**Flight**: A group of 10 Floors that ends on a Boss Floor: Floors 1 to 10, 11 to 20, and so on. The spine of the tower column shows one crown for each Flight. It is a term of the code and the screen only, not a rules term. _Avoid_: tier, chapter, section, stage group, milestone

**Floor Panel**: The parchment sheet docked at the right of the Heynspire screen, open at all times. It shows the selected Floor: its enemy Hero, its first win reward and the Recommended level. For the Current Floor it also has the Deck choice and Fight. A won Floor shows its reward as received, with no Fight, because a won Floor cannot be played again. A locked Floor shows which Floor to win first. _Avoid_: floor popup, floor details, pre-battle screen

### Workshop screen

**Station**: One of the four places of the Workshop screen, one for each action: Combine, Craft, Fuse and Extract. The Player selects a Station on its tab, then a card. A Station marks the cards that it can act on, and its Panel shows only its action. _Avoid_: mode, tab (for the concept), workbench

**Station Panel**: The HUD plate at the right of the Workshop screen for the selected card in the selected Station. The Combine Panel is the ladder of Rank rows, from Legendary at the top to the Base Rank at the bottom, with a Combine on the rung between two rows and the Path to Legendary. The Craft Panel shows the Essence cost and the Base Rank copy that a Craft makes. An Epic or a Legendary card has no Craft, so it is not in the Craft grid. The Extract Panel has a row for each Rank with a copy, each with its Extract. _Avoid_: Rank Panel, card panel, upgrade panel, detail panel

**Spare copy**: A copy of a card that no saved Deck uses: the copies of a card and Rank less the most that one saved Deck uses. An Extract of a spare copy changes no Deck. _Avoid_: duplicate, extra, surplus

**Path to Legendary**: The groove track in the Combine Panel that counts each copy of the card as Base Rank copies (a copy in Rank r is 2^(r − base) of them), and tells the copies and the Coin that are still needed for one Legendary copy. _Avoid_: progress bar, upgrade path

### Bazaar screen

**Bazaar screen**: The screen that the Market opens: the offers that the Player buys with Heynstones, one tab for each Cosmetic family, in front of the inside of the Market. A look that the Player owns can be made the Active Cosmetic there. _Avoid_: shop screen, store screen, market screen

**Inspector**: The right column of the Bazaar screen. It shows the look of the selected tile large, its text, and the one Buy or Use. To show a look there does not make it the Active Cosmetic. _Avoid_: preview pane, detail panel, shelf

**Item plate**: One offer on the Bazaar screen: the painted face of a Card Back or the glyph of its family, the name, and the price, "Owned" or "In use", with **Buy** or **Use**. _Avoid_: offer card, product tile, row

**Card Back shelf**: The plate above the Card Backs that shows the look at the size of a card, with its name and its state. The pointer, the keyboard focus or a press on a plate puts that look on the shelf. _Avoid_: preview pane, try-on window, mirror

**Standard Back**: The Card Back that every Player has, for free, when no Card Back is Active. It is not a Bazaar item and not a Cosmetic. _Avoid_: default skin, basic back

### Seaport screen

**Seaport screen**: The screen of the Seaport: the harbour seen from the water, with the Cargo plaques, the duration row, the Manifest and the berth plate over the calm water at its left. The Player Dispatches the ship and Collects its reward there. The rules own the reward math; the screen sends the device time `now` with each Command. _Avoid_: port screen, harbour screen, idle screen

**Cargo plaque**: One plaque of the Cargo list on the Seaport screen: the icon and the name of one Cargo. A Cargo that the Player level has not opened shows a Lock Plate with "Lv N". _Avoid_: expedition card, destination, route button, offer

**Duration chip**: One chip of the duration row on the Seaport screen: the hours of a voyage and its bonus for each hour, or its Lock Plate. _Avoid_: time button, timer option

**Manifest**: The plate under the duration row that shows what the selected Cargo and duration bring: the full reward as one big number, the device time when the ship is back, and the bonus. The Dispatch is under it. _Avoid_: preview, summary, reward box

**Berth plate**: The parchment plate under the Dispatch that shows the ship: at the berth, away with the time left and the reward that a Collect gives now, or back with the full reward. Collect is on it. _Avoid_: ship panel, timer panel, status box

### Settings

**Mix**: The three volumes and the two switches of the Player setting for sound: Sound, effects and music. _Avoid_: audio config, volume state

**Player setting**: A preference that the Player chooses and that is stored on the device, not in the Profile: Sound, effects, music, motion, Battle speed and the Town Bar. _Avoid_: option, config, preference

### Design System

**Design Foundation**: The one Component Entry that shows the Heynbord materials and the semantic aliases that point to them. It is the first entry in the `Foundation` Category. _Avoid_: Game Foundation, Color Palette, style guide, theme page

**Material Token**: A named color, shadow, type size or radius that holds a value directly, for example `gold` or `parchment`. It is the source of truth for a visual material. _Avoid_: primitive, base token, raw value

**Semantic Alias**: A name that the base components read (`bg`, `primary`, `danger`) and that points at a Material Token. A component may use the alias or the material token. _Avoid_: brand token, mapped token

### Component Catalog

**Component Catalog**: The single page at `/master-design` that displays every core UI component for visual inspection by developers and designers. It is available in development. A production build answers 404. _Avoid_: master design, styleguide, storybook, docs site

**Component Entry**: One component's place in the Component Catalog — its Category membership, its nav item, and its section of the page. _Avoid_: item, doc, page

**Variant Showcase**: One rendered example within a Component Entry, demonstrating a single combination of a component's props. _Avoid_: demo, example, story

**Category**: A named grouping of Component Entries (Buttons, Overlays, Charts, …) that determines both nav grouping and page order. _Avoid_: group, section, tag

## Relationships

- Each selectable **Building** opens one screen for a rules term. The Town Gate opens the Campaign, the Card shop opens the Packs screen, the Workshop Building opens the Workshop, the Market opens the Bazaar, the Barracks opens the Hero screen, the Dungeons cave opens the Dungeons screen, and the Heynspire tower opens the Heynspire screen. The Seaport quay opens the Seaport screen.
- The **Handbook** and the **Card Details** show the same rule text for a Keyword and a Status. The **Card Details** show the name of a **Damage Type** only; its rule is in the Handbook. The Handbook never has its own copy of a rule.
- A **Creature Card** painting has one **Facing**. The Board mirrors that painting for an enemy **Unit**.
- The **Battle Log** shows the Battle Events that the screen already played. It never shows a later moment than **Live**. While it is open, the Live playback pauses.
- **Watching a Replay** uses the **Battle Log** mode, but for a **Replay**, not for the current Battle. It has no **Live**, so it has no "Back to Live". The rules run the Replay again to make its Battle Events.
- A **Replay Link** holds a **Replay** (rules), not a **Battle Log**. The Battle Log is only a mode of the screen, and it has no data to share.
