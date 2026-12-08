# Heynbord game documents

These documents define **Heynbord**. Heynbord is a web game: a fantasy collectible card game with lane battles that resolve automatically. It is a spiritual successor to *Kings and Legends* (2013) and *Rise of Mythos* (2013–2019).

All documents use ASD-STE100 Simplified Technical English.

## Reading order

| No. | Document | Purpose | Owner |
| --- | --- | --- | --- |
| 01 | [Design Pillars](./01-design-pillars.md) | The 5 rules that all design decisions must obey. | Game director |
| 02 | [Game Vision](./02-game-vision.md) | What Heynbord is, who it is for, and why it exists. | Game director |
| 03 | [Game Design](./03-game-design.md) | The full rules: battle, cards, progression, modes and content. | Game designer |
| 04 | [Product Requirements](./04-prd.md) | Requirements with IDs and priorities for v1, and release criteria. | Product owner |
| 05 | [Art and Audio Direction](./05-art-direction.md) | Visual style, AI art workflow, camera, UI and audio. | Art director |
| 06 | [Technical Design](./06-technical-design.md) | Architecture, the rules package, rendering, save data and tests. | Lead engineer |
| 07 | [Economy](./07-economy.md) | Currencies (Coin and Heynstones), sources and sinks, packs, the Bazaar, costs and future monetization rules. | Game designer |
| 08 | [Archetypes](./08-archetypes.md) | The Archetypes (reference Decks for balance) and the results of their Matchups. | Game designer |
| 09 | [Roadmap](./09-roadmap.md) | Milestones for v1 and the plan after v1. | Product owner |
| 10 | [Card Concepts](./10-card-concepts.md) | The gameplay draft and art brief for each Card and Token, and the image prompt for each Skill Card and Token. | Game designer and art director |
| 11 | [Town Concepts](./11-town-concepts.md) | The art brief, the positions and the image prompts for the Town. | Art director |
| 12 | [Region Concepts](./12-region-concepts.md) | The art brief and the positions for each Region Map of the Campaign. `bun campaign:prompts` makes the image prompts. | Art director |
| 13 | [Battlefield Concepts](./13-battlefield-concepts.md) | The art brief and the positions for each Battle Painting. `bun campaign:prompts` makes the image prompts. | Art director |
| 14 | [Campaign Stages](./14-campaign-stages.md) | The design of each Stage: place, enemy, new thing, enemy Deck, first-win card and win-rate target. | Game designer |
| 15 | [Achievements](./15-achievements.md) | The rules for Achievements, Feats and Tallies, the list of Achievements with their rewards, and the Achievements tab. | Game designer |
| 16 | [Cosmetic Concepts](./16-cosmetic-concepts.md) | The art brief and the image prompts for the Card Backs. `bun card-back:prompts` makes the prompts. | Art director |
| 17 | [Hero Portrait Concepts](./17-hero-portrait-concepts.md) | The art brief and the image prompts for the Hero portraits. `bun hero-portrait:prompts` makes the prompts. | Art director |
| 18 | [Board Skin Concepts](./18-board-skin-concepts.md) | The art brief and the image prompts for the Square sheets of the Board skins. `bun board-skin:prompts` makes the prompts. | Art director |
| 19 | [Gear Look Concepts](./19-gear-look-concepts.md) | The art brief and the image prompts for the 4 Gear icons of each Gear look. `bun gear-look:prompts` makes the prompts. | Art director |
| 20 | [Battle Budgets](./20-battle-budgets.md) | The counting rules, explicit fixtures, CI command and Battle music record. | Lead engineer |
| 21 | [Hero Models](./21-hero-models.md) | The 22 accepted decisions for eight 3D Hero appearances, visible Gear, animations, previews, Replay appearance and release checks. | Lead engineer |
| 22 | [Performance Records](./22-performance.md) | The dated measurements of the game: frame rate, First Load, bundle size and the pass or fail of each requirement. | Lead engineer |
| 23 | [Region Story Scenes](./23-region-story-scenes.md) | The agreed MOD-07 trial, its [Hearthvale](./scenes/hearthvale-storyboard.md), [Red Mesas](./scenes/red-mesas-storyboard.md), [Glowcap Hollows](./scenes/glowcap-hollows-storyboard.md), [Thornwood](./scenes/thornwood-storyboard.md) and [Hollow Marches](./scenes/hollow-marches-storyboard.md) storyboards. | Game designer and art director |
| 24 | [Quests](./24-quests.md) | The rules for Daily Quests and Activity, the goal pool, the Objectives dialog and the Quest model of the economy sim. | Game designer |
| 25 | [Boss Illustrations](./25-boss-illustrations.md) | The accepted scope for separate Region and Dungeon Boss characters, their image sets and their use in the game. | Game designer and art director |

One person (the solo developer) has all the roles. The roles show which point of view each document has.

## Related files

- [`packages/rules/GLOSSARY.md`](../../packages/rules/GLOSSARY.md): the game glossary. All documents use its terms.
- [ADR-0006](../adr/0006-game-rules-are-a-deterministic-package.md): why the game rules are a separate deterministic package.
- [ADR-0008](../adr/0008-heynstones-buy-only-cosmetics-and-conveniences.md): why Heynstones buy only Cosmetics and Conveniences.
- [ADR-0013](../adr/0013-v1-has-90-creature-cards.md): why v1 has 15 Creature Cards for each Race.

## Status of names

A name marked **(draft)** is a proposal. You can change it without a new design review. Usual words, for example Bazaar or Militia Recruit, are not names that need a design review.

Documents 01 to 04, 06 and 07 are a baseline. A change to a rule needs a design review or an ADR. Documents 05, 08 and 10 to 17 change with the content.

## Decision record

These decisions come from a design review on 2026-10-03:

| Topic | Decision |
| --- | --- |
| Product type | Spiritual successor. All names, lore, units and art are new. |
| Online scope | v1 is single player with a local save. v2 adds asynchronous online play. |
| Business model | Free-to-play with cosmetics only. v1 has no real-money payments. The Bazaar uses only earned Heynstones. |
| Visual style | 2.5D: card art on planes in a 3D scene. |
| Team | One developer. AI tools make the art. |
| Schedule | Playable alpha in about 3 months. v1.0 in about 6 months. |
| Platform | Desktop browser first. The layout also works on mobile in landscape. |
| App structure | The game is in `apps/web` with React Three Fiber. The rules are in `packages/rules`. |
| World and tone | Heynbord is the name of the world. Bright high fantasy with some humor. |
| Resource system | Countdown hand, as in the original. |
| Board | Lanes, 12 squares long. Stages use 3 lanes. Dungeons, Heynspire and multiplayer use 4. |
| Battle control | Automatic and deterministic, with speed control and skip. A Sweep gives repeat-win rewards with no Battle. |
| v1 card set | 4 Classes, 6 Races, 5 Ranks, 96 Creature Cards and 40 Skill Cards. |
| Progression | Combine (no failure), Extract, Craft and hero gear. No Energy and no VIP. |
| Languages | `en-us` and `id-id` from v1. |

- [Battle budgets](./20-battle-budgets.md) — counting rules, explicit fixtures and CI command.
