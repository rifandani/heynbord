import {
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
} from "three";

import { ICE_FRAGMENT } from "@/features/battle/scene/vfx/ice-shader";
import type { Prim } from "@/features/battle/scene/vfx/prim";
import {
  PRIM_FRAGMENT,
  PRIM_VERTEX,
} from "@/features/battle/scene/vfx/prim-shader";
import {
  ALPHA_STYLES,
  ICE_STYLES,
  MODE,
  STYLE,
} from "@/features/battle/scene/vfx/styles";

/** The most primitives of one blend mode in one frame. */
const PRIM_POOL = 320;

const QUAD = new PlaneGeometry(1, 1);

/** The per-instance data of one primitive mesh. */
export interface PrimBatch {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  readonly attributes: {
    readonly center: InstancedBufferAttribute;
    readonly placement: InstancedBufferAttribute;
    readonly colorA: InstancedBufferAttribute;
    readonly colorB: InstancedBufferAttribute;
    readonly params: InstancedBufferAttribute;
  };
  readonly alpha: boolean;
  /** True for the batch of the ice styles (`ICE_STYLES`). */
  readonly ice: boolean;
}

const dynamic = (size: number) =>
  new InstancedBufferAttribute(
    new Float32Array(PRIM_POOL * size),
    size
  ).setUsage(DynamicDrawUsage);

/**
 * One mesh for the light styles (they add) or for the alpha styles (they
 * blend over the scene, premultiplied). The effects test the depth but do not
 * write it, so a front-Lane Unit hides an effect behind it.
 */
export const makePrimBatch = (
  alpha: boolean,
  time: { value: number },
  ice = false
): PrimBatch => {
  const geometry = new BufferGeometry();
  geometry.setIndex(QUAD.getIndex());
  geometry.setAttribute("position", QUAD.getAttribute("position"));
  geometry.setAttribute("uv", QUAD.getAttribute("uv"));
  const attributes = {
    center: dynamic(3),
    placement: dynamic(4),
    colorA: dynamic(4),
    colorB: dynamic(4),
    params: dynamic(4),
  };
  geometry.setAttribute("aCenter", attributes.center);
  geometry.setAttribute("aPlacement", attributes.placement);
  geometry.setAttribute("aColorA", attributes.colorA);
  geometry.setAttribute("aColorB", attributes.colorB);
  geometry.setAttribute("aParams", attributes.params);
  const material = new ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: PRIM_VERTEX,
    fragmentShader: ice ? ICE_FRAGMENT : PRIM_FRAGMENT,
    defines: alpha ? { PRIM_ALPHA: 1 } : {},
    transparent: true,
    // A mirrored quad has a negative width, so its back faces the camera.
    side: DoubleSide,
    depthTest: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: alpha ? OneMinusSrcAlphaFactor : OneFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const mesh = new InstancedMesh(geometry, material, PRIM_POOL);
  mesh.count = 0;
  // The instances are not in the instance matrices, so the bounds do not apply.
  mesh.frustumCulled = false;
  // After the Units, so that the depth of their figures is in the buffer.
  mesh.renderOrder = alpha ? 4 : 5;
  return { mesh, attributes, alpha, ice };
};

const colors = new Map<string, Color>();

/** A linear color for a hex string, cached. */
const colorOf = (hex: string): Color => {
  const hit = colors.get(hex);
  if (hit) {
    return hit;
  }
  const color = new Color(hex);
  colors.set(hex, color);
  return color;
};

/** Writes the primitives of the blend mode of `batch` to its mesh. */
export const writePrimBatch = (batch: PrimBatch, prims: readonly Prim[]) => {
  const { center, placement, colorA, colorB, params } = batch.attributes;
  let count = 0;
  for (const each of prims) {
    if (
      ALPHA_STYLES.has(each.style) !== batch.alpha ||
      ICE_STYLES.has(each.style) !== batch.ice ||
      count >= PRIM_POOL ||
      each.intensity <= 0.001
    ) {
      continue;
    }
    const a = colorOf(each.color);
    const b = colorOf(each.color2);
    center.setXYZ(count, each.x, each.y, each.z);
    placement.setXYZW(count, each.w, each.h, each.rot, MODE[each.mode]);
    colorA.setXYZW(count, a.r, a.g, a.b, each.intensity);
    colorB.setXYZW(count, b.r, b.g, b.b, 1);
    params.setXYZW(
      count,
      STYLE[each.style],
      each.age,
      each.seed % 997,
      each.extra
    );
    count += 1;
  }
  batch.mesh.count = count;
  for (const attribute of [center, placement, colorA, colorB, params]) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
};
