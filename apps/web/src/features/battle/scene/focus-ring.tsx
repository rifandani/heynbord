import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group, Mesh } from "three";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  PlaneGeometry,
  ShaderMaterial,
} from "three";

import { SIDE_COLORS } from "@/core/components/game/tokens";
import type { UnitView } from "@/features/battle/battle-view";
import { useReducedMotion } from "@/features/battle/scene/reduced-motion";
import { NOISE_GLSL } from "@/features/battle/scene/vfx/glsl";
import { FOCUS_RING as FOCUS_RING_COLOR } from "@/features/battle/tokens";

/**
 * The focus ring of an inspected Unit: a procedural sigil on the ground in the
 * Side color, a light curtain that rises from it, and embers that spiral up.
 *
 * The sigil keeps the opaque light and dark edges of a Board focus ring
 * (DESIGN.md, contrast), so it stays clear on all paintings and Board skins.
 * All motion stops with reduced motion: the sigil holds still, and the
 * curtain and the embers do not show.
 */

/** Half the size of the ground decal, in world units. */
const EXTENT = 0.84;
const DECAL = new PlaneGeometry(EXTENT * 2, EXTENT * 2);

/** The light curtain: an open tube that starts at the ring band. */
const CURTAIN_HEIGHT = 0.75;
const CURTAIN = new CylinderGeometry(0.47, 0.5, CURTAIN_HEIGHT, 56, 1, true);
CURTAIN.translate(0, CURTAIN_HEIGHT / 2, 0);

const EMBER_COUNT = 30;
const EMBERS = (() => {
  const geometry = new BufferGeometry();
  const seeds = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i += 1) {
    // A fixed spread: the golden angle gives an even ring without clumps.
    seeds[i * 3] = (i * 0.618034) % 1;
    seeds[i * 3 + 1] = ((i * 7.31) % 1) * 0.6 + 0.7;
    seeds[i * 3 + 2] = ((i * 3.97) % 1) * 2 - 1;
  }
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(EMBER_COUNT * 3), 3)
  );
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 3));
  return geometry;
})();

/** The time of the draw-in when the ring shows, in seconds. */
const INTRO = 0.55;

const easeOutBack = (t: number) => {
  const c = 1.9;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};

const DECAL_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uIntro;
uniform vec3 uMain;
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uEdge;
uniform vec3 uHalo;
varying vec2 vUv;
${NOISE_GLSL}

float band(float r, float a, float b, float aa) {
  return smoothstep(a - aa, a + aa, r) * (1.0 - smoothstep(b - aa, b + aa, r));
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// Puts a layer over the color so far (straight alpha).
void over(inout vec3 col, inout float alpha, vec3 c, float a) {
  col = mix(col, c, a);
  alpha = a + alpha * (1.0 - a);
}

void main() {
  vec2 p = (vUv - 0.5) * 2.0 * ${EXTENT.toFixed(3)};
  float r = length(p);
  float ang = atan(p.y, p.x);
  float aa = fwidth(r) * 1.25;
  float t = uTime;
  float intro = clamp(uIntro, 0.0, 1.0);
  vec2 circle = vec2(cos(ang), sin(ang));

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  vec3 emit = vec3(0.0);

  // 1. The underglow: a soft pool of Side light that breathes.
  float breath = 0.85 + 0.15 * sin(t * 2.4);
  float pool = exp(-pow((r - 0.47) / 0.17, 2.0)) * 0.55 + (1.0 - smoothstep(0.0, 0.46, r)) * 0.18;
  emit += uMain * pool * breath * 0.55;

  // 2. The energy floor: slow fbm swirls inside the ring.
  vec2 sw = rot(t * 0.35 + r * 3.0) * p;
  float swirl = fbm(sw * 5.0 + vec2(t * 0.3, -t * 0.2));
  float floorMask = 1.0 - smoothstep(0.28, 0.42, r);
  emit += mix(uMain, uLight, swirl) * pow(swirl, 3.0) * floorMask * 0.9;

  // 3. The shockwave: a light ring that goes out from the band and fades.
  float phase = fract(t / 1.9);
  float wave = mix(0.5, 0.82, 1.0 - pow(1.0 - phase, 3.0));
  float waveMask = exp(-pow((r - wave) / 0.02, 2.0)) * pow(1.0 - phase, 2.0);
  emit += uLight * waveMask * 0.9;

  // 4. The inner arcs: three arcs that turn against the band.
  float a2 = fract((ang - t * 0.9) / TAU * 3.0);
  float arcs = smoothstep(0.0, 0.03, a2) * (1.0 - smoothstep(0.55, 0.6, a2));
  float inner = band(r, 0.345, 0.365, aa) * arcs;
  float dots = band(r, 0.315, 0.325, aa) * step(0.5, fract((ang + t * 0.5) / TAU * 36.0));
  emit += uLight * (inner * 1.1 + dots * 0.5) * intro;

  // 5. The rune ring: rails and glyphs that turn slowly, drawn in by the intro.
  float sweep = fract((ang + PI * 0.5) / TAU);
  float drawn = smoothstep(sweep - 0.04, sweep, intro * 1.04);
  float a1 = (ang + t * 0.22) / TAU * 30.0;
  float cell = floor(a1);
  float cu = fract(a1);
  float h = hash11(cell + 7.0);
  float rails = band(r, 0.612, 0.622, aa) + band(r, 0.708, 0.716, aa);
  float railGap = smoothstep(0.0, 0.02, fract((ang + t * 0.22) / TAU * 3.0) - 0.04);
  float rv = (r - 0.632) / 0.066;
  float glyph = 0.0;
  if (rv > 0.0 && rv < 1.0) {
    float bar = band(cu, 0.2, 0.32, 0.02);
    float bar2 = band(cu, 0.62, 0.74, 0.02) * step(0.4, h);
    float cross = band(rv, 0.42, 0.58, 0.04) * band(cu, 0.2, 0.74, 0.02) * step(0.7, h);
    float stub = band(rv, 0.0, 0.5, 0.04) * band(cu, 0.45, 0.55, 0.02) * step(h, 0.3);
    glyph = max(max(bar * band(rv, 0.0, 1.0, 0.05), bar2 * band(rv, 0.25, 1.0, 0.05)), max(cross, stub));
  }
  float flicker = 0.75 + 0.25 * noise1(cell * 3.1 + t * 4.0);
  float runes = (rails * railGap + glyph * flicker) * drawn;
  over(col, alpha, uDeep, runes * 0.55);
  emit += uLight * runes * 0.85;

  // 6. The chevrons: four marks that point at the Unit and bob.
  for (int k = 0; k < 4; k++) {
    float th = float(k) * PI * 0.5 + PI * 0.25 - t * 0.22;
    vec2 q = rot(-th) * p;
    float tip = 0.755 + 0.02 * sin(t * 3.2 + float(k) * 1.57) + (1.0 - intro) * 0.15;
    float ay = abs(q.y);
    float d = abs(q.x - tip - ay * 0.95) - 0.013;
    float span = 1.0 - smoothstep(0.055, 0.062, ay);
    float qa = fwidth(q.x) * 1.25;
    float outline = (1.0 - smoothstep(0.012 - qa, 0.012 + qa, d)) * span;
    float fill = (1.0 - smoothstep(-qa, qa, d)) * span;
    over(col, alpha, uEdge, outline * intro);
    over(col, alpha, mix(uMain, uHalo, 0.6), fill * intro);
    emit += uLight * fill * 0.4 * intro;
  }

  // 7. The main band: opaque dark edges, then the Side color with a hot core
  //    and energy that flows around it. Two comets of light chase each other.
  float edgeMask = band(r, 0.4, 0.56, aa);
  float haloMask = band(r, 0.563, 0.585, aa);
  float core = band(r, 0.43, 0.52, aa);
  float profile = 1.0 - abs((r - 0.475) / 0.045);
  float flow = fbm(circle * 2.6 + vec2(t * 0.8, -t * 0.55) + r * 6.0);
  float comet = pow(0.5 + 0.5 * cos(2.0 * (ang - t * 2.1)), 28.0);
  vec3 bandColor = mix(uMain, uLight, smoothstep(0.2, 1.0, profile) * 0.7 + flow * 0.35);
  bandColor = mix(bandColor, vec3(1.0, 0.98, 0.92), comet * 0.85);
  over(col, alpha, uHalo, haloMask);
  over(col, alpha, uEdge, edgeMask);
  over(col, alpha, bandColor, core);
  emit += uLight * core * (comet * 0.9 + pow(flow, 2.0) * 0.4);

  // 8. The intro flash: a hot bloom on the band as the ring lands.
  float flash = pow(1.0 - intro, 2.0);
  emit += vec3(1.0, 0.97, 0.88) * exp(-pow((r - 0.48) / 0.12, 2.0)) * flash * 1.6;

  // The emitted light shows as extra coverage of its own color.
  float glow = clamp(max(emit.r, max(emit.g, emit.b)), 0.0, 1.0);
  vec3 lit = col * alpha + emit;
  alpha = clamp(alpha + glow * (1.0 - alpha), 0.0, 1.0);
  alpha *= 1.0 - smoothstep(${(EXTENT - 0.06).toFixed(3)}, ${EXTENT.toFixed(3)}, r);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(min(lit / max(alpha, 0.001), vec3(1.0)), alpha);
}
`;

const CURTAIN_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uIntro;
uniform vec3 uMain;
uniform vec3 uLight;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float u = vUv.x * TAU;
  float v = vUv.y;
  float t = uTime;
  // Light streaks around the tube: periodic, so there is no seam.
  float streak = 0.5 + 0.5 * sin(u * 13.0 + sin(u * 5.0 + t * 0.9) * 2.2);
  streak *= 0.6 + 0.4 * sin(u * 7.0 - t * 1.4);
  streak = pow(streak, 3.0);
  // Bands of light that rise.
  float rise = pow(fract(v * 1.4 - t * 0.55 + sin(u * 3.0) * 0.08), 6.0);
  float fade = pow(1.0 - v, 2.2) * smoothstep(0.0, 0.04, v);
  float a = fade * (0.18 + streak * 0.55 + rise * 0.6) * uIntro;
  vec3 c = mix(uLight, uMain, v) * (1.0 + rise);
  gl_FragColor = vec4(c * a, 1.0);
}
`;

const SIMPLE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const EMBER_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uPx;
uniform float uIntro;
attribute vec3 aSeed;
varying float vLife;
void main() {
  float life = fract(uTime * 0.38 * aSeed.y + aSeed.x * 7.0);
  float ang = aSeed.x * 6.28318 + life * 2.2 * sign(aSeed.z + 0.001);
  float rad = 0.49 - life * 0.16 + aSeed.z * 0.04;
  vec3 pos = vec3(cos(ang) * rad, 0.14 + life * 1.05, sin(ang) * rad);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = 0.055 * (1.0 - life * 0.6) * (0.7 + 0.3 * aSeed.y);
  gl_PointSize = size * uPx * projectionMatrix[1][1] / -mv.z;
  vLife = life * uIntro + (1.0 - uIntro);
}
`;

const EMBER_FRAGMENT = /* glsl */ `
uniform vec3 uMain;
uniform vec3 uLight;
varying float vLife;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float d = dot(q, q);
  if (d > 1.0) discard;
  float core = exp(-d * 9.0);
  float glow = exp(-d * 2.5) * 0.5;
  float fade = smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
  vec3 c = mix(uLight, vec3(1.0, 0.98, 0.9), core) * (core + glow) + uMain * glow;
  gl_FragColor = vec4(c * fade, 1.0);
}
`;

const sideUniforms = (owner: UnitView["owner"]) => {
  const side = SIDE_COLORS[owner];
  return {
    uTime: { value: 0 },
    uIntro: { value: 0 },
    uMain: { value: new Color(side.main) },
    uLight: { value: new Color(side.light) },
    uDeep: { value: new Color(side.dark) },
    uEdge: { value: new Color(FOCUS_RING_COLOR.edge) },
    uHalo: { value: new Color(FOCUS_RING_COLOR.halo) },
    uPx: { value: 800 },
  };
};

const makeMaterials = (owner: UnitView["owner"]) => {
  const uniforms = sideUniforms(owner);
  return {
    uniforms,
    decal: new ShaderMaterial({
      uniforms,
      vertexShader: SIMPLE_VERTEX,
      fragmentShader: DECAL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    curtain: new ShaderMaterial({
      uniforms,
      vertexShader: SIMPLE_VERTEX,
      fragmentShader: CURTAIN_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false,
    }),
    embers: new ShaderMaterial({
      uniforms,
      vertexShader: EMBER_VERTEX,
      fragmentShader: EMBER_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    }),
  };
};

/** The Side-colored focus sigil under the inspected Unit. */
export const FocusRing = ({ owner }: { readonly owner: UnitView["owner"] }) => {
  const reducedMotion = useReducedMotion();
  const materials = useMemo(() => makeMaterials(owner), [owner]);
  const decal = useRef<Group>(null);
  const plate = useRef<Mesh>(null);
  const start = useRef<number | null>(null);

  useEffect(
    () => () => {
      materials.decal.dispose();
      materials.curtain.dispose();
      materials.embers.dispose();
    },
    [materials]
  );

  useFrame(({ clock, size, viewport }) => {
    const now = clock.elapsedTime;
    if (start.current === null) {
      start.current = now;
    }
    const age = now - start.current;
    // The three materials share one uniforms object.
    const material = plate.current?.material;
    if (!(material instanceof ShaderMaterial)) {
      return;
    }
    const { uIntro, uTime, uPx } = material.uniforms;
    if (!uIntro || !uTime || !uPx) {
      return;
    }
    // Reduced motion: no draw-in and a still frame of the sigil.
    const intro = reducedMotion ? 1 : Math.min(age / INTRO, 1);
    uIntro.value = intro;
    uTime.value = reducedMotion ? 0.6 : age;
    uPx.value = size.height * viewport.dpr * 0.5;
    const node = decal.current;
    if (node) {
      node.scale.setScalar(
        reducedMotion ? 1 : 0.55 + 0.45 * easeOutBack(intro)
      );
    }
  });

  return (
    <>
      <group ref={decal} position-y={0.12}>
        <mesh
          ref={plate}
          geometry={DECAL}
          material={materials.decal}
          rotation-x={-Math.PI / 2}
          renderOrder={3}
        />
      </group>
      {reducedMotion ? null : (
        <>
          <mesh
            geometry={CURTAIN}
            material={materials.curtain}
            position-y={0.12}
            renderOrder={4}
          />
          <points
            geometry={EMBERS}
            material={materials.embers}
            frustumCulled={false}
            renderOrder={4}
          />
        </>
      )}
    </>
  );
};
