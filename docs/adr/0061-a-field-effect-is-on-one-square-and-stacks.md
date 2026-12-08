# A Field Effect is on one Square, and the same card stacks

Before, a Field Effect card (*Wildfire*, *Blizzard*) put one Field Effect on its full area, with one count of Turns. Now it puts one Field Effect on each Square of its area. Each Square counts its Turns, and the Board shows the Turns on each Square. When the same Hero plays the same card on a Square that already has its Field Effect, the Turns stack: 2 Turns left and a new play of 2 Turns give 4 Turns. The stack keeps the higher damage of the two Ranks (Player request, 2026-11-13).

## The rules

- **One Square.** Each Field Effect hits only the enemy Unit on its Square. The Squares of one area hit in the order of the area.
- **What stacks.** The same card (the same Card ID) from the same Hero. A different card, or the same card from another Hero, gives a second Field Effect on the Square, and both hit, as before.
- **A partial overlap.** Only the Squares in both areas stack. The other Squares of the new area get a new Field Effect with the Turns of the card.
- **No extra hit.** A stack does not hit 2 times in one End Phase. It hits 1 time in more End Phases.

## Considered Options

- **Keep one Field Effect for the area.** Rejected. A partial overlap cannot show different Turns on its Squares.
- **Stack the damage, not the Turns.** Rejected. The Player asked for more Turns.
- **Stack all Field Effects of the same Damage Type.** Rejected. A Wildfire and a Blizzard have different damage and Statuses, so one Square cannot show both as one count.

## Consequences

- Two Wildfires on the same Squares hit for 4 + 4 in one End Phase before. Now they hit for 4 in each of 4 End Phases. The Units move, so the later hits often find no Unit. A Frozen Unit does not move, so a Blizzard stack keeps a Unit Frozen for more Turns (the Blizzard lock of [Archetypes](../game/08-archetypes.md)).
- The AI scores a stacked Square with no hit in this End Phase and all hits of the play later.
- The battle shows one `FieldEffectStruck` for each Square. Each strike is a short beat, and the Battle Log shows the strikes of one card in an End Phase as one entry.
