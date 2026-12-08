# @workspace/web

## Maintenance

- /improve-codebase-architecture
- /improve-codebase-architecture to use /effect ecosystem in both FE and BE

## Debugging

`http://localhost:4100/play?qa&seed=4` in a production build, dev builds hooks always on

```js
// Current 1-second FPS, and the frame distribution since reset.
__THREE_GAME_DIAGNOSTICS__.frames;

// Draw calls of the last frame, and the maximum since reset.
__THREE_GAME_DIAGNOSTICS__.drawCalls;

// Everything as one JSON object.
__THREE_GAME_DIAGNOSTICS__.snapshot();

// Start a new measurement after the Battle is warm.
__THREE_GAME_DIAGNOSTICS__.reset();

// 60 16 57
setInterval(() => {
  const d = __THREE_GAME_DIAGNOSTICS__;
  console.log(d.frames.fps, d.frames.frameMs, d.drawCalls.current);
}, 1000);
```

## Todo

v1:

New Unit Ability:

- Devour N: When this Unit kills an enemy Unit, it gains +N Attack and +N HP, im thinking this Keyword is exclusive to Feral replacing Trample, but do u think its a good idea?
- Retreat N — After this Unit attacks, it moves up to N Squares backward
- Ambush: When regular attacking for the first time, Attack is doubled
- Arctic Barrier: Cannot be affected by buffs or debuffs
- Unrestrained: Cannot be affected by movement restrictions
- Monster Slayer: Deals double damage to Units whose Countdown is 5 or more
- Sunder: Deals double damage to Units with the Keyword Bulwark
- Sunder Magic: Deals double damage to Units with the Keyword Resistance
- Skybane: Deals double damage to Flying Units
- Faith N: When this Unit cures another Unit it gains +1 Life and +1 Attack (combo for Healing Unit)
- Accursed N: Damaged Unit will take extra +N damage from all units magical attacks (all except physical attack)
- Heavy Draw: Range +1. This Unit cannot attack after moving. Shooter only.
- Stationary: This Unit cannot attack after moving (this is a negative traits)
- Inspired: Summoning hero has 50% chance of drawing extra card when summoned
- Inspiration: Reduces the Countdown of a card with the highest Countdown in its summoner's hand by 1 when summoned
- Stun: Damaged Unit have a 20% chance of skipping their next turn
- Iron Guardian: Takes all physical damage that would be dealt to adjacent ally Units
- Spell Guardian: Takes all magic damage that would be dealt to adjacent ally Units
- Disrupt: When this Unit deals damage to enemy hero, the Countdown of 1 lowest countdown card in this enemy’s hero hand is increased by 1
- Purge: Has a 20% chance to remove 1 buff from a random enemy Units every turn
- Vengeance N: Upon dying, deals N damage to enemy hero
- Bloodfeed N: Whenever this Unit takes Physical damage, it gains +N Attack and +N HP
- Spellfeed N: Whenever this Unit takes Magic damage, it gains +N Attack and +N HP
- Rage N: Whenever this Unit takes damage, it gains +N Attack
- Static Shield N: Whenever this Unit takes damage, it deals N Lightning damage to the attacker (except Hero)
- Frost Shield N: Whenever this Unit takes damage, it deals N Frost damage to the attacker (except Hero)
- Flame Shield N: Whenever this Unit takes damage, it deals N Fire damage to the attacker (except Hero)
- Holy Shield N: Whenever this Unit takes damage, it deals N Holy damage to the attacker (except Hero)
- Sniper: Attacks the enemy unit or hero with lowest HP within range (Ranged Units only)

For Unique Unit:

- Unravel: Unit has 25% chance of removing a buff from a random enemy unit each turn
- Soulbound: Upon dying, has a 25% chance of returning to its summoner's hand
- Elusive: Cannot be targeted by single-target Skills
- Shrouded: Cannot be targeted by multi-target or area damage Skills
- Blood Price N: Deals N damage to the player's summoning this Unit when summoned
- Double Strike: Attack 2 times in a single strike
- Dishearten: Any Unit attacking this Unit gain -1 Attack stackable permanently
- Backstab: When possible, will attack enemy Unit directly behind with a double Attack (combined with Flying would be crazy)
- Undead King: When an enemy Units is killed, it will be rebirth by this Keyword as a Skeleton (treated as player's Unit)
- Frighten: Has a 25% chance of returning a random enemy Unit within range to its summoner's hand
- Spell Guard: Reduces magic damage taken to 4
- Brotherhood N: All other friendly Human Units gain +N Attack and +N HP
- Bloodlust N: All other friendly Orc Units gain +N Attack and +N HP
- Wildsong N: All other friendly Elf Units gain +N Attack and +N HP
- Gravebound N: All other friendly Undead Units gain +N Attack and +N HP
- Mob Mentality N: All other friendly Goblin Units gain +N Attack and +N HP
- Primal Instinct N: All other friendly Feral Units gain +N Attack and +N HP
- Summon Familiar: When this Unit deals damage to hero, summon 1 Elfin (1/1) in an adjacent square
- Whirlwind: Attacks all enemy Units or heroes in adjacent squares
- Vampirism: Absorb all Physical damage dealt to HP
- Spell Vampirism: Absorb all Magic damage dealt to HP

New Skills:

Warrior:

- Reflect Physical: Reflect physical damage for 1 turns (the art should be drinking potion)
- Absorb Physical: Absorb physical damage for 1 turns
- Nullify Physical: Nullify physical damage for 2 turns
- Cavalry Slayer: +1 Range. Deals double damage to Units with the Keyword. Cavalry
- Bestow Pivot: Target friendly Unit gains Keyword "Pivot" for 2 turns
- Bestow Retaliate: Target friendly Unit gains Keyword "Retaliate" for 2 turns
- Sacrificial Guard: Your hero will take all damage that would be dealt to target friendly Units for 2 turns
- Immovable Object: friendly Unit cannot move but gains +8 Life and Keywords: Pivot and Retaliate. Last 2 turns.

Ranger:

- Fortify: Reduces non-melee damage by half to friendly units for 2 turns
- Silence: Enemy Unit lose 1 random Keyword for 2 turns
- Slow: Enemy Unit -1 Movement for 2 turns
- Swift Death: Places a card with the highest Countdown from target enemy hero's hand into his graveyard
- Premediation: Your hero takes 5 damage. Draw two cards.
- Disinformation: Returns target Unit to its Summoner's hand. Resets its Countdown to half of its highest number (rounded up).
- Sow Disorder: Increases Countdown of 3 random cards in target enemy hero's hand by 1
- Deadly Blow: Your hero takes 3 damage. Kill target enemy Unit whose Countdown is 3 or less.
- Fatal Opening: Doubles all damage target enemy Unit takes for 1 turn.

Mage:

- Reflect Magic: Reflect magic damage for 1 turns
- Absorb Magic: Absorb magic damage for 1 turns
- Nullify Magic: Nullify magic damage for 2 turns
- Mind Control: apply Charm to enemy for 1 turn (Charm is a new Keyword: The targeted enemy unit is forced to fight on your side against its own allies for the duration of the effect)
- Meditation: Returns 2 random skill cards from your graveyard to your hand

Priest:

- Cleanse: Remove all debuffs to friendly Unit
- Purify: Remove 1 debuff with the longest duration from target friendly Unit and restore 4 Life to it
- Retribution: Inflict debuff to enemy Unit, any damage it deals, it will also receive the same
- Haste: Decreases Countdown of a card with the highest Countdown in target friendly hero's hand by 4
- Zeal: Decreases Countdown of each card in target friendly hero's hand by 1.

New features:

- $grill-with-docs i have a simple goal i want to make a modular 3d model for our hero and its gears ![image.png](t3-context://v1/image/image_0606a86e-fba1-482c-ad25-7491d0e13aee) there should be a base 3d model for each of this portraits ![image.png](t3-context://v1/image/image_c149781a-f2af-4a05-9214-b910909f781a)

i still dont know a lot about 3d model concepts, especially modular thing, jow do we merge the modular things, etc, teach me the best practices

- i want to free some spaces, remove all redundant images or any redundant files, i dont want any files with name v2/v3/fix/updated, keep all without it and treat them as final image
- Lets remove all of these procedural 3d models that should be generated by blender, remove the prd/roadmap/docs that says about it, remove the artifacts, unit spec review, or any script to generate 3d models in blender, but let's keep the prompts to generate the images, illustrations images, turnaround images where we show the front/side/back/etc, because we still need it as an input to tripo 3d (before we use tripo 3d > use stefan 3d ai coupon code??). The issues are it takes a lot of time, takes a lot of space in repo including the unit spec review, wasting tokens/money, the quality of the generated models also not worth it (low poly), let's just generate it using tripo 3d and by default it should use high poly.
- fix all campaign story to use video, dont use GIF, animated SVGs, motion, hyperframes, fframes, it turned out it doesnt worked out very well

1. /grill-with-docs work on new feature called "XXX" (recommend me better name if possible).
1. cleanup all redundant game docs, adrs, rules, etc
1. check if we already finish all "v1" related features from docs, check whats not done in game design and PRD, check all still (draft) things, check roadmap

- gamedev tips how to animate X, dont go too much to implementation details, just give me the big overview how
- search across codebase where the design and the code differ
- search across codebase in a feature where we can add a "measurement" script or CI gate for something
- 42,000–46,000 triangles at 1.6–1.8 MB
- 128,000–131,000 triangles at 5MB
- first load limit for "/play" = 500KB gzip
- battle chunk limit = 400KB gzip (.js)
- battle assets for 1 battle limit: 8MB (3d models, images, music, etc)
- unit card art All 96 Unit GLBs use vertex colors and contain no textures hero size 1.63–1.96 MB and about 42,000–50,000 triangles per model. The limit is 10 MB.

Answers all ur questions automatically with ur best recommendations, except critical questions.

/implement X (use deepseek v4.1 flash MAX only)

Actually remove our prd/roadmap/docs that says about it (we mark it as completed by removing it)

v2:

- brainstorm with me what should be the story/content for region 6 and the next because we already introduce all races in region 1 to 5, and also can we have a deterministic script to automatically generate new Campaign Map with all the stages and rewards, of course the battle and economy itself should be balanced as well
- dynamic og image generation
- add better auth + skills
- add error monitoring, logs with evlog + skills
- add alchemy + cloudflare binding
- save player's progress in DB
- Enemy AI: a search-based AI (for example Monte Carlo) that uses the deterministic engine
- add server side feature flag
- Asynchronous online: an account, a server
- Login rewards, add limit to how many challenge can be taken daily for dungeons and heynspire then introduce entry ticket for both for extra challenge
- https://kingsandlegends-archive.fandom.com/wiki/Auction_House
- https://kingsandlegends-archive.fandom.com/wiki/Guild
- https://kingsandlegends-archive.fandom.com/wiki/Buildings Ranking Board + Arena Real-time PvP or PvP against other players' _saved defense decks_ (the AI controls them)
