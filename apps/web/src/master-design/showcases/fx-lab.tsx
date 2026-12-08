/* oxlint-disable anti-slop/no-chained-type-assertions -- the dev FX lab fakes a session and Units with only the fields that the effect layer reads. */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { DamageType, Side, Target } from "@workspace/rules";
import { CARDS, LANE_LENGTH } from "@workspace/rules";
import type { RefObject } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { PerspectiveCamera, Vector3 } from "three";

import { DAMAGE_COLORS } from "@/core/components/game/tokens";
import type { BattleSession } from "@/features/battle/battle-session";
import type {
  BattleView,
  FieldEffectView,
  UnitView,
} from "@/features/battle/battle-view";
import { attackNeed } from "@/features/battle/scene/attack-tiers";
import { EffectsLayer } from "@/features/battle/scene/effects-layer";
import { Environment } from "@/features/battle/scene/environment";
import { FieldEffects } from "@/features/battle/scene/field-effects";
import type { Fx } from "@/features/battle/scene/fx";
import { fxList } from "@/features/battle/scene/fx";
import {
  cameraFrame,
  heroX,
  laneZ,
  squareX,
} from "@/features/battle/scene/layout";
import { playback } from "@/features/battle/scene/playback";
import { skillCastFx } from "@/features/battle/scene/skill-cast";
import type { Status } from "@/features/battle/scene/status-visuals";
import { unitAnchors } from "@/features/battle/scene/unit-anchors";
import { VFX_COLORS } from "@/features/battle/scene/vfx/tokens";
import { VfxLayer } from "@/features/battle/scene/vfx/vfx-layer";

import type { AttackShow, FxLabChoice, Show, SkillShow } from "./fx-lab-shows";
import { ATTACKS, choiceShows, isAttack, isSkill } from "./fx-lab-shows";

const LANES = 3;

/** The Status loops on the far and the near Lane. */
const LOOP_ROWS: readonly (readonly (readonly Status[])[])[] = [
  [["burn"], ["freeze"], ["poison"], ["paralyze"], ["ward"], ["entangle"]],
  [
    ["bleed"],
    ["steadfast"],
    ["exposed"],
    ["grounded"],
    ["hobble"],
    ["burn", "poison"],
  ],
];

/** The middle Lane: the player dummy is at Square 4 and the enemy dummy at Square 7. */
const DUMMY = { player: 4, enemy: 7 } as const;

/** The target of a Skill Card when `side` casts it in the lab. */
const labTarget = (cardId: string, side: Side): Target => {
  const card = CARDS.find((each) => each.id === cardId);
  const enemy: Side = side === "player" ? "enemy" : "player";
  switch (card?.kind === "skill" ? card.target : "none") {
    case "enemyUnit": {
      return { _tag: "Square", lane: 1, position: DUMMY[enemy] };
    }
    case "friendlyUnit": {
      return { _tag: "Square", lane: 1, position: DUMMY[side] };
    }
    case "enemyHero": {
      return { _tag: "Hero", side: enemy, hero: 0 };
    }
    case "enemyLane":
    case "friendlyLane": {
      return { _tag: "Lane", lane: 1 };
    }
    case "area": {
      return {
        _tag: "Square",
        lane: 1,
        position: side === "player" ? 6 : LANE_LENGTH - 7,
      };
    }
    default: {
      return { _tag: "NoTarget" };
    }
  }
};

/** A Skill Card cast, from the player on even rounds and from the enemy on odd ones. */
const skillShow = (show: SkillShow, round: number): Fx[] => {
  const side: Side = round % 2 === 0 ? "player" : "enemy";
  const cardId = show.slice("skill:".length);
  const view = playback.session?.view;
  if (!view) {
    return [];
  }
  const cast = skillCastFx(
    {
      _tag: "CardPlayed",
      side,
      hero: { side, hero: 0 },
      handIndex: 0,
      card: { instanceId: round, cardId, rank: "common" },
      target: labTarget(cardId, side),
    },
    view,
    playback.time,
    side === "player" ? 0.7 : 1.05,
    1
  );
  return cast ? [cast] : [];
};

const DAMAGE_TYPES: readonly DamageType[] = [
  "physical",
  "fire",
  "frost",
  "holy",
  "lightning",
];

/**
 * Two attacks of one tier on the middle Lane: one from the left in one
 * Damage Type, and one from the right in the next Damage Type.
 */
const attackShow = (show: AttackShow, round: number): Fx[] => {
  const { tier, range } = ATTACKS[show];
  const z = laneZ(1, LANES);
  return ([1, -1] as const).map((dir, index) => {
    const fromPosition = dir > 0 ? 4 : 7;
    const toPosition = fromPosition + dir * range;
    const from = { x: squareX(fromPosition), z, height: 1.45 };
    const to = { x: squareX(toPosition), z, height: 1.45 };
    return {
      kind: "attack",
      tier,
      damageType:
        DAMAGE_TYPES[(round * 2 + index) % DAMAGE_TYPES.length] ?? "physical",
      dir,
      from,
      to,
      start: playback.time + index * 0.15,
      event: Math.min(attackNeed(tier, Math.abs(to.x - from.x)), 900) / 1000,
      linger: 0.55,
      seed: round * 7 + index,
    };
  });
};

const STATUS_FIELDS = {
  burn: { burn: 2 },
  freeze: { frozen: true },
  poison: { poisoned: 2 },
  paralyze: { paralyzed: true },
  ward: { ward: 3 },
  entangle: { entangled: true },
  bleed: { bleeding: 2 },
  steadfast: { steadfast: true },
  exposed: { exposed: 2 },
  grounded: { grounded: 2 },
  hobble: { hobbled: 2 },
} as const satisfies Readonly<Record<Status, Partial<UnitView>>>;

interface LabUnit {
  readonly id: number;
  readonly lane: number;
  readonly position: number;
  readonly statuses: readonly Status[];
}

const labUnits = (): LabUnit[] => [
  ...LOOP_ROWS.flatMap((row, rowIndex) =>
    row.map((statuses, index) => ({
      id: rowIndex * 10 + index + 1,
      lane: rowIndex === 0 ? 0 : 2,
      position: index * 2,
      statuses,
    }))
  ),
  { id: 30, lane: 1, position: 4, statuses: [] },
  { id: 31, lane: 1, position: 7, statuses: [] },
];

const unitView = (unit: LabUnit): UnitView => {
  const fields = Object.assign(
    {},
    ...unit.statuses.map((status) => STATUS_FIELDS[status])
  );
  // SAFETY: the effect layer reads only the id, the place and the Status fields of a Unit.
  return {
    id: unit.id,
    owner: unit.position < LANE_LENGTH / 2 ? "player" : "enemy",
    lane: unit.lane,
    position: unit.position,
    frozen: false,
    burn: 0,
    poisoned: 0,
    paralyzed: false,
    ward: 0,
    entangled: false,
    bleeding: 0,
    steadfast: false,
    exposed: 0,
    grounded: 0,
    hobbled: 0,
    ...fields,
  } as unknown as UnitView;
};

/** One Field Effect on each Square (ADR-0061): the Blizzard area has 2 Squares. */
const FIELDS: readonly FieldEffectView[] = [
  {
    id: 1,
    owner: "enemy",
    cardId: "mage.wildfire",
    lane: 1,
    position: 10,
    damageType: "fire",
    turns: 2,
  },
  {
    id: 2,
    owner: "enemy",
    cardId: "mage.blizzard",
    lane: 1,
    position: 1,
    damageType: "frost",
    turns: 2,
  },
  {
    id: 3,
    owner: "enemy",
    cardId: "mage.blizzard",
    lane: 1,
    position: 0,
    damageType: "frost",
    turns: 2,
  },
];

const installSession = (units: readonly LabUnit[]) => {
  // SAFETY: the effect layer reads only these fields of the session.
  playback.session = {
    view: {
      units: units.map(unitView),
      fieldEffects: FIELDS,
      lanes: LANES,
      sides: {
        player: { heroes: [{ front: [0, 1, 2] }] },
        enemy: { heroes: [{ front: [0, 1, 2] }] },
      },
    } as unknown as BattleView,
    speed: 1,
    current: null,
    log: [],
  } as unknown as BattleSession;
};

const Dummy = ({ unit }: { readonly unit: LabUnit }) => {
  const group = useRef<Group>(null);
  useLayoutEffect(() => {
    if (group.current) {
      unitAnchors.set(unit.id, group.current);
    }
    return () => {
      unitAnchors.delete(unit.id);
    };
  }, [unit.id]);
  return (
    <group
      ref={group}
      position={[squareX(unit.position), 0, laneZ(unit.lane, LANES)]}
    >
      <mesh position={[0, 0.55, 0]}>
        <capsuleGeometry args={[0.22, 0.6, 6, 12]} />
        <meshStandardMaterial color={VFX_COLORS.dummyBody} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <sphereGeometry args={[0.17, 16, 12]} />
        <meshStandardMaterial color={VFX_COLORS.dummyHead} roughness={0.6} />
      </mesh>
    </group>
  );
};

/** A tall stand-in for the Hero of a side, where a cast starts. */
const HeroDummy = ({ side }: { readonly side: Side }) => (
  <group position={[heroX(side), 0, 0]} scale={1.6}>
    <mesh position={[0, 0.55, 0]}>
      <capsuleGeometry args={[0.22, 0.6, 6, 12]} />
      <meshStandardMaterial color={VFX_COLORS.dummyBody} roughness={0.6} />
    </mesh>
    <mesh position={[0, 1.15, 0]}>
      <sphereGeometry args={[0.17, 16, 12]} />
      <meshStandardMaterial color={VFX_COLORS.dummyHead} roughness={0.6} />
    </mesh>
  </group>
);

const LabCamera = ({ zoom }: { readonly zoom: number }) => {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) {
      return;
    }
    const frame = cameraFrame(size.width / Math.max(1, size.height), LANES);
    // oxlint-disable-next-line react/immutability -- the R3F camera is a Three.js object
    camera.fov = frame.fov;
    camera.position.set(...frame.position);
    camera.lookAt(new Vector3(...frame.target));
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }, [camera, size, zoom]);
  return null;
};

/** Fires the next burst on the middle Lane at a fixed beat, and moves the clock. */
const Director = ({
  label,
  shows,
  units,
}: {
  readonly label: RefObject<HTMLDivElement | null>;
  readonly shows: readonly Show[];
  readonly units: readonly LabUnit[];
}) => {
  const next = useRef(0);
  const index = useRef(0);
  useFrame((_, delta) => {
    installSession(units);
    if (playback.paused) {
      return;
    }
    playback.time += Math.min(delta, 0.1);
    playback.shake = Math.max(0, playback.shake - delta * 3);
    if (playback.time < next.current) {
      return;
    }
    const show = shows[index.current % shows.length] ?? "hit:fire";
    const round = index.current;
    index.current += 1;
    if (label.current) {
      // oxlint-disable-next-line react/immutability -- the label is a DOM node; a frame loop must not re-render React
      label.current.textContent = `${show} #${index.current}`;
    }
    if (isSkill(show)) {
      next.current = playback.time + 2.4;
      fxList.push(...skillShow(show, round));
      return;
    }
    if (isAttack(show)) {
      next.current = playback.time + 1.8;
      fxList.push(...attackShow(show, round));
      return;
    }
    next.current = playback.time + 1.3;
    const burst = show;
    for (const position of [4, 7]) {
      const x = squareX(position);
      const z = laneZ(1, LANES);
      const height = burst === "push" ? 0.12 : 0.72;
      const fx: Fx[] = [
        {
          kind: "particles",
          burst,
          scale: position === 7 ? 1.4 : 1,
          x,
          z,
          height,
          start: playback.time,
          duration: burst.startsWith("hit:") ? 0.45 : 0.75,
        },
      ];
      if (burst === "heal") {
        fx.push({
          kind: "ring",
          color: DAMAGE_COLORS.holy,
          x,
          z,
          start: playback.time,
        });
      }
      fxList.push(...fx);
    }
  }, -1);
  return null;
};

/**
 * The stage of the Battle FX lab (dev only): dummies with every Status loop,
 * two Field Effects, and the shows of `choice` in turn on the middle Lane
 * (the right burst is a Crit). It fills its parent. Change `choice` with a
 * new `key`: the beat and the round start again.
 */
const FxLabStage = ({
  choice,
  zoom,
}: {
  readonly choice: FxLabChoice;
  readonly zoom: number;
}) => {
  const units = useMemo(() => labUnits(), []);
  const label = useRef<HTMLDivElement>(null);
  const shows = useMemo(() => choiceShows(choice), [choice]);
  // The lab clock and effects, for a QA script that pauses and steps a cast.
  useLayoutEffect(() => {
    Object.assign(window, { fxLab: { playback, fxList } });
  }, []);
  // The lab owns the shared effect list and the fake session only while it shows.
  useEffect(
    () => () => {
      fxList.length = 0;
      playback.session = null;
    },
    []
  );
  return (
    <div
      className="absolute inset-0"
      style={{
        backgroundImage: "url(/battle/hearthvale.webp)",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <Canvas
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true, stencil: false }}
        camera={{ fov: 30, near: 0.5, far: 160, position: [0, 12, 16] }}
      >
        <LabCamera zoom={zoom} />
        <Director label={label} shows={shows} units={units} />
        <Environment />
        {units.map((unit) => (
          <Dummy key={unit.id} unit={unit} />
        ))}
        {(["player", "enemy"] as const).map((side) => (
          <HeroDummy key={side} side={side} />
        ))}
        <FieldEffects />
        <EffectsLayer />
        <VfxLayer />
      </Canvas>
      <div
        ref={label}
        data-fx-label
        className="pointer-events-none absolute top-3 left-3 rounded bg-black/60 px-3 py-1 font-mono text-xs text-white"
      />
    </div>
  );
};

export default FxLabStage;
