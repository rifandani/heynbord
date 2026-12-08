---
status: accepted
---

# Battle effects are procedural shaders and three.quarks particles

This decision replaces the atlas pipeline of [ADR-0008](./0008-battle-effects-stay-in-three-js-not-pixijs.md). The effects stay in the Three.js scene, so their depth is correct. The atlas stays only for the Status Badge icons.

The effects layer (`scene/vfx/vfx-layer.tsx`) has 4 parts:

- **Procedural shader effects** (`vfx/prims.ts`, `vfx/prim-shader.ts`): one uber shader with 19 styles. Examples: a noise flame, a shock ring, a rune sigil, a fresnel dome, lightning, a slash arc, a light column, a poison cloud, frost, chains and vines. Pure functions give the quads for the playback time. Two instanced draws (light and alpha) show all of them.
- **3D ice crystals** (`vfx/crystals.ts`): faceted spikes around a Frozen Unit, and shards at a Freeze or a Frost hit. One instanced draw.
- **Simulated particles** (`three.quarks`, `vfx/quarks-*.ts`): embers, smoke, sparks, shards, snow, bubbles, blood, leaves and motes. The images come from a canvas atlas that the code draws. There is no download. Each recipe has a pool, so a Battle makes no new systems after its first hits.
- **Flash lights**: 3 point lights that always exist. A hit lights the figures near it, and no shader compiles during a Battle.

## Consequences

- The scene clock drives all parts. The QA pause stops the particles, and speed ×2 makes them 2 times faster.
- The shader effects are deterministic, and their unit tests are pure (ADR-0001). The particle simulation is not deterministic. It is only a look.
- With reduced motion, the shader effects stay as a still look that fades. The particles and the flash do not show.
- Heavy hits (Lightning, Fire, Holy, Freeze, Paralyze, Grounded) give a small camera shake.
- A Skill Card cast is one `skill` effect (`scene/skill-cast.ts`, `vfx/skill/`) in 3 beats: the charge of the Class at the caster, the delivery (an arrow, a missile, a beam, a beam from the sky, a wave along a Lane, a rain of arrows, a storm, and more), and the impact of its element after the reveal. The look comes from the effect type, the Damage Type and the Class, not from the card, so a new card with a known effect needs no new art. The cast fits in the time of its CardPlayed event; only the impact stays after it.
- The dev FX lab, the Battle FX entry of the Component Catalog (`/master-design#battle-fx`), shows every Status loop and every burst. Its stage loads lazily. By default it plays every effect in turn. The Effect dropdown plays one burst, one attack tier or one Skill Card cast on a loop, or all casts in turn, and the Zoom dropdown moves the camera closer.
