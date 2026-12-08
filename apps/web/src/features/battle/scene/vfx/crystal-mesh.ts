import {
  CylinderGeometry,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
  InstancedBufferAttribute,
} from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Crystal } from "@/features/battle/scene/vfx/crystals";
import { NOISE_GLSL } from "@/features/battle/scene/vfx/glsl";

/** The most crystals in one frame. */
const CRYSTAL_POOL = 192;

const VERTEX = /* glsl */ `
attribute vec2 aLight;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vObj;
varying vec3 vWorld;
varying float vLight;
varying float vSeed;
void main() {
  mat4 world = modelMatrix * instanceMatrix;
  vec4 at = world * vec4(position, 1.0);
  vNormal = normalize(mat3(world) * normal);
  vView = normalize(cameraPosition - at.xyz);
  vObj = position;
  vWorld = at.xyz;
  vLight = aLight.x;
  vSeed = aLight.y;
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;

/**
 * Glacial ice. A deep blue heart that goes pale and clear at the thin edges,
 * fracture planes inside the crystal at three depths (a cheap parallax, so
 * the ice has volume), an iridescent fresnel rim, a sharp sun glint, frosted
 * rime that creeps up from the base, glitter that twinkles on the facets, and
 * a band of cold light that sweeps up through the ice every few seconds.
 */
const FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vObj;
varying vec3 vWorld;
varying float vLight;
varying float vSeed;
${NOISE_GLSL}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vView);
  vec3 sun = normalize(vec3(-0.55, 0.75, 0.45));
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float fres = spow(1.0 - facing, 3.0);
  float key = max(dot(n, sun), 0.0);
  vec3 hv = normalize(sun + v);
  float spec = spow(max(dot(n, hv), 0.0), 90.0);
  float sheen = spow(max(dot(n, hv), 0.0), 10.0);
  float y = clamp(vObj.y, 0.0, 1.0);

  // The color of light through the ice: thick is deep, thin is pale.
  vec3 abyss = vec3(0.01, 0.05, 0.22);
  vec3 deep = vec3(0.03, 0.22, 0.62);
  vec3 glacier = vec3(0.16, 0.62, 1.0);
  vec3 pale = vec3(0.78, 0.96, 1.0);
  float thick = smoothstep(0.15, 0.95, facing) * (0.75 + 0.25 * (1.0 - y));
  vec3 body = mix(pale, glacier, smoothstep(0.0, 0.35, thick));
  body = mix(body, deep, smoothstep(0.35, 0.75, thick));
  body = mix(body, abyss, smoothstep(0.8, 1.0, thick) * 0.6);
  vec3 col = body * (0.45 + 0.75 * key);

  // Fracture planes inside: three layers behind the face, each one fainter.
  vec3 cracks = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float depth = 0.04 + 0.09 * float(i);
    vec3 q = vWorld - v * depth;
    vec2 e = voronoiEdge(vec2(q.x * 5.0 + q.z * 3.0, q.y * 3.2) + vSeed * 7.3 + float(i) * 4.1);
    float line = lineMask(e.x, 0.09 - 0.02 * float(i));
    float lit = 0.55 + 0.45 * sin(uTime * 1.7 + e.y * TAU);
    cracks += mix(pale, vec3(1.0), 0.4) * line * lit * (0.75 - 0.22 * float(i));
  }
  col += cracks * (0.35 + 0.65 * thick);

  // A cold heart that glows up the spine of the crystal.
  col += glacier * spow(facing, 2.5) * (0.25 + 0.55 * y) * (0.6 + 0.4 * vLight);

  // A band of light sweeps up through the ice.
  float phase = fract(uTime * 0.34 + vWorld.x * 0.07 + vWorld.z * 0.05);
  float sweepY = phase * 2.6 - 0.4;
  float bd = (vWorld.y - sweepY - (1.0 - facing) * 0.1) * 7.0;
  float band = exp(-bd * bd);
  col += mix(glacier, pale, 0.6) * band * (0.7 + 1.4 * fres) * 1.3;

  // Iridescent rim: a thin film on the edges of the ice.
  vec3 irid = 0.5 + 0.5 * cos(TAU * (fres * 1.4 + vec3(0.0, 0.33, 0.67)) + uTime * 0.6 + vSeed);
  col += mix(pale, mix(pale, irid, 0.55), fres) * fres * 1.6;

  // The sun on the facets.
  col += vec3(1.0) * spec * 3.0 + pale * sheen * 0.35;

  // Glitter: points that wink on the facets.
  vec2 cell = floor(vec2(vObj.x * 9.0 + vObj.z * 7.0, vObj.y * 22.0));
  float wink = hash12(cell + vSeed * 31.0);
  float twinkle = spow(max(sin(uTime * (2.0 + wink * 3.0) + wink * 40.0), 0.0), 24.0);
  col += vec3(1.0) * step(0.82, wink) * twinkle * 2.2 * (0.3 + key);

  // Frosted rime that creeps up from the base.
  float rn = fbm(vec2(vObj.x * 6.0 + vObj.z * 4.0, vObj.y * 9.0) + vSeed * 3.0);
  float rime = smoothstep(0.34, 0.04, y + (rn - 0.5) * 0.32);
  vec3 frosted = vec3(0.9, 0.97, 1.0) * (0.72 + 0.38 * key) + glacier * 0.08;
  col = mix(col, frosted, rime * 0.88);

  // A white-hot tip.
  col += pale * smoothstep(0.86, 1.0, y) * (0.5 + 0.5 * sin(uTime * 4.0 + vSeed * 9.0));

  float alpha = 0.58 + fres * 0.42 + spec + rime * 0.5 + band * 0.25 + length(cracks) * 0.2;
  alpha = clamp(alpha, 0.0, 1.0) * clamp(vLight * 1.6, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

/**
 * A quartz-like spike with its base at the origin, 1 high and 1 wide: a
 * six-sided prism that narrows a little, and a pointed tip that is a little
 * off the middle, so the crystal is not a perfect cone. Flat faces.
 */
const crystalGeometry = (): BufferGeometry => {
  const body = new CylinderGeometry(0.4, 0.5, 0.7, 6, 1).toNonIndexed();
  body.translate(0, 0.35, 0);
  const tip = new CylinderGeometry(0, 0.4, 0.3, 6, 1).toNonIndexed();
  tip.translate(0, 0.85, 0);
  const at = tip.getAttribute("position");
  for (let index = 0; index < at.count; index += 1) {
    if (at.getY(index) > 0.99) {
      at.setX(index, at.getX(index) + 0.07);
      at.setZ(index, at.getZ(index) - 0.04);
    }
  }
  const merged = mergeGeometries([body, tip]);
  merged.deleteAttribute("normal");
  merged.computeVertexNormals();
  return merged;
};

export interface CrystalMesh {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  /** Per crystal: the light (0 to 1) and a fixed random seed. */
  readonly light: InstancedBufferAttribute;
}

export const makeCrystalMesh = (time: { value: number }): CrystalMesh => {
  const geometry = crystalGeometry();
  const light = new InstancedBufferAttribute(
    new Float32Array(CRYSTAL_POOL * 2),
    2
  ).setUsage(DynamicDrawUsage);
  geometry.setAttribute("aLight", light);
  const material = new ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: true,
  });
  const mesh = new InstancedMesh(geometry, material, CRYSTAL_POOL);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return { mesh, light };
};

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const lean = new Quaternion();
const scale = new Vector3();
const euler = new Euler();
const axis = new Vector3();

/** Writes the crystals of this frame to the mesh. */
export const writeCrystals = (
  target: CrystalMesh,
  crystals: readonly Crystal[]
) => {
  const count = Math.min(crystals.length, CRYSTAL_POOL);
  for (let index = 0; index < count; index += 1) {
    const crystal = crystals[index];
    if (!crystal) {
      continue;
    }
    position.set(crystal.x, crystal.y, crystal.z);
    rotation.setFromEuler(euler.set(0, -crystal.yaw, 0));
    // Lean away from the middle: around the horizontal axis across `yaw`.
    axis.set(-Math.sin(crystal.yaw), 0, Math.cos(crystal.yaw));
    lean.setFromAxisAngle(axis, -crystal.lean);
    rotation.premultiply(lean);
    scale.set(crystal.width, Math.max(crystal.height, 0.0001), crystal.width);
    matrix.compose(position, rotation, scale);
    target.mesh.setMatrixAt(index, matrix);
    target.light.setXY(index, crystal.light, crystal.seed ?? index * 0.37);
  }
  target.mesh.count = count;
  target.mesh.instanceMatrix.needsUpdate = true;
  target.light.needsUpdate = true;
};
