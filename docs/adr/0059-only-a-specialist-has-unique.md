# Only a Specialist has Unique

[ADR-0013](0013-v1-has-90-creature-cards.md) gave each Race one named Epic champion with Unique. [ADR-0048](0048-a-base-rank-legendary-creature-card-is-a-specialist.md) then gave each Race a Specialist with Unique. Thus each Race had 2 Unique cards, and Unique did not mark the one card that is the strongest named figure of its Race. Now only a Specialist has Unique. No Epic card has it.

Unique uses 0 Power Points (GDD 13). Thus 3 champions only lose Unique. The other 3 get a Keyword in its place, and their HP pays for it:

| Card | Countdown | Change | Common Attack / HP | Power | Budget | Deviation |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| Marshal Elian Voss | 6 | Unique removed | 2 / 14 | 47 | 46.3 | +1.6% |
| Warchief Grukka | 6 | Unique removed | 5 / 11 | 47 | 46.3 | +1.6% |
| Lethiel, First Gardener | 5 | Unique removed | 2 / 15 | 42 | 41.3 | +1.6% |
| Boss Snikkit | 5 | Bulwark 1 replaces Unique | 4 / 9 (HP was 10) | 43 | 41.3 | +4.1% |
| Old Frostmaw | 6 | Bulwark 1 replaces Unique | 5 / 10 (HP was 12) | 47 | 46.3 | +1.6% |
| Sir Odo, the Last Taxman | 4 | Regenerate 1 replaces Unique | 5 / 7 (HP was 8) | 39 | 36.4 | +7.2% |

- **Boss Snikkit:** his mine cart is his armor. He keeps Attack 4 for his Fire hits.
- **Old Frostmaw:** its hide is thick with old ice. It keeps Attack 5 for Trample. Its Power Points stay below Gorehorn Red Maw (48), so the Specialist rule of [ADR-0054](0054-each-specialist-has-a-second-keyword.md) holds.
- **Sir Odo:** Rebirth brings him back at 1 HP, and Regenerate heals him from there. Bulwark 1 at 5 / 7 is at +9.99%, on the edge of the band, so Regenerate 1 keeps his Power Points the same.

All 6 cards pass the ±10% band and the pairwise rule of [ADR-0055](0055-a-higher-base-rank-gives-a-power-budget-bonus.md).

## Considered Options

- **Keep Unique on the Epic champions.** Rejected. Unique costs 0 points, so it only limits the Board, and it makes a Specialist less special.
- **Bulwark 1 on Sir Odo.** Rejected. It puts him at +9.99% of his budget.
- **Regenerate 2 on Old Frostmaw at 4 / 12.** Rejected. It lowers the Attack that Trample uses.

## Consequences

- The content test checks that only a Base Rank Legendary card has Unique.
- The Unique tests use Ser Aldric Stonewall.
- Stage 2-10 has Warchief Grukka as a Start Unit and 1 Grukka copy in its Deck. Now the enemy can play the copy while the Start Unit is on the Board. One run of `bun scripts/simulate.ts 1000 --check` in `packages/rules` passes, and the 2-10 win rates and 3★ shares did not change.
