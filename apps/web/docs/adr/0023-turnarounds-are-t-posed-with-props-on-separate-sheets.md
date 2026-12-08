---
status: accepted
---

# Turnarounds are T-posed, with props on separate sheets

A Turnaround is the input for a later 3D generation. A figure that holds a weapon, a shield, a banner or a mount gives a 3D generator one merged mesh, with hands fused to the item and parts hidden behind it. On 2026-11-16 the maintainer chose to split them.

## The rule

- A **Turnaround** shows the character with nothing in its hands and nothing under it. A biped stands in a T-pose, palms down, feet at shoulder width. A quadruped stands on four straight legs. A flyer spreads its wings. A machine or a structure does not change, and an item built into it stays.
- Armor, clothes and worn items (a quiver, a backpack, a scabbard) stay on the character.
- Each held item (a weapon, a shield, a banner, a staff, a wand, a bow) gets a **Prop Sheet** of three orthographic views, at true scale to the character. An upright item has a front, a side and a back view. A level item that points forward (a crossbow) has a side, a top and a front view: its front and its back show the same outline, and only the top view shows the curve of the bow. A loaded weapon shows its ammunition (2026-11-17, after the first Baron Brassbelly crossbow sheet showed one plan view twice and no bolt).
- A mount gets its own Turnaround. Its rider gets a separate Turnaround, standing.
- An **Illustration Cutout** is the Turnaround front figure on transparent pixels. This replaces the old boss cutout, which kept the illustration pose and its props. No runtime code reads a cutout.
- A card painting and a Boss Illustration do not change: they keep the action pose and the held items. They are the identity of the character.
- Every Turnaround view is square. A T-pose is as wide as it is tall, and it does not fill a 600 × 800 portrait frame.
- The reference files keep the raw PNG and a 2x Real-ESRGAN WebP (quality 90; lossless with alpha for the cutout), with the model and the blend of ADR-0022. They do not load at runtime, so their size is not a cost to the player.

## Considered Options

- **Keep held items in the Turnaround.** Rejected. It was the old rule. The 3D generator cannot separate a hand from a sword grip, and a later swap of a weapon needs a new model.
- **A-pose instead of T-pose.** Not chosen. The maintainer asked for a T-pose. An A-pose deforms the shoulders less, so a later rig can change this.
- **Four views for a Prop Sheet.** Not chosen. Three orthographic views are enough for a hard object, and they cost less to generate.

## Consequences

- The card painting and the Turnaround of the same character show different poses. A reviewer compares the appearance (face, body, costume, palette), not the pose.
- All Turnaround records approved before 2026-11-16 are out of date, and their approval goes back to `pending`.
- The Turnaround and boss-art checkers expect square views, Prop Sheets, mount Turnarounds and a T-pose cutout. The boss asset count is no longer fixed at 84.
- The Unit Spec `props` and the published Unit Models do not change with this ADR. A later 3D build reads the Prop Sheets.
