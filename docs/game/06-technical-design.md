# 06 — Technical Design

## 1. Summary

Heynbord runs in the existing Bun monorepo. There are two main parts:

- **`packages/rules`** (`@workspace/rules`): a pure TypeScript package with all game rules. It does not use React, Three.js or the DOM. It is deterministic.
- **`apps/web`**: the existing React app. It shows the menus, the Deck builder and the Workshop with React components. It shows the Battle in a Three.js scene with React Three Fiber.

[ADR-0006](../adr/0006-game-rules-are-a-deterministic-package.md) records why the rules are a separate package. [ADR-0007](../adr/0007-effect-is-the-application-runtime.md) records why `apps/web` runs its logic as Effect programs and keeps its shared state in Effect Atoms.

## 2. Architecture

```text
┌──────────────────────────── apps/web ────────────────────────────┐
│                                                                  │
│  React UI (React Aria, TanStack Router)                          │
│  Town · Deck builder · Workshop · Settings                       │
│                                                                  │
│  Battle view                                                     │
│  ┌──────────────┐  Commands   ┌────────────────────────────────┐ │
│  │ Hand and HUD ├────────────►│ Battle controller              │ │
│  │ (React)      │             │ - sends Commands to the rules   │ │
│  └──────────────┘             │ - plays Battle Events in order │ │
│  ┌──────────────┐  Events     │ - controls speed and skip      │ │
│  │ 3D scene     │◄────────────┤                                │ │
│  │ (R3F, drei)  │             └───────────────┬────────────────┘ │
│  └──────────────┘                             │                  │
│                                               │                  │
│  Save store (IndexedDB) ◄── Profile ──────────┤                  │
│  Message Catalogs (en-us, id-id)              │                  │
└───────────────────────────────────────────────┼──────────────────┘
                                                │ import
┌──────────────────────── packages/rules ───────▼──────────────────┐
│  Battle engine · Card data · Deck rules · Workshop rules         │
│  Rewards · Enemy AI · Seeded random · Profile model              │
│  (pure TypeScript, no DOM, no React, no Three.js)                │
└──────────────────────────────────────────────────────────────────┘
```

In v2, a server also imports `packages/rules` and checks asynchronous PvP results with the same code.

## 3. The rules package

### 3.1 Principles

1. **Pure functions.** The main function is `step(state, command) → Result<{ state, events }, RuleViolation>`. It does not change the input state. It uses Effect data modules (`Schema`, `Data`, `Match`, `Array`, `Result`), but not the Effect runtime ([ADR-0006](../adr/0006-game-rules-are-a-deterministic-package.md#amendments)).
2. **Deterministic.** All random results come from a seeded random number generator inside the state. The package never calls `Math.random()`, `Date.now()` or other sources that change.
3. **Integer math.** All game values are integers. Percentages are stored as basis points (1% = 100). This gives the same result on all browsers and on the server.
4. **Data-driven content.** Cards, Stages, Floors and rewards are data. Effect `Schema` schemas check the data when tests run and when the app loads it.
5. **No text.** The package returns IDs and values, not text. `apps/web` changes IDs into text with the Message Catalogs.

### 3.2 Main types

The types are in [`packages/rules/src/battle/types.ts`](../../packages/rules/src/battle/types.ts). The code is the source of truth. This list only tells what each main type is for.

| Type | Purpose |
| --- | --- |
| `BattleSetup` | The input of a new Battle: the Battle seed, the Stage, and the Player's Class, Deck, player level and Gear. |
| `BattleState` | The full state of one Battle. It is plain data, so you can save it, send it to a server and compare it. It holds the seeded random state. |
| `Command` | A Player action: `PlayCard` (a Hand index and a `Target`) or `EndTurn`. |
| `BattleEvent` | One thing that happened in the Battle, in order. `apps/web` plays each event as an animation. |
| `RuleViolation` | The reason that `step()` refuses a Command, for example a card that is not Ready. |
| `BattleResult` | The winner and the reason: all Heroes Defeated, or the Turn limit. |

The Resolution Phase runs completely inside `step()` when the rules get the `EndTurn` Command. The app gets the list of Battle Events and plays them as animations. The rules never wait for an animation.

### 3.3 Replay

A Battle replay is: the Battle seed, the two Decks, the Stage ID, and the list of Commands. When the app runs the same Commands again, it gets the same Battle Events. This supports:

- Replays (BAT-14)
- Bug reports and shared Battles: after a Stage Battle, a Dungeon Battle or a Floor Battle, the Player shares a Replay Link (`/play#replay=…`, [web ADR-0011](../../apps/web/docs/adr/0011-a-replay-link-is-the-only-url-that-opens-a-screen.md)). The link holds the Replay and a hash of the rules and the content of the build (`apps/web/scripts/rules-hash.ts`). A build with another hash refuses it.
- Result checks on the server in v2

### 3.4 Enemy AI

The AI is a function `chooseCommand(state) → Command` in [`packages/rules/src/ai/choose-command.ts`](../../packages/rules/src/ai/choose-command.ts). It plays for the active side. It returns one Command: the `PlayCard` with the best score, or `EndTurn` when no play has a score above 0. The caller applies the Command with `step()` and calls `chooseCommand` again, because each play changes the scores.

It uses only information that the active side can see (`visibleTo`): the Hand of the other side shows only Countdowns, and no Deck order or random state is visible. It uses the score method in GDD section 9. The same function runs Auto-play.

### 3.5 Content data

- One file for each Race or Class with its card definitions.
- Card abilities use **effect templates** with parameters, for example `{ effect: "damage", amount: 3, damageType: "fire", area: { w: 2, h: 1 } }`.
- The card text in the UI comes from the same template ID and parameters. One Translation Key for each template gives the text in both languages. This keeps translation work small.

## 4. The 3D Battle scene

### 4.1 Libraries

- `three`, `@react-three/fiber`, `@react-three/drei`. Add them to `apps/web`.
- Optional: `@react-three/postprocessing` for bloom. Turn it off on low-end devices.

### 4.2 Scene structure

- The current game screen has its active `<Canvas>`: Battle, the Hero screen or the Bazaar previews. The Bazaar shows the shared Hero Model preview at the right of the Hero portrait shelf and of the Gear looks shelf, each as a small canvas. The Town is a 2D painting with no Canvas. Load these scenes as lazy chunks, so the Three.js code is not in the first bundle. The accepted [Hero Model design](./21-hero-models.md) extends the previous Battle-only rule.
- The ground is a Battle Painting behind the transparent canvas (web ADR-0006). An optional Board skin draws Lane runners.
- Every Unit is a rigged 3D Unit Model ([Art Direction 2.2](./05-art-direction.md#22-rigged-unit-models)). Each Creature Card and each Token has one. There is no Cut-out Figure and no per-Battle model-type limit. Each model must stay in the model budget (section 6).
- The Battle loads every Unit Model that can appear before the Board shows: both Decks, the start Units, possible Tokens and Boss Rule summons. A failed load blocks the Battle and offers a retry.
- The Player's Hero has a full-body Hero Model that wears the selected Gear look, with a complete 2D portrait fallback while required model parts load or fail. A new Replay captures portrait and Gear look IDs at Battle start; existing Replay links stay readable ([web ADR-0017](../../apps/web/docs/adr/0017-a-replay-keeps-the-original-hero-appearance.md)). These IDs change presentation only.
- Damage numbers and Unit stats use drei `Text` or HTML overlays. Select the option with better performance during Milestone 1.

### 4.3 Event player

- The Battle controller keeps a queue of Battle Events.
- Each event type has an animation handler that returns a promise.
- Speed ×2 halves the duration of all animations. Skip resolves all animations at once and shows the final state.
- The scene state always comes from the last applied event. The scene never calculates game rules.

### 4.4 Input

- Desktop: drag and drop from the Hand to a Square, or click and click.
- Touch: tap the card, then tap the Square. Drag is also possible.
- Keyboard: arrow keys select the card and the Square, Enter plays, E ends the Turn.
- Card Details of a Unit (UI-05): each Unit has a hidden hit box. A ray from the camera hits the hit boxes in each frame, so a Unit that walks away from a still mouse closes its Card Details. The hit boxes have no pointer handlers, so a click on a target marker under a Unit still plays the card. The tap that ends a long press never plays a card. The I key starts the keyboard Inspect mode: the arrow keys go from Unit to Unit, and Esc or I stops it.
- For a Creature Card, use raycasting on the Squares of the Summon Zone only. Highlight legal Squares. The player selects a Square, not a Lane.

## 5. Save data

- Storage: IndexedDB, through a small wrapper.
- The **Profile** model is in the rules package. It has: player level and XP, Coin (as a number of Copper), Heynstones, Essence, owned card copies, Decks, unlocked Deck slots, Gear levels, Stage results, Dungeon results, claimed Star chests, Unopened Packs, the Pack state, a reward random state, Heynspire progress, Achievements, Cosmetics and seen Hints.
- Settings are not in the Profile. Language, sound and reduced motion are about the device and the person, so they stay in `localStorage` on the device. An import does not change them.
- There is one Profile in each browser. An import replaces it after a confirmation. A Battle that is not finished is not saved: after a page load it gives no result.
- Each save has a `schemaVersion`. Migrations are pure functions in the rules package: `migrate(v1) → v2 → v3`.
- The app saves after each Battle and after each Workshop, Pack, Gear or Bazaar action.
- **Export:** a JSON file with the Profile and a checksum. **Import:** check the schema and the checksum, run migrations, then replace the save only if all checks pass.
- In v2, the server keeps the Profile and does all reward and Workshop actions. The local save becomes a cache. The shape of the Profile stays the same.

## 6. Performance budgets

| Item | Budget |
| --- | --- |
| First JavaScript bundle (Town screen) | Less than 500 KB gzip |
| Additional Battle JavaScript (UI, scene and enabled features) | Less than 5,000,000 bytes, gzip level 9. Exclude the initial `/play` graph from the same build. |
| Assets for one Battle | Less than 50,000,000 published bytes before HTTP compression. Count both Decks, start Units, possible Tokens, appearance, cosmetics, original card art, every Unit Model, decoder assets, painting, FX, music and the larger result sting. Shared URLs count once; a warm cache gives no credit. |
| Selected Hero appearance | At most 10,000,000 published bytes before HTTP compression for body, textures, animations and selected Gear, including shared files. The whole-Battle asset budget still applies; this ceiling is not an extra allowance. |
| Draw calls in a Battle | Less than 150 |
| Texture size | Card art 600 × 800 WebP at quality 80 (larger than the largest view of a card at device pixel ratio 2). The 16 Human Creature Cards and the 10 Warrior Skill Cards are 1200 × 1600 WebP (about 160 to 500 KB each). For other textures, use KTX2 (Basis) or WebP. |
| Frame time | 16.7 ms on desktop. 33 ms on a mid-range phone. |
| Device pixel ratio | Maximum 2. Lower it when the frame rate drops. |
| Rigged Unit model | 8,000 triangles or fewer, at most 30 bones, 1 material and 1,572,864 bytes (1.5 MiB) for each published GLB. Require Draco or Meshopt compression. Model textures use KTX2, at most one image of 1024 × 1024; vertex-colored models need no image. |
| Rigged models in one Battle | Every Unit on the Board has a Unit Model. There is no limit on the number of model types. |

- Every Unit Model is texture-free and vertex-colored. A future model that needs a texture uses one KTX2 image of at most 1024 × 1024.
- Opening a Stage Panel preloads its Battle Painting and FX atlas. Fight reuses the same asset URLs and image cache.
- Load all Unit Models that can appear in the Battle before the Board shows. Count each model once, including both Decks, the start Units, possible Tokens and Boss Rule summons. A failed model load does not use a Cut-out Figure. If the Android target fails, lower the DPR, shadows and effects first; use a lower-detail model only after a measurement.
- Run `bun check:battle-budget` for the two explicit Stage/Deck fixtures. See [Battle budget measurement](./20-battle-budgets.md) and the dated records in [performance](./22-performance.md). Exact byte thresholds fail.
- Measure with the browser profiler and `r3f-perf` in each Milestone.

## 7. Languages

- The game uses the existing Message Catalogs in `apps/web` (`en-us`, `id-id`).
- Card names, flavor text and template text use Translation Keys. Example keys: `card.human.shieldbearer.name`, `effect.damage.area`.
- A unit test checks that each Translation Key exists in both catalogs.

## 8. Tests

| Layer | Tool | Scope |
| --- | --- | --- |
| Rules unit tests | Vitest (Node) | Each rule in GDD section 4, each Keyword, each Workshop action, migrations. Follows [ADR-0001](../adr/0001-unit-tests-are-pure-module-logic.md). |
| Determinism tests | Vitest | Run the same replay many times and compare the results. Property tests with random Decks and seeds. |
| Content tests | Vitest | All card and Stage data pass the Effect `Schema` schemas. All Translation Keys exist. |
| Balance simulations | Vitest + Bun script | Headless AI-against-AI Battles. `bun run sim` in `packages/rules` reports the win rates of each Stage, each Dungeon, each Heynspire Floor and each Matchup (GDD section 13). `bun run sim economy` simulates Players to level 30 with a win chance for each Battle (Economy 7.1). `bun run sim skill-swap` measures each Skill Card against a Creature Card with the same Countdown ([08 — Archetypes, 3.3](./08-archetypes.md#33-skill-card-swap)). The logic is in `src/simulation/` and has unit tests. CI fails when a win rate is not on its target or a Pacing target of Economy 4 misses (`bun run rules:sim:check`). |
| Economy simulation | Bun script | Reports the pacing targets (Economy section 4). |
| End-to-end | Playwright | Start the game, finish Stage 1-1, open a Pack, Combine, export and import the save. |

## 9. Deployment

- v1 deploys as a static SPA with the existing build and CI.
- Battles target online play. Keep normal PWA caching for faster loads. There is no offline Battle availability guarantee or preparation process. Add server availability checks with the future database integration; do not add a separate pre-Battle connection gate.
- v1 has no backend.

## 10. Plan for v2 (online)

| Need | Plan |
| --- | --- |
| Accounts | An auth provider. Decide in a v2 ADR. |
| Server | A TypeScript server that imports `@workspace/rules`. |
| Asynchronous PvP | The defender saves a defense Deck. The attacker's client runs the Battle with the AI for the defender, and sends the seed and Commands. The server runs the replay again and accepts the result only if it is the same. |
| Rewards and Workshop | Only the server changes the Profile. |
| Real-time PvP and co-op | Later. The server runs `step()` and sends Battle Events to the clients. |
