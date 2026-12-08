import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Mesh, Object3D, Sprite } from "three";
import { MeshBasicMaterial } from "three";

import { fieldLabels, fieldTiles } from "@/features/battle/scene/field-tiles";
import { playback } from "@/features/battle/scene/playback";
import {
  castTileTexture,
  numberTexture,
} from "@/features/battle/scene/textures";

/**
 * The most Field Effects on the Board, each with a tile and a label:
 * for example 4 Blizzards of 9 Squares that do not stack (ADR-0061).
 */
const FIELD_POOL = 36;

const setMaterial = (object: Object3D, color: string, opacity: number) => {
  if ("material" in object && object.material instanceof MeshBasicMaterial) {
    object.material.color.set(color);
    object.material.opacity = opacity;
  }
};

/** A slow breath, so the area reads as an effect, not as a target marker. */
const breath = (time: number): number => 0.9 + Math.sin(time * 2) * 0.1;

/**
 * Each Field Effect on the Board (GDD 4.8, ADR-0061): its Square has a tint
 * in the color of its Damage Type until it ends, only on the Square, with no
 * border, with the number of hits that are left in front of it. It reads the view of
 * the playback clock, so it changes when a `FieldEffectStruck` or a
 * `FieldEffectEnded` event plays. It is on the ground, under the Units, so
 * the Units stay readable.
 */
export const FieldEffects = () => {
  const texture = useMemo(() => castTileTexture(), []);
  const tiles = useRef<(Mesh | null)[]>([]);
  const labels = useRef<(Sprite | null)[]>([]);

  useFrame(() => {
    const view = playback.session?.view;
    const fields = view?.fieldEffects ?? [];
    const lanes = view?.lanes ?? 1;
    const pulse = breath(playback.time);
    const shownTiles = fieldTiles(fields, lanes);
    for (const [index, tile] of tiles.current.entries()) {
      const shown = shownTiles[index];
      if (tile) {
        tile.visible = shown !== undefined;
        if (shown) {
          tile.position.set(shown.x, 0.095, shown.z);
          setMaterial(tile, shown.color, shown.opacity * pulse);
        }
      }
    }
    const shownLabels = fieldLabels(fields, lanes);
    for (const [index, sprite] of labels.current.entries()) {
      const shown = shownLabels[index];
      if (sprite) {
        sprite.visible = shown !== undefined;
        if (shown) {
          const map = numberTexture({
            text: shown.text,
            damageType: shown.damageType,
            crit: false,
          });
          if (sprite.material.map !== map) {
            sprite.material.map = map;
            sprite.material.needsUpdate = true;
          }
          sprite.position.set(shown.x, 0.3, shown.z);
        }
      }
    }
  });

  return (
    <group name="field-effects">
      {Array.from({ length: FIELD_POOL }, (_, index) => (
        <mesh
          key={`field-tile-${index}`}
          ref={(node) => {
            tiles.current[index] = node;
          }}
          rotation-x={-Math.PI / 2}
          visible={false}
          renderOrder={4}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={texture}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      {Array.from({ length: FIELD_POOL }, (_, index) => (
        <sprite
          key={`field-label-${index}`}
          ref={(node) => {
            labels.current[index] = node;
          }}
          scale={[0.7, 0.35, 1]}
          visible={false}
          renderOrder={7}
        >
          <spriteMaterial transparent depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
};
