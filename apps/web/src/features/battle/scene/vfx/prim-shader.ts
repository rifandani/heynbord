import {
  BLOOD_FUNCS_GLSL,
  BLOOD_STYLES_GLSL,
} from "@/features/battle/scene/vfx/blood-shader";
import { NOISE_GLSL } from "@/features/battle/scene/vfx/glsl";
import { SKILL_STYLES_GLSL } from "@/features/battle/scene/vfx/skill/shader";
import { STYLE } from "@/features/battle/scene/vfx/styles";

/**
 * One quad per effect primitive. `aPlacement` is width, height, rotation and
 * the mode: 0 faces the camera, 1 lies flat on the ground, 2 stands upright
 * in the x-y plane (the camera has no yaw, so it faces the camera and keeps
 * its foot on the ground).
 */
export const PRIM_VERTEX = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aPlacement;
attribute vec4 aColorA;
attribute vec4 aColorB;
attribute vec4 aParams;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
varying vec4 vP;
void main() {
  float c = cos(aPlacement.z), s = sin(aPlacement.z);
  vec2 corner = mat2(c, s, -s, c) * (position.xy * aPlacement.xy);
  vec4 view;
  if (aPlacement.w > 1.5) {
    view = modelViewMatrix * vec4(aCenter + vec3(corner.x, corner.y, 0.0), 1.0);
  } else if (aPlacement.w > 0.5) {
    view = modelViewMatrix * vec4(aCenter + vec3(corner.x, 0.0, -corner.y), 1.0);
  } else {
    view = modelViewMatrix * vec4(aCenter, 1.0);
    view.xy += corner;
  }
  gl_Position = projectionMatrix * view;
  vUv = uv;
  vA = aColorA;
  vB = aColorB;
  vP = aParams;
}
`;

const S = STYLE;

/**
 * The look of each style. `p` is the quad from -1 to 1, `uv` from 0 to 1
 * (v up), `age` is 0 to 1 over the life of the effect, `seed` a fixed random
 * number for the effect and `extra` a value of the style. Each style writes
 * `col` (linear light) and `alpha` (coverage). The additive mesh adds `col`;
 * the alpha mesh blends `col` over the scene with `alpha`.
 */
export const PRIM_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
varying vec4 vP;
${NOISE_GLSL}
${BLOOD_FUNCS_GLSL}

float sq(float x) { return x * x; }
vec3 hot(vec3 c, float k) { return mix(c, vec3(1.0, 0.98, 0.92), clamp(k, 0.0, 1.0)); }

// The links of a cursed chain along a path. 's' is the distance along the
// path and 'd' the signed distance across it, in quad units; 'L' is the
// pitch of the links and 'aa' the size of a pixel. Face-on links (rings) and
// edge-on links (bars) alternate, and each edge-on link lies over its two
// neighbours. 'B' is the iron and 'G' the spirit light: it fills the hole of
// each ring and runs along the chain in pulses. The iron blends over 'col'
// and 'alpha'; the light adds to 'emit'.
void chainLinks(float s, float d, float L, float aa, float seed, float tm, vec3 B, vec3 G,
                inout vec3 col, inout float alpha, inout vec3 emit) {
  float tw = L * 0.17;
  float hl = L * 0.62;
  float hw = L * 0.31;
  float ol = aa * 1.2 + L * 0.035;
  float c0 = floor(s / L + 0.5);
  // A pulse of light that runs along the chain.
  float pulse = 0.3 + 1.1 * pow(0.5 + 0.5 * sin(s / L * 1.3 - tm * 5.0), 8.0);
  for (int pass = 0; pass < 2; pass++) {
    for (int k = -1; k <= 1; k++) {
      float cell = c0 + float(k);
      if (abs(mod(cell, 2.0) - float(pass)) > 0.5) continue;
      float u = s - cell * L;
      float r0 = pass == 0 ? tw : tw * 1.2;
      float wire;
      float hole = 0.0;
      if (pass == 0) {
        float sd = length(vec2(max(abs(u) - (hl - hw), 0.0), d)) - hw;
        wire = abs(sd);
        hole = 1.0 - smoothstep(-r0 - aa, -r0 + aa, sd);
      } else {
        wire = length(vec2(max(abs(u) - (hl - r0 * 0.4), 0.0), d));
      }
      float inner = 1.0 - smoothstep(r0 - aa, r0 + aa, wire);
      float outer = 1.0 - smoothstep(r0 + ol - aa, r0 + ol + aa, wire);
      // The spirit light in the hole of a ring, behind the iron.
      float flick = 0.75 + 0.25 * sin(tm * 7.0 + cell * 2.3 + seed);
      emit += G * hole * (0.9 + 0.8 * pulse) * flick * (1.0 - outer);
      if (outer <= 0.0) continue;
      // A tube: its height across the wire, lit from the top left.
      float n = clamp(wire / r0, 0.0, 1.0);
      float h = sqrt(max(1.0 - n * n, 0.0));
      float side = pass == 0 ? sign(d) : sign(d + 0.0001);
      float lit = clamp(h * 0.75 + side * (1.0 - h) * 0.35 + 0.15, 0.0, 1.0);
      float grime = vnoise(vec2(s * 22.0 / L, d * 30.0 / L) + cell * 3.7 + seed);
      vec3 iron = mix(B * 0.3, B * 1.7, lit);
      iron = mix(iron, iron * 0.45, smoothstep(0.5, 0.85, grime) * 0.6);
      // The spirit light glints on the top of the wire and rims its edges.
      iron += mix(vec3(1.0), G, 0.5) * pow(h, 10.0) * (0.35 + 0.6 * pulse);
      iron += G * pow(1.0 - h, 2.0) * (0.35 + 0.45 * pulse);
      if (pass == 1) {
        // The slit of an edge-on link: the gap between its two wires.
        float slit = (1.0 - smoothstep(r0 * 0.18, r0 * 0.32, abs(d)))
          * (1.0 - smoothstep(hl - r0 * 1.4, hl - r0 * 0.9, abs(u)));
        iron = mix(iron, B * 0.08 + G * 0.35 * pulse, slit);
      }
      vec3 c = mix(B * 0.06, iron, inner / max(outer, 0.001));
      float next = outer + alpha * (1.0 - outer);
      col = (c * outer + col * alpha * (1.0 - outer)) / max(next, 0.0001);
      alpha = next;
    }
  }
  // A soft spirit haze round the chain.
  emit += G * exp(-abs(d) / (L * 0.5)) * (0.12 + 0.18 * pulse) * (1.0 - alpha);
}

// The nearest point on half of an ellipse with half axes 'ab': the distance
// along it from its left end (x) and the signed distance across it (y). The
// front half is the lower half (it is nearer to the camera, which looks down).
vec2 halfEllipse(vec2 p, vec2 ab, bool front) {
  float best = 1e9, along = 0.0, side = 1.0, acc = 0.0;
  float fy = front ? -1.0 : 1.0;
  vec2 prev = vec2(-ab.x, 0.0);
  for (int i = 1; i <= 18; i++) {
    float th = PI * float(i) / 18.0;
    vec2 cur = vec2(-cos(th) * ab.x, fy * sin(th) * ab.y);
    vec2 ba = cur - prev;
    float len = length(ba);
    float hh = clamp(dot(p - prev, ba) / (len * len), 0.0, 1.0);
    vec2 q = p - prev - ba * hh;
    float dd = length(q);
    if (dd < best) { best = dd; along = acc + hh * len; side = sign(ba.x * q.y - ba.y * q.x); }
    acc += len;
    prev = cur;
  }
  return vec2(along, best * side);
}

// The nearest point on a quadratic curve from 'a' to 'b' through the pull of
// 'c': the distance along it (x), the signed distance across it (y) and the
// full length (z).
vec3 bezierCoords(vec2 p, vec2 a, vec2 c, vec2 b) {
  float best = 1e9, along = 0.0, side = 1.0, acc = 0.0;
  vec2 prev = a;
  for (int i = 1; i <= 12; i++) {
    float f = float(i) / 12.0;
    vec2 cur = mix(mix(a, c, f), mix(c, b, f), f);
    vec2 ba = cur - prev;
    float len = length(ba);
    float hh = clamp(dot(p - prev, ba) / (len * len), 0.0, 1.0);
    vec2 q = p - prev - ba * hh;
    float dd = length(q);
    if (dd < best) { best = dd; along = acc + hh * len; side = sign(ba.x * q.y - ba.y * q.x); }
    acc += len;
    prev = cur;
  }
  return vec3(along, best * side, acc);
}

void main() {
  int style = int(vP.x + 0.5);
  float age = vP.y;
  float seed = vP.z;
  float extra = vP.w;
  vec2 uv = vUv;
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float t = uTime + seed * 17.0;
  vec3 A = vA.rgb;
  vec3 B = vB.rgb;
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  // Light that an alpha style adds over the scene, after its blend.
  vec3 emit = vec3(0.0);

  if (style == ${S.glow}) {
    // A hot white core in a colored halo: the bloom of a bright light.
    float core = exp(-r * r * 30.0);
    float halo = exp(-r * r * 6.0) * 0.32 + exp(-r * 4.0) * 0.16;
    col = A * (halo + core * 0.5) + vec3(1.0) * core * 0.3;
    col *= 1.0 - smoothstep(0.75, 1.0, r);
    alpha = clamp(halo + core, 0.0, 1.0);
  } else if (style == ${S.ring}) {
    // A shock ring on the ground: a sharp leading edge, a soft wake, broken by noise.
    float w = max(extra, 0.04);
    float x = (r - 0.84) / w;
    float prof = exp(-x * x * (x > 0.0 ? 30.0 : 2.5));
    float n = vnoise(vec2(ang * 5.0 + seed * 9.0, age * 4.0)) * 0.6 + 0.55;
    float fade = pow(1.0 - age, 1.4);
    col = (mix(A, B, 1.0 - prof) * prof * n + vec3(1.0) * pow(prof, 8.0) * (1.0 - age) * 0.35) * fade * 0.95;
    col *= 1.0 - smoothstep(0.96, 1.0, r);
    alpha = clamp(prof * fade, 0.0, 1.0);
  } else if (style == ${S.flame}) {
    // Flame: a teardrop that noise licks upward (after the fbm flame of xbe),
    // on a heat ramp from the deep color, to the main color, to a hot core.
    float speed = 1.0 + extra;
    vec2 q = vec2(p.x, uv.y * 2.0 - 0.55);
    float T = t * speed;
    float n = fbm(vec2(q.x * 2.6 + seed, q.y * 1.7 - T * 2.6)) * 0.7
      + fbm(vec2(q.x * 5.0 - seed, q.y * 3.4 - T * 4.2)) * 0.3;
    float c = 1.0 - 14.0 * pow(max(0.0, length(q * vec2(1.45 + q.y * 1.35, 0.72)) - n * max(0.0, q.y + 0.3)), 1.2);
    c = clamp(c, 0.0, 1.0);
    float heat = clamp(n * c * (1.55 - pow(1.2 * uv.y, 4.0)), 0.0, 1.0);
    vec3 ramp = mix(B, A, smoothstep(0.08, 0.55, heat));
    ramp = hot(ramp, smoothstep(0.78, 1.05, heat) * 0.7);
    col = ramp * (heat * 1.9 + c * 0.25);
    alpha = clamp(c * (1.0 - pow(uv.y, 3.0)), 0.0, 1.0);
  } else if (style == ${S.sigil}) {
    // A rune circle on the ground: rings, a turning band of runes and a hexagram.
    float reveal = clamp(extra, 0.0, 1.0);
    float cw = fract((ang + PI * 0.5) / TAU);
    float sweep = smoothstep(reveal, reveal - 0.02, cw);
    float lines = 0.0;
    lines = max(lines, lineMask(abs(r - 0.94), 0.035));
    lines = max(lines, lineMask(abs(r - 0.86), 0.018));
    lines = max(lines, lineMask(abs(r - 0.56), 0.022));
    lines = max(lines, lineMask(abs(r - 0.5), 0.012));
    // runes between the rings, which turn slowly
    float n = 22.0;
    float a = fract(cw + t * 0.012) * n;
    float cell = floor(a);
    vec2 g = vec2((fract(a) - 0.5) * 1.6, (r - 0.71) / 0.1);
    if (abs(g.y) < 1.0) {
      float h = hash11(cell * 7.31 + seed * 3.0);
      float d = 9.0;
      d = min(d, segDist(g, vec2(-0.25, -0.8), vec2(-0.25, 0.8)));
      if (h > 0.25) d = min(d, segDist(g, vec2(-0.25, 0.3 * sign(h - 0.6)), vec2(0.35, 0.75 * sign(h - 0.5))));
      if (h > 0.5) d = min(d, segDist(g, vec2(-0.25, -0.2), vec2(0.35, -0.7)));
      if (h < 0.4) d = min(d, abs(length(g - vec2(0.15, 0.2)) - 0.3));
      float pulse = 0.7 + 0.6 * pow(0.5 + 0.5 * sin(t * 2.5 - cell * 0.8), 6.0);
      lines = max(lines, lineMask(d * 0.1, 0.018) * pulse);
    }
    // hexagram inside the inner ring
    float star = 9.0;
    for (int i = 0; i < 6; i++) {
      float a0 = float(i) * TAU / 6.0 + t * 0.05;
      float a1 = a0 + TAU / 3.0;
      star = min(star, segDist(p, 0.5 * vec2(cos(a0), sin(a0)), 0.5 * vec2(cos(a1), sin(a1))));
    }
    lines = max(lines, lineMask(star, 0.018) * smoothstep(0.45, 0.8, reveal));
    float halo = exp(-abs(r - 0.9) * 14.0) * 0.25 + exp(-r * 2.5) * 0.12;
    float pen = exp(-pow(cw - reveal, 2.0) * 3000.0) * step(0.8, r) * step(r, 1.0) * step(reveal, 0.99);
    col = (A * (lines * 1.05 + halo * 0.7) + vec3(1.0) * (lines * 0.18 + pen * 1.5)) * sweep;
    col *= 1.0 - smoothstep(0.97, 1.0, r);
    alpha = clamp((lines + halo) * sweep, 0.0, 1.0);
  } else if (style == ${S.dome}) {
    // A sphere of light: fresnel rim, a hex lattice, and a ripple from a hit.
    if (r < 1.0) {
      float z = sqrt(1.0 - r * r);
      float fres = pow(1.0 - z, 2.2);
      vec2 hp = p / (z + 0.55) * 4.2 + vec2(0.0, t * 0.08);
      vec2 hq = vec2(hp.x * 1.1547, hp.y + hp.x * 0.57735);
      vec2 fi = fract(hq);
      float e = min(min(fi.x, fi.y), min(1.0 - fi.x, 1.0 - fi.y));
      e = min(e, abs(fi.x - fi.y));
      float hex = lineMask(e, 0.09);
      float ripple = extra > 0.0 ? exp(-pow((r - age * 1.1) * 7.0, 2.0)) * (1.0 - age) * extra : 0.0;
      float shimmer = 0.75 + 0.25 * sin(t * 3.0 + p.y * 6.0);
      col = A * (fres * 1.0 + hex * (0.12 + fres * 0.6) * shimmer + 0.02 + ripple * 1.2) + vec3(1.0) * (pow(fres, 5.0) * 0.35 + ripple * 0.35);
      col *= smoothstep(1.0, 0.96, r);
      alpha = clamp(fres + hex * 0.3 + ripple, 0.0, 1.0);
    }
  } else if (style == ${S.bolt}) {
    // Lightning in the quad from bottom to top, re-jagged many times a second.
    float y = uv.y;
    float step_ = floor(t * 16.0);
    float reveal = clamp(extra, 0.0, 1.0);
    float path = 0.0, amp = 0.5, f = 3.0;
    for (int i = 0; i < 5; i++) { path += (noise1(y * f + step_ * 3.1 + seed * 13.0 + float(i) * 7.0) - 0.5) * amp; amp *= 0.55; f *= 2.1; }
    path *= 0.9 * sqrt(max(sin(PI * y), 0.0));
    float d = abs(p.x - path);
    float branchPath = path + (y - 0.55) * 1.3 * sign(hash11(step_ + seed) - 0.5) + (noise1(y * 14.0 + step_) - 0.5) * 0.12;
    float bd = y > 0.55 ? abs(p.x - branchPath) : 9.0;
    float core = exp(-d * d * 900.0) + exp(-bd * bd * 2500.0) * 0.5;
    float glow = exp(-d * 9.0) * 0.55 + exp(-bd * 16.0) * 0.25;
    float flick = 0.65 + 0.35 * hash11(step_ * 1.7 + seed);
    float shown = smoothstep(1.0 - reveal - 0.05, 1.0 - reveal, y);
    col = (A * glow * 1.6 + hot(A, 0.85) * core * 2.2) * flick * shown;
    col *= smoothstep(0.0, 0.05, y) * smoothstep(1.0, 0.92, y);
    alpha = clamp((glow + core) * shown, 0.0, 1.0);
  } else if (style == ${S.slash}) {
    // A crescent arc that sweeps: a white-hot blade edge, a colored body and
    // a soft trail, with streaks along the swing.
    float sweep = 1.0 - pow(1.0 - clamp(age * 1.7, 0.0, 1.0), 3.0);
    float head = mix(-2.2, 1.9, sweep);
    float len = 2.9;
    float f = (ang - (head - len)) / len;
    if (f > 0.0 && f < 1.0) {
      float rad = 0.7 - (1.0 - f) * 0.08;
      float w = 0.03 + 0.26 * pow(f, 1.2) * (1.0 - smoothstep(0.9, 1.0, f));
      float d = r - rad;
      float body = 1.0 - smoothstep(w * 0.25, w, abs(d));
      float streak = 0.55 + 0.7 * vnoise(vec2(ang * 14.0, r * 40.0 + seed * 5.0));
      float edge = exp(-pow((d - w * 0.55) / (w * 0.22 + 0.006), 2.0));
      float fade = 1.0 - smoothstep(0.5, 1.0, age);
      col = (A * body * streak * (0.5 + f * 1.2) + hot(A, 0.8) * edge * pow(f, 1.5) * 2.2) * fade * 1.4;
      alpha = clamp((body + edge) * fade, 0.0, 1.0);
    }
  } else if (style == ${S.pillar}) {
    // A column of light from above, with streaks that climb.
    float y = uv.y;
    float core = exp(-p.x * p.x * 60.0);
    float body = exp(-p.x * p.x * 9.0);
    float streaks = fbm(vec2(p.x * 7.0, y * 2.5 - t * 3.0));
    float v = smoothstep(0.0, 0.12, y) * pow(1.0 - y, 0.7);
    col = (A * body * (0.3 + streaks * 0.8) + vec3(1.0) * core * 0.45) * v * 0.9;
    alpha = clamp(body * v, 0.0, 1.0);
  } else if (style == ${S.miasma}) {
    // A cloud of poison: warped noise that drifts up, dark below and bright above.
    vec2 q = p * 1.5 + vec2(seed * 3.0, -t * 0.35);
    float warp = fbm(q * 1.2 + t * 0.15);
    float dens = fbm(q + warp * 1.4);
    float mask = 1.0 - smoothstep(0.35, 1.0, r + (dens - 0.5) * 0.5);
    float a = smoothstep(0.32, 0.72, dens) * mask;
    col = mix(B, A, smoothstep(0.3, 0.8, dens + p.y * 0.25));
    col += A * pow(dens, 4.0) * 0.8;
    alpha = a;
  } else if (style == ${S.crack}) {
    // Cracks of light on a figure: Voronoi edges that flicker.
    vec2 v = voronoiEdge(p * 2.6 + seed * 4.0);
    float edge = lineMask(v.x, 0.09);
    float glow = exp(-v.x * 14.0) * 0.4;
    float flick = 0.6 + 0.4 * sin(t * 9.0 + v.y * 20.0);
    float mask = 1.0 - smoothstep(0.35, 1.0, r);
    col = (A * (edge * 1.4 + glow) + vec3(1.0) * edge * 0.6) * flick * mask;
    alpha = clamp((edge + glow) * mask, 0.0, 1.0);
  } else if (style == ${S.chain}) {
    // Half of a cursed chain that wraps round a figure, upright in the quad.
    // 'extra' 1 is the front half (the lower arc, in front of the figure);
    // 0 is the back half, which the figure hides. 'A' is the spirit light and
    // 'B' the iron.
    float aa = max(fwidth(p.x), fwidth(p.y));
    vec2 sd = halfEllipse(p, vec2(0.8, 0.36), extra > 0.5);
    chainLinks(sd.x, sd.y, 0.31, aa, seed, t, B, A, col, alpha, emit);
    // The back half is in shadow.
    if (extra < 0.5) { col *= 0.55; emit *= 0.5; }
  } else if (style == ${S.tether}) {
    // A cursed chain from the figure down to an iron stake in the ground,
    // upright in the quad: from the top left to the bottom right (a negative
    // width mirrors it). 'extra' is how much of it has dropped to the stake.
    float aa = max(fwidth(p.x), fwidth(p.y));
    float reveal = clamp(extra, 0.0, 1.0);
    vec2 a0 = vec2(-0.66, 0.58);
    vec2 b0 = vec2(0.64, -0.6);
    vec3 bz = bezierCoords(p, a0, vec2(0.05, -0.25), b0);
    float shown = 1.0 - smoothstep(reveal * bz.z - 0.05, reveal * bz.z, bz.x);
    vec3 cc = vec3(0.0);
    float ca = 0.0;
    vec3 ce = vec3(0.0);
    chainLinks(bz.x, bz.y, 0.3, aa, seed, t, B, A, cc, ca, ce);
    col = cc;
    alpha = ca * shown;
    emit = ce * shown;
    // The head of the chain glows while it drops.
    vec2 head = mix(mix(a0, vec2(0.05, -0.25), reveal), mix(vec2(0.05, -0.25), b0, reveal), reveal);
    emit += A * exp(-length(p - head) * 9.0) * 1.4 * (1.0 - smoothstep(0.9, 1.0, reveal)) * step(0.02, reveal);
    // The stake: an iron spike in the ground with a ring at its head, and a
    // rune line of spirit light down its middle.
    float landed = smoothstep(0.9, 1.0, reveal);
    if (landed > 0.0) {
      float sy = (p.y + 1.0) / (b0.y + 1.0);
      float half_ = mix(0.025, 0.09, clamp(sy, 0.0, 1.0));
      float sx = abs(p.x - b0.x - (1.0 - sy) * 0.03);
      float spike = (1.0 - smoothstep(half_ - aa, half_ + aa, sx)) * step(-1.0, p.y) * (1.0 - smoothstep(b0.y - aa, b0.y + aa, p.y));
      float spikeOut = (1.0 - smoothstep(half_ + 0.03 - aa, half_ + 0.03 + aa, sx)) * (1.0 - smoothstep(b0.y + 0.03 - aa, b0.y + 0.03 + aa, p.y));
      float ringD = abs(length((p - b0) * vec2(1.0, 1.3)) - 0.075);
      float ring = 1.0 - smoothstep(0.022 - aa, 0.022 + aa, ringD);
      float ringOut = 1.0 - smoothstep(0.05 - aa, 0.05 + aa, ringD);
      float stakeOut = max(spikeOut, ringOut) * landed;
      float lit = clamp(0.5 - (p.x - b0.x) / max(half_, 0.001) * 0.4, 0.0, 1.0);
      vec3 iron = mix(B * 0.2, B * 1.2, lit);
      float rune = (1.0 - smoothstep(0.004, 0.012, sx)) * step(-0.95, p.y) * spike;
      vec3 sc = mix(B * 0.06, iron, max(spike, ring) / max(max(spikeOut, ringOut), 0.001));
      float next = stakeOut + alpha * (1.0 - stakeOut);
      col = (sc * stakeOut + col * alpha * (1.0 - stakeOut)) / max(next, 0.0001);
      alpha = next;
      emit = emit * (1.0 - stakeOut) + A * rune * 1.3 * landed;
    }
  } else if (style == ${S.bramble}) {
    // A coil of thorny bramble round the legs, flat in the quad. The quad
    // lies level through the figure, so the figure hides the back of the
    // coil. \`extra\` is the growth, from the front round to the back.
    float grow = clamp(extra, 0.0, 1.0);
    float u = abs(mod(ang + PI * 1.5, TAU) - PI) / PI;
    float shown = smoothstep(grow * 1.08, grow * 1.08 - 0.06, u);
    // The coil is not a clean circle, and it squeezes a little, again and again.
    float rr = 0.7 * (1.0 - 0.018 * (0.5 + 0.5 * sin(t * 2.4)))
      + (vnoise(vec2(ang * 1.7 + seed * 5.0, seed)) - 0.5) * 0.07;
    float d = r - rr;
    // Two woody strands that twist round each other.
    // At each point, the strand on top is lighter.
    float core = 0.0, cover = 0.0, shade = 0.0, top = -1.0;
    for (int i = 0; i < 2; i++) {
      float ph = ang * 8.0 + float(i) * PI + seed * 3.0;
      float off = d - sin(ph) * 0.04;
      float w = 0.034 + 0.008 * sin(ang * 21.0 + float(i) * 2.0);
      float over = 0.5 + 0.5 * cos(ph);
      float c = 1.0 - smoothstep(w * 0.7, w, abs(off));
      cover = max(cover, 1.0 - smoothstep(w + 0.01, w + 0.022, abs(off)));
      if (c > 0.0 && over > top) {
        top = over;
        core = c;
        shade = (0.35 + 0.65 * over) * (1.0 - 0.5 * abs(off) / w);
      }
    }
    // Hooked thorns that point out from the coil, of different lengths.
    float n = 22.0;
    float cells = fract(ang / TAU + seed) * n;
    float cell = floor(cells);
    float h = hash11(cell * 3.17 + seed * 11.0);
    float along = (fract(cells) - 0.5) * TAU * rr / n;
    float L = mix(0.13, 0.24, h) * step(0.15, h);
    float a = d - 0.03;
    float hook = a * a * 2.2 * (hash11(cell + 7.0) > 0.5 ? 1.0 : -1.0);
    float tq = clamp(a / max(L, 0.001), 0.0, 1.0);
    float hw = 0.05 * (1.0 - tq);
    float spike = step(0.0, a) * step(tq, 0.999) * (1.0 - smoothstep(hw * 0.65, hw, abs(along - hook)));
    float spikeEdge = step(-0.01, a) * step(tq, 0.999) * (1.0 - smoothstep(hw + 0.006, hw + 0.016, abs(along - hook)));
    vec3 bark = mix(B, A, clamp(shade, 0.0, 1.0) * 0.42);
    vec3 thorn = mix(mix(B, A, 0.25), A, smoothstep(0.35, 1.0, tq));
    vec3 ink = B * 0.45;
    col = mix(ink, bark, core);
    col = mix(col, thorn, spike * (1.0 - core));
    float m = max(cover, max(spike, spikeEdge * 0.9));
    alpha = m * shown * (1.0 - smoothstep(0.96, 1.0, r));
  } else if (style == ${S.frost}) {
    // Frost on the ground: crystal needles out from the middle, with sparkles.
    float n = fbm(vec2(ang * 3.0 + seed, r * 2.0));
    float needles = pow(abs(sin(ang * 13.0 + n * 6.0)), 18.0) * smoothstep(0.95, 0.2, r);
    float cover = smoothstep(0.9 + (n - 0.5) * 0.4, 0.3, r);
    float sparkle = step(0.985, hash12(floor(p * 40.0) + floor(t * 3.0))) * cover;
    col = mix(B, A, cover * 0.6 + needles) + vec3(1.0) * sparkle * 1.2;
    alpha = clamp(cover * 0.55 + needles * 0.6 + sparkle, 0.0, 1.0) * clamp(extra, 0.0, 1.0);
  } else if (style == ${S.star}) {
    // An impact flare: a long horizontal ray, a cross and a hot core.
    float ray = exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 1.8);
    float cross_ = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 3.0) * 0.7;
    vec2 d = mat2(0.7071, 0.7071, -0.7071, 0.7071) * p;
    float diag = (exp(-abs(d.y) * 45.0) * exp(-abs(d.x) * 5.0) + exp(-abs(d.x) * 45.0) * exp(-abs(d.y) * 5.0)) * 0.35;
    float core = exp(-r * r * 30.0);
    float k = ray + cross_ + diag;
    col = A * (k + exp(-r * 5.0) * 0.2) * 1.2 + vec3(1.0) * (core * 0.6 + k * 0.2);
    alpha = clamp(k + core, 0.0, 1.0);
  } else if (style == ${S.orb}) {
    // A projectile head: a core in swirling energy.
    float swirl = vnoise(vec2(ang * 3.0 + t * 7.0, r * 5.0 - t * 6.0));
    float body = exp(-r * r * 7.0) * (0.6 + swirl * 0.8);
    float core = exp(-r * r * 40.0);
    col = A * body * 1.6 + vec3(1.0) * core * 1.6;
    col *= 1.0 - smoothstep(0.8, 1.0, r);
    alpha = clamp(body + core, 0.0, 1.0);
  } else if (style == ${S.scorch}) {
    // Burning ground: glowing cracks and embers on a soft square.
    float box = max(abs(p.x), abs(p.y));
    float mask = 1.0 - smoothstep(0.7, 1.0, box);
    vec2 v = voronoiEdge(p * 2.2 + seed * 5.0);
    float flow = fbm(p * 2.0 + vec2(0.0, -t * 0.6));
    float crack = lineMask(v.x, 0.16) * (0.5 + flow);
    float heat = clamp(crack + flow * 0.45, 0.0, 1.0);
    vec3 ramp = mix(B, A, smoothstep(0.2, 0.7, heat));
    ramp = hot(ramp, smoothstep(0.85, 1.2, heat));
    col = ramp * heat * 1.6 * mask * clamp(extra, 0.0, 1.5);
    alpha = clamp(heat * mask, 0.0, 1.0);
  } else if (style == ${S.splat}) {
    // A splash of blood on the ground.
    float n = fbm(p * 2.5 + seed * 7.0);
    float blob = smoothstep(0.62, 0.45, r + (n - 0.5) * 0.7);
    float drops = 0.0;
    for (int i = 0; i < 5; i++) {
      vec2 c = (hash22(vec2(float(i), seed)) - 0.5) * 1.5;
      drops = max(drops, smoothstep(0.1, 0.06, length(p - c)));
    }
    float m = max(blob, drops);
    col = mix(B, A, smoothstep(0.3, 0.8, n));
    alpha = m * clamp(extra, 0.0, 1.0);
  } else if (style == ${S.streak}) {
    // A trail behind a projectile: thin at the tail, hot at the head (x = 1).
    float along = uv.x;
    float w = 0.08 + 0.85 * pow(along, 1.6);
    float d = abs(p.y) / w;
    float body = (1.0 - smoothstep(0.2, 1.0, d)) * pow(along, 1.4);
    float n = 0.65 + 0.5 * vnoise(vec2(along * 9.0 - t * 12.0, p.y * 3.0));
    col = (A * body * n * 1.5 + vec3(1.0) * exp(-d * d * 12.0) * pow(along, 6.0)) ;
    alpha = clamp(body, 0.0, 1.0);
  } else if (style == ${S.smoke}) {
    // A soft puff of smoke or dust, lit from above.
    vec2 q = p * 1.3 + vec2(seed * 7.0, -t * 0.2);
    float dens = fbm(q + fbm(q * 1.5) * 0.8);
    float mask = 1.0 - smoothstep(0.25, 1.0, r + (dens - 0.5) * 0.6);
    col = mix(B, A, clamp(0.5 + p.y * 0.6 + (dens - 0.5), 0.0, 1.0));
    alpha = smoothstep(0.2, 0.7, dens) * mask;
  } else if (style == ${S.speedlines}) {
    // Impact lines: wedges of light that shoot out from the middle (extra
    // >= 0), or rush in to it (extra < 0), as energy that gathers.
    float n = 36.0;
    float a = (ang / TAU + 0.5) * n;
    float cell = floor(a);
    float h = hash11(cell * 1.37 + seed * 7.0);
    float h2 = hash11(cell * 4.11 + seed * 3.0);
    float off = abs(fract(a) - 0.5) * 2.0;
    bool inward = extra < 0.0;
    float prog = clamp(age * (0.8 + h * 0.6), 0.0, 1.0);
    float head = inward ? mix(1.05, 0.12 + h2 * 0.12, prog) : mix(0.1, 1.15, pow(prog, 0.55));
    float len = mix(0.2, 0.62, h) * (1.0 - prog * 0.45);
    float tail = inward ? head + len : head - len;
    float lo = min(head, tail);
    float hi = max(head, tail);
    float along = clamp((r - lo) / max(hi - lo, 0.001), 0.0, 1.0);
    float inside = step(lo, r) * step(r, hi);
    float toHead = inward ? 1.0 - along : along;
    float width = mix(0.05, 0.38, toHead) * (0.45 + 0.55 * h2) * step(0.3, h);
    float line = inside * (1.0 - smoothstep(width * 0.45, width, off));
    float fade = inward ? smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(0.85, 1.0, age)) : 1.0 - smoothstep(0.45, 1.0, age);
    col = (A * line * 1.5 + vec3(1.0) * line * pow(toHead, 4.0) * 0.9) * fade;
    col *= 1.0 - smoothstep(0.95, 1.0, r);
    alpha = clamp(line * fade, 0.0, 1.0);
  } else if (style == ${S.chakram}) {
    // A bladed disc that spins fast: four hooked blades, a bright leading
    // edge and a smear of light behind each blade, round a hot hub.
    float a = ang + t * 28.0;
    float f = fract(a / TAU * 4.0);
    float edgeR = mix(0.4, 0.94, pow(f, 1.8));
    float blade = smoothstep(edgeR + 0.03, edgeR - 0.03, r) * smoothstep(0.3, 0.36, r);
    float smear = pow(f, 2.6);
    float rim = exp(-abs(r - edgeR) * 38.0) * pow(f, 2.0) * step(0.3, r);
    float hub = lineMask(abs(r - 0.33), 0.05) * 0.9 + exp(-r * r * 26.0);
    float halo = exp(-abs(r - 0.62) * 9.0) * 0.3;
    float k = blade * smear + rim * 1.4 + hub + halo;
    col = A * (blade * smear * 1.2 + halo + hub * 0.6) + hot(A, 0.9) * (rim * 1.3 + exp(-r * r * 40.0) * 0.8);
    col *= 1.0 - smoothstep(0.92, 1.0, r);
    alpha = clamp(k, 0.0, 1.0);
  } else if (style == ${S.dart}) {
    // An arrow of light that flies to +x: a sharp head, a white-hot shaft,
    // fins of flame at the back, in a sheath of energy that ripples back.
    float hx = (p.x - 0.4) / 0.6;
    float headW = 0.3 * (1.0 - clamp(hx, 0.0, 1.0)) * smoothstep(-0.25, 0.05, hx);
    float head = (1.0 - smoothstep(headW * 0.6, headW + 0.012, abs(p.y))) * step(-0.25, hx) * step(hx, 1.0);
    float headEdge = exp(-abs(abs(p.y) - headW) * 60.0) * step(0.0, hx) * step(hx, 1.0);
    float shaft = exp(-p.y * p.y * 700.0) * smoothstep(-0.95, -0.3, p.x) * step(p.x, 0.55);
    float fx = (p.x + 0.85) / 0.4;
    float fin = 0.0;
    if (fx > 0.0 && fx < 1.0) {
      float fy = abs(p.y) - (1.0 - fx) * 0.3 - 0.02;
      fin = (1.0 - smoothstep(0.0, 0.06, abs(fy))) * (0.55 + 0.45 * sin(t * 34.0 + fx * 7.0));
    }
    float sheath = exp(-p.y * p.y * 18.0) * smoothstep(-1.0, 0.6, p.x) * (0.45 + 0.55 * vnoise(vec2(p.x * 9.0 + t * 28.0, p.y * 7.0 + seed)));
    float k = head * 1.1 + shaft * 1.5 + fin * 0.8 + sheath * 0.5 + headEdge * 0.6;
    col = A * (sheath * 0.9 + fin * 1.1 + head * 0.9) + hot(A, 0.92) * (shaft * 1.6 + head * 0.7 + headEdge * 0.9);
    col *= smoothstep(1.0, 0.92, abs(p.x));
    alpha = clamp(k, 0.0, 1.0);
  } else if (style == ${S.beam}) {
    // A lance of energy from x -1 (the source) to x 1 (the target). 'age' is
    // how far it has reached, 0 to 1; 'extra' is its power, which thins it.
    float s = uv.x;
    float reach = clamp(age, 0.0, 1.0);
    float shown = 1.0 - smoothstep(reach - 0.015, reach, s);
    float pw = clamp(extra, 0.0, 1.6);
    float y = p.y;
    float flow = fbm(vec2(s * 9.0 - t * 16.0, y * 3.0 + seed));
    float width = (0.08 + 0.3 * pw) * (0.8 + 0.4 * flow);
    float core = exp(-y * y / max(width * width * 0.035, 0.00005));
    float sheath = exp(-y * y / max(width * width * 0.55, 0.0005)) * (0.4 + 0.8 * flow);
    float tw = s * 34.0 - t * 32.0;
    float h1 = sin(tw) * width * 0.8;
    float h2 = sin(tw + PI) * width * 0.8;
    float sw = 0.02 + 0.015 * pw;
    float strands = exp(-pow((y - h1) / sw, 2.0)) * (0.6 + 0.4 * cos(tw)) + exp(-pow((y - h2) / sw, 2.0)) * (0.6 - 0.4 * cos(tw));
    float pulses = pow(0.5 + 0.5 * sin(s * 22.0 - t * 48.0), 12.0) * exp(-y * y / max(width * width * 0.9, 0.0005));
    float ends = smoothstep(0.0, 0.035, s) * smoothstep(1.0, 0.975, s);
    float body = (core * 1.7 + sheath + strands * 0.7 + pulses * 0.9) * pw * ends * shown;
    float tip = exp(-pow((s - reach) * 22.0, 2.0)) * exp(-y * y * 10.0) * (1.0 - step(0.995, reach));
    col = A * (sheath * 0.85 + strands * 0.9 + pulses * 0.9) * pw * ends * shown
      + hot(A, 0.85) * core * 1.15 * pw * ends * shown + vec3(1.0) * tip * 1.1;
    alpha = clamp(body + tip, 0.0, 1.0);
  } else if (style == ${S.reticle}) {
    // A target lock on the ground: a turning ring of dashes, four brackets
    // that close in, cross hairs, and a warning glow that beats faster as it
    // locks. 'extra' is the lock, 0 to 1.
    float lock = clamp(extra, 0.0, 1.0);
    float dashes = lineMask(abs(r - 0.92), 0.022) * step(0.42, fract(ang / TAU * 28.0 + t * 0.5));
    float inner = lineMask(abs(r - 0.36), 0.016);
    float br = mix(1.0, 0.58, pow(lock, 0.7));
    float sx = (ang - PI * 0.25) / (PI * 0.5);
    float dd = abs(fract(sx + 0.5) - 0.5) * 2.0;
    float bracket = lineMask(abs(r - br), 0.045) * step(dd, 0.28);
    float hairs = (lineMask(abs(p.x), 0.014) * step(abs(p.y), 0.3) + lineMask(abs(p.y), 0.014) * step(abs(p.x), 0.3)) * step(0.12, r);
    float dot_ = exp(-r * r * 220.0);
    float beat = 0.5 + 0.5 * sin(t * mix(6.0, 22.0, lock));
    float fill = exp(-r * 2.4) * lock * lock * (0.35 + 0.65 * beat);
    float k = (dashes * 0.6 + inner * 0.55 + hairs * 0.6 + dot_ + bracket * 1.4) * (0.45 + 0.85 * lock) + fill * 0.55;
    col = A * k + vec3(1.0) * (bracket + dot_) * 0.4 * lock;
    col *= 1.0 - smoothstep(0.97, 1.0, r);
    alpha = clamp(k, 0.0, 1.0);
  } else if (style == ${S.comet}) {
    // A falling star that flies to +x: a white-hot head and a turbulent tail
    // of fire that streams back, on the ramp from the deep to the main color.
    vec2 q = p - vec2(0.62, 0.0);
    float back = clamp(-q.x / 1.6, 0.0, 1.0);
    float n = fbm(vec2(q.x * 3.0 + t * 10.0, q.y * 5.0 + seed));
    float n2 = fbm(vec2(q.x * 7.0 + t * 16.0, q.y * 9.0 - seed));
    float w = 0.1 + back * 0.6 * (0.65 + 0.7 * n);
    float yy = q.y + (n2 - 0.5) * back * 0.35;
    float tail = (1.0 - smoothstep(w * 0.35, w, abs(yy))) * smoothstep(0.08, -0.02, q.x) * pow(1.0 - back, 1.3);
    float head = exp(-dot(q, q) * 70.0);
    float halo = exp(-length(q * vec2(0.85, 1.5)) * 5.5);
    float heat = clamp(tail * (0.35 + n * 1.1) + head * 2.2, 0.0, 1.6);
    vec3 ramp = mix(B, A, smoothstep(0.08, 0.55, heat));
    ramp = hot(ramp, smoothstep(0.8, 1.3, heat));
    col = ramp * heat * 1.7 + A * halo * 0.8 + vec3(1.0) * head * 1.5;
    col *= smoothstep(1.0, 0.85, abs(p.x)) * smoothstep(1.0, 0.8, abs(p.y));
    alpha = clamp(heat + halo * 0.5, 0.0, 1.0);
  } else if (style == ${S.crater}) {
    // A crater after a heavy hit: a scorched dish with a raised rim, and
    // cracks of light that cool. 'extra' is the heat, 0 to 1.
    float heat = clamp(extra, 0.0, 1.0);
    float n = fbm(p * 3.0 + seed * 5.0);
    float edge = 0.74 + (n - 0.5) * 0.28;
    float dish = 1.0 - smoothstep(edge - 0.14, edge, r);
    float rim = exp(-pow((r - edge) / 0.08, 2.0));
    vec2 v = voronoiEdge(p * (2.6 / (0.3 + r)) + seed * 3.0);
    float crack = lineMask(v.x, 0.1) * smoothstep(1.0, 0.15, r);
    vec3 soot = mix(B * 0.12, B * 0.45, n);
    col = mix(soot, mix(B, A, 0.18) * 0.8, rim * 0.7);
    alpha = clamp(dish * (0.7 + 0.3 * n) + rim * 0.55, 0.0, 1.0);
    emit = A * (crack * heat * 1.7 + exp(-r * r * 10.0) * heat * heat * 1.3 + rim * heat * 0.4) * clamp(dish + rim, 0.0, 1.0);
  } else if (style == ${S.ribbon}) {
    // One piece of a curved trail, with its tail at x -1 and its head at x 1.
    // It is 'extra' as wide and 'age' as bright at the tail, so the pieces
    // of a trail taper and fade together.
    float along = uv.x;
    float w = mix(clamp(extra, 0.02, 1.0), 1.0, along);
    float d = abs(p.y) / w;
    float n = 0.6 + 0.6 * vnoise(vec2(uv.x * 5.0 - t * 20.0 + seed, p.y * 2.0));
    float shade = mix(clamp(age, 0.0, 1.0), 1.0, along);
    float body = (1.0 - smoothstep(0.1, 1.0, d)) * shade;
    float core = exp(-d * d * 16.0) * shade;
    col = A * body * n * 1.3 + hot(A, 0.9) * core;
    alpha = clamp(body, 0.0, 1.0);
  } else if (style == ${S.blaze}) {
    // A sheet of fire: tongues of different heights lick up from a hot root,
    // a warped noise field bends them as they climb, and wisps tear off the
    // tips and burn out. 'extra' is the reach, 0 to 1: how high it climbs.
    float reach = clamp(extra, 0.08, 1.0);
    float y = uv.y / reach;
    vec2 s = vec2(p.x * 1.4, uv.y * 1.2);
    vec2 warp = vec2(
      fbm(s * 1.5 + vec2(seed, -t * 1.6)),
      fbm(s * 1.5 + vec2(3.1 - seed * 1.7, -t * 2.0))
    );
    vec2 fs = s + (warp - 0.5) * vec2(0.9, 0.5);
    float n1 = fbm(vec2(fs.x * 2.6, fs.y * 1.6 - t * 3.0));
    float n2 = fbm(vec2(fs.x * 6.0 + 7.0, fs.y * 3.8 - t * 5.2));
    // Contrast: the noise makes the outline, not the quad.
    float n = smoothstep(0.25, 0.75, n1 * 0.72 + n2 * 0.38);
    // Tongues: each column of the sheet has its own height, which breathes.
    float tongue = noise1(fs.x * 3.4 + seed * 5.0 - t * 0.4) * 0.65
      + noise1(fs.x * 7.5 - seed * 3.0 + t * 0.9) * 0.35;
    float sway = (warp.x - 0.5) * 0.45 * y;
    float hw = mix(0.62, 0.22, clamp(y, 0.0, 1.0));
    float shape = exp(-pow((p.x + sway) / hw, 2.0));
    float d = shape * (0.35 + n * 0.95) - y * mix(1.25, 0.62, tongue);
    float fire = smoothstep(0.0, 0.22, d);
    float root = exp(-uv.y * uv.y * 90.0) * shape * (0.5 + n);
    float heat = fire * clamp(d * 1.7, 0.0, 1.0) * 0.95 + fire * 0.16 + root * 0.75;
    // Wisps: hot lumps over the tips, cut off from the body, that burn out.
    float wisp = smoothstep(0.7, 0.9, n2 * 0.8 + n1 * 0.4)
      * smoothstep(0.55, 1.0, y) * (1.0 - smoothstep(1.0, 1.3, y))
      * exp(-pow((p.x + sway) / (hw * 1.4), 2.0));
    heat = max(heat, wisp * 0.45);
    // The ramp: deep red at the edge, then orange, gold and a white-hot core.
    // It paints the body with coverage, so it stays saturated over a bright
    // scene, and the hot part also emits light over the blend.
    vec3 ramp = mix(B * 0.9, B * 2.2, smoothstep(0.0, 0.22, heat));
    ramp = mix(ramp, A, smoothstep(0.18, 0.55, heat));
    ramp = mix(ramp, vec3(1.0, 0.76, 0.3), smoothstep(0.55, 0.92, heat));
    ramp = hot(ramp, smoothstep(0.9, 1.25, heat) * 0.6);
    float soft = smoothstep(1.0, 0.8, abs(p.x)) * smoothstep(1.0, 0.88, uv.y)
      * smoothstep(0.0, 0.16, uv.y - 0.02 + n * 0.08);
    float cover = clamp(smoothstep(0.0, 0.12, d) * 0.95 + wisp * 0.6, 0.0, 1.0) * soft;
    col = ramp;
    alpha = cover;
    emit = ramp * smoothstep(0.45, 1.2, heat) * 0.5 * soft;
  } else if (style == ${S.pyre}) {
    // Burning ground round the feet: soot with a ragged edge, molten veins
    // that crawl and pulse, a hot pool at the middle, cinders that blink,
    // and small flames that lick round the rim. 'extra' is the spread, 0 to 1.
    float grow = clamp(extra, 0.0, 1.0);
    float n = fbm(p * 2.6 + seed * 4.0);
    float edge = (0.62 + (n - 0.5) * 0.4) * grow + 0.02;
    float soot = 1.0 - smoothstep(edge - 0.3, edge, r);
    vec2 v = voronoiEdge(p * 3.6 + seed * 2.0);
    float flow = fbm(p * 3.0 + vec2(t * 0.3, -t * 0.6));
    float pulse = 0.6 + 0.4 * sin(t * 2.6 + v.y * TAU);
    float vein = lineMask(v.x, 0.12) * smoothstep(edge, edge * 0.2, r);
    float molten = vein * (0.4 + flow * 1.0) * pulse;
    float pool = exp(-r * r * 9.0 / (grow * grow + 0.02)) * (0.35 + 0.65 * flow);
    vec2 cell = floor(p * 14.0);
    vec2 inCell = fract(p * 14.0) - 0.5 - (hash22(cell) - 0.5) * 0.5;
    float live = step(0.93, hash12(cell + floor(t * 2.5 + hash12(cell) * 4.0)));
    float blink = live * exp(-dot(inCell, inCell) * 60.0) * soot;
    float licks = exp(-pow((r - edge * 0.85) / 0.12, 2.0))
      * smoothstep(0.5, 0.9, fbm(vec2(ang * 3.0 + seed, r * 4.0 - t * 2.5))) * 0.6;
    col = mix(B * 0.06, B * 0.3, n);
    alpha = clamp(soot * (0.6 + 0.25 * n), 0.0, 0.88);
    float heat = molten * 1.5 + pool * 0.7 + licks * 1.0 + blink * 1.2;
    vec3 ramp = mix(B, A, smoothstep(0.15, 0.8, heat));
    ramp = hot(ramp, smoothstep(0.95, 1.6, heat));
    emit = ramp * heat * clamp(soot + licks, 0.0, 1.0) * 1.7;
  } else if (style == ${S.venom}) {
    // A pool of venom round the feet, flat on the ground. A dark, oily
    // sludge with a ragged edge that creeps, a glowing meniscus, an oil sheen
    // that shifts its hue, bright currents that swirl under the surface,
    // bubbles that swell and pop, and corroded, glowing cracks in the ground
    // past the edge. 'A' is the venom light, 'B' the sludge. 'extra' is the
    // spread, 0 to 1.
    float grow = clamp(extra, 0.0, 1.0);
    vec2 fw = vec2(fbm(p * 2.2 + vec2(seed, t * 0.12)), fbm(p * 2.2 + vec2(-t * 0.1, seed * 1.3 + 5.0)));
    vec2 fp = p + (fw - 0.5) * 0.22;
    float fr = length(fp);
    float n = fbm(fp * 3.2 + seed * 5.0);
    float edge = (0.56 + (n - 0.5) * 0.38) * grow + 0.015;
    float pool = 1.0 - smoothstep(edge - 0.035, edge, fr);
    // The ground past the edge is burnt by the venom.
    float stain = (1.0 - smoothstep(edge, edge + 0.22 * grow + 0.02, fr)) * (1.0 - pool);
    // The meniscus: a bright line just inside the edge, and a soft halo out of it.
    float rim = exp(-sq((fr - edge + 0.03) / 0.025)) * pool;
    float halo = exp(-max(fr - edge, 0.0) * 14.0) * (1.0 - pool) * grow;
    // Slow currents under the surface: thin, bright ribbons that swirl.
    vec2 cp = fp * 3.5 + vec2(t * 0.22, -t * 0.17);
    float flow = fbm(cp + fbm(cp * 1.3 - t * 0.1) * 1.6);
    float current = pow(1.0 - abs(flow - 0.5) * 2.0, 10.0) * pool;
    // An oil sheen: a thin film with all the hues, only where the surface is calm.
    float film = fbm(fp * 4.6 - vec2(t * 0.09, t * 0.06) + flow);
    vec3 sheen = 0.5 + 0.5 * cos(TAU * (film * 1.8 + vec3(0.0, 0.33, 0.67)));
    float calm = smoothstep(0.5, 0.78, film) * pool * (1.0 - rim);
    // Bubbles: each cell has one that swells, pops in a quick ring, and comes back.
    vec2 bg = fp * 5.5 + seed;
    vec2 bc = floor(bg);
    vec2 bo = hash22(bc);
    float life = fract(t * (0.3 + bo.x * 0.45) + bo.y * 7.0);
    vec2 bq = fract(bg) - 0.5 - (bo - 0.5) * 0.45;
    float bd = length(bq);
    float live = step(0.42, hash12(bc * 1.7 + 3.0)) * (1.0 - smoothstep(edge - 0.16, edge - 0.06, fr));
    float br = (0.09 + 0.22 * bo.y) * smoothstep(0.0, 0.8, life);
    float whole = 1.0 - step(0.86, life);
    float bub = (1.0 - smoothstep(br - 0.025, br, bd)) * whole * live;
    float dome = sqrt(max(1.0 - (bd * bd) / max(br * br, 1e-4), 0.0));
    float spec = exp(-dot(bq - vec2(-0.35, 0.35) * br, bq - vec2(-0.35, 0.35) * br) / max(br * br * 0.05, 1e-5)) * bub;
    float burst = clamp((life - 0.86) / 0.14, 0.0, 1.0);
    float pop = exp(-sq((bd - br * (1.0 + burst * 1.1)) / 0.022)) * (1.0 - whole) * (1.0 - burst) * live;
    // Corroded cracks in the burnt ground, which glow from the venom under them.
    vec2 cv = voronoiEdge(fp * 6.5 + seed * 3.0);
    float crack = lineMask(cv.x, 0.045) * stain * (0.6 + 0.4 * sin(t * 2.2 + cv.y * TAU));
    // The colors: the sludge goes from murk to deep green with the currents.
    vec3 sludge = mix(B * 0.22, B * 1.05, smoothstep(0.25, 0.75, flow));
    sludge = mix(sludge, A * 0.35 + sheen * 0.22, calm * 0.55);
    sludge = mix(sludge, mix(B * 0.6, A * 0.7, dome * 0.8 + 0.2), bub);
    vec3 burnt = mix(B * 0.08, B * 0.28, n);
    col = mix(burnt, sludge, pool);
    alpha = clamp(pool * 0.94 + stain * (0.35 + 0.4 * n), 0.0, 0.96);
    float light = rim * 0.8 + current * 0.55 + pop * 0.9 + bub * dome * 0.12 + crack * 0.35 + halo * 0.15;
    emit = (A * light + mix(A, vec3(1.0), 0.5) * spec * 0.9) * grow * 0.75;
  } else if (style == ${S.fume}) {
    // Toxic fumes that rise from the pool, upright in the quad: twisted
    // columns of warped noise that thin out and tear into wisps as they
    // climb. They shade themselves (lit from above), and the glow of the pool
    // lights them from below. 'A' is the venom light, 'B' the gas. 'extra' is
    // the reach, 0 to 1: how high the fumes climb.
    float reach = clamp(extra, 0.05, 1.0);
    float y = uv.y;
    vec2 s = vec2(p.x * 1.15, y * 1.7 - t * 0.6);
    vec2 w1 = vec2(fbm(s * 1.25 + vec2(seed, 0.0)), fbm(s * 1.25 + vec2(4.0, seed * 1.9)));
    vec2 s2 = s + (w1 - 0.5) * vec2(1.5, 0.9);
    float dens = fbm(s2 * 2.1);
    float above = fbm(s2 * 2.1 + vec2(0.0, 0.16));
    // Two or three columns that twist round each other and sway.
    float sway = (w1.x - 0.5) * 0.9 * y;
    float hw = mix(0.26, 0.9, pow(y, 0.8));
    float stems = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float cx = (fi - 1.0) * 0.32 * (0.3 + y) + sin(y * 5.0 - t * 1.3 + fi * 2.1 + seed) * 0.16 * y;
      stems = max(stems, exp(-sq((p.x - sway - cx) / (hw * (0.55 + 0.15 * fi)))) * (1.0 - fi * 0.18));
    }
    float top = 1.0 - smoothstep(reach * 0.45, reach, y + (dens - 0.5) * 0.45);
    // The quad edge never shows.
    float soft = smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.86, y) * smoothstep(1.0, 0.72, abs(p.x));
    float d = smoothstep(0.3, 0.7, dens * stems * 1.35) * top * soft;
    // Wisps: thin, curled strands that tear off the top of the thick gas.
    float wisp = pow(1.0 - abs(fbm(s2 * 3.4 + 2.0) - 0.5) * 2.0, 9.0)
      * smoothstep(reach * 0.3, reach * 0.8, y) * (1.0 - smoothstep(reach * 0.85, reach * 1.1, y))
      * smoothstep(0.35, 0.65, stems) * smoothstep(0.4, 0.6, dens) * soft;
    // The light from above: where the gas over this point is thinner, it is lit.
    float lit = clamp(0.55 + (dens - above) * 5.0, 0.12, 1.0);
    // A murky body, so the fumes read dark over a bright, green ground.
    vec3 gas = mix(B * 0.18, mix(B * 1.1, A * 0.6, 0.45), lit);
    gas = mix(gas, B * 0.12, smoothstep(0.55, 0.85, dens) * 0.5);
    col = gas;
    alpha = clamp(d * 0.9 + wisp * 0.45, 0.0, 1.0);
    // The pool lights the root of the fumes, the thick heart of the gas
    // glows, and a toxic light rims the thin edge of each billow.
    float under = exp(-y * 4.0);
    float edgeLit = clamp(d * (1.0 - d) * 4.0, 0.0, 1.0) * lit;
    emit = A * (d * (under * 0.9 + pow(dens, 3.0) * 0.6) + edgeLit * 0.45 + wisp * 0.55);
  } else if (style == ${S.blight}) {
    // Veins of venom that crawl up the figure: two scales of warped Voronoi
    // edges, a ragged front that climbs from the feet, and a heartbeat (two
    // fast thumps, then a rest) that runs up the veins. 'A' is the venom
    // light, 'B' the dark of the vein. 'extra' is the climb, 0 to 1.
    float creep = clamp(extra, 0.0, 1.0);
    vec2 q = vec2(p.x * 1.7, p.y * 0.85);
    q += (vec2(fbm(p * 2.4 + seed), fbm(p * 2.4 - seed + 3.0)) - 0.5) * 0.55;
    vec2 v1 = voronoiEdge(q * 2.3 + seed * 3.0);
    vec2 v2 = voronoiEdge(q * 4.8 - seed * 2.0);
    float vein = max(lineMask(v1.x, 0.075), lineMask(v2.x, 0.045) * 0.65);
    float front = mix(-1.15, 1.05, creep) + (fbm(vec2(p.x * 3.0, seed)) - 0.5) * 0.45;
    float shown = 1.0 - smoothstep(front - 0.18, front, p.y);
    // Only on the figure: a soft column, a little wider at the shoulders.
    float bodyW = 0.42 + 0.08 * smoothstep(-0.2, 0.4, p.y);
    float body = (1.0 - smoothstep(bodyW * 0.6, bodyW, abs(p.x))) * smoothstep(1.0, 0.75, abs(p.y));
    float beat = fract(t * 0.85 - p.y * 0.3);
    float thump = exp(-sq((beat - 0.08) / 0.035)) + 0.65 * exp(-sq((beat - 0.22) / 0.035));
    float m = vein * shown * body;
    float edgeGlow = exp(-sq((p.y - front) / 0.09)) * vein * body * step(creep, 0.995);
    col = B * 0.25;
    alpha = m * 0.7;
    float light = m * (0.35 + 1.2 * thump) + edgeGlow * 1.2;
    emit = hot(A, thump * 0.35) * light;
  } else if (style == ${S.skull}) {
    // A skull of toxic fumes that hangs over the figure: a signed distance
    // (cranium, cheekbones, jaw, sockets, nose and teeth) that noise eats at
    // the edges. The sockets burn with the venom light. As it fades, the
    // fumes drag it up and tear it apart. 'A' is the venom light, 'B' the
    // gas. 'extra' is the presence, 0 to 1.
    float pres = clamp(extra, 0.0, 1.0);
    vec2 q = p * 1.08;
    float wn = fbm(vec2(q.x * 3.0 + seed, q.y * 2.2 - t * 1.4));
    q.y -= (1.0 - pres) * (wn - 0.2) * 0.6;
    q.x += (wn - 0.5) * 0.14 * (1.3 - pres);
    // The cranium, and the jaw: a round box, joined smoothly.
    float cran = length((q - vec2(0.0, 0.14)) * vec2(1.0, 1.06)) - 0.5;
    vec2 jb = abs(q - vec2(0.0, -0.34)) - vec2(0.25 - 0.05 * clamp(-q.y - 0.3, 0.0, 1.0), 0.15);
    float jaw = length(max(jb, 0.0)) + min(max(jb.x, jb.y), 0.0) - 0.07;
    float kk = 0.14;
    float hh = clamp(0.5 + 0.5 * (jaw - cran) / kk, 0.0, 1.0);
    float sk = mix(jaw, cran, hh) - kk * hh * (1.0 - hh);
    // The temples go in under the cheekbones.
    sk += 0.06 * exp(-sq((q.y + 0.2) / 0.07)) * smoothstep(0.16, 0.4, abs(q.x));
    // The sockets lean in to the nose: an angry look.
    vec2 eq = vec2(abs(q.x) - 0.2, q.y + 0.01);
    eq = mat2(0.94, -0.34, 0.34, 0.94) * eq;
    float eye = length(eq * vec2(1.0, 1.25)) - 0.135;
    vec2 nq = q - vec2(0.0, -0.17);
    float nose = max(abs(nq.x) - (nq.y + 0.1) * 0.5, nq.y - 0.03);
    sk = max(sk, -eye);
    sk = max(sk, -nose);
    // The teeth: a gap between the jaws, and gaps between the teeth.
    float band = step(abs(q.y + 0.4), 0.075) * step(abs(q.x), 0.2);
    float gaps = (1.0 - smoothstep(0.006, 0.014, abs(fract(q.x / 0.07 + 0.5) - 0.5) * 0.07)) * band;
    float bite_ = (1.0 - smoothstep(0.008, 0.018, abs(q.y + 0.4))) * step(abs(q.x), 0.24);
    float cut = max(gaps, bite_);
    // Noise eats the outline; more of it as the skull fades.
    float erode = (fbm(q * 4.5 + vec2(seed, -t * 0.9)) - 0.5) * mix(0.08, 0.7, 1.0 - pres);
    float de = sk + erode + (1.0 - pres) * 0.25;
    float cover = (1.0 - smoothstep(-0.02, 0.03, de)) * (1.0 - cut * 0.9);
    float inner = smoothstep(0.0, -0.18, de);
    // The gas of the skull, lit from above, with a darker inside.
    float g = fbm(q * 3.0 + vec2(0.0, -t * 0.5) + seed);
    vec3 gas = mix(B * 0.5, mix(B * 1.5, A, 0.4), clamp(0.35 + q.y * 0.6 + (g - 0.5) * 0.8, 0.0, 1.0));
    gas = mix(gas, B * 0.3, inner * 0.35);
    col = gas;
    alpha = cover * 0.88;
    // The sockets burn: a hot core in each, a flicker, and a halo round them.
    float flick = 0.8 + 0.2 * sin(t * 13.0 + seed) * sin(t * 7.3);
    float socket = smoothstep(0.03, -0.07, eye);
    float pupil = exp(-dot(eq, eq) * 120.0);
    float eyeHalo = exp(-max(eye, 0.0) * 16.0) * 0.5;
    float rimGlow = exp(-abs(de) * 30.0) * 0.35 + exp(-max(de, 0.0) * 9.0) * 0.08;
    float light = (socket * 1.1 + pupil * 2.2 + eyeHalo) * flick * smoothstep(0.15, 0.6, pres) + rimGlow * pres + gaps * cover * 0.6;
    emit = hot(A, pupil * flick * 0.8) * light;
  } else if (style == ${S.fang}) {
    // The bite: two curved fangs that strike down into the figure, a groove
    // of venom that glows down the middle of each, and a drop of venom on
    // each tip. 'A' is the venom, 'B' the fang. 'extra' is the strike, 0 to 1.
    float strike = clamp(extra, 0.0, 1.0);
    float aa = max(fwidth(p.x), fwidth(p.y)) * 1.5;
    float best = 1e9, along = 0.0, across = 0.0;
    for (int i = 0; i < 2; i++) {
      float sd = float(i) * 2.0 - 1.0;
      vec2 lq = p - vec2(sd * 0.3, mix(0.95, 0.25, strike));
      float a = clamp(-lq.y / 0.9, 0.0, 1.0);
      // The fang curves in to the middle, more at the tip.
      float cx = -sd * 0.16 * a * a;
      float hwF = 0.11 * pow(1.0 - a, 0.85) + 0.004;
      float dd = abs(lq.x - cx) - hwF;
      dd = max(dd, max(lq.y, -lq.y - 0.9));
      if (dd < best) { best = dd; along = a; across = (lq.x - cx) / max(hwF, 0.001) * sd; }
    }
    float fang = 1.0 - smoothstep(-aa, aa, best);
    // A round, glassy bone, lit from the top left.
    float hgt = sqrt(max(1.0 - across * across, 0.0));
    vec3 bone = mix(B * 0.25, B * 0.8, clamp(hgt * 0.8 + (-across) * 0.25, 0.0, 1.0));
    // The venom stains the fang from the tip up.
    bone = mix(bone, A * 0.45, smoothstep(0.45, 1.0, along) * 0.6);
    float groove = exp(-across * across * 30.0) * smoothstep(0.1, 0.4, along);
    float tip = exp(-sq((along - 0.97) / 0.05)) * fang;
    float glint = pow(hgt, 14.0) * fang * 0.3;
    col = mix(bone, A * 0.6, groove * 0.6);
    alpha = fang;
    float halo = exp(-max(best, 0.0) * 18.0) * 0.35;
    float rimF = (1.0 - smoothstep(0.0, aa * 2.5, abs(best))) * 0.8;
    emit = A * (groove * fang * 0.8 + tip * 1.6 + halo * 0.6 + rimF * 0.6) + vec3(1.0) * glint * 0.2;
  }

${SKILL_STYLES_GLSL}
${BLOOD_STYLES_GLSL}
  float k = vA.a;
  #ifdef PRIM_ALPHA
    float a = clamp(alpha * k, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
    if (a < 0.003 && max(emit.r, max(emit.g, emit.b)) * k < 0.002) discard;
  #else
    // Light adds to the scene. A little coverage goes in the alpha, so the
    // glow also reads on the transparent canvas over the Battle Painting.
    gl_FragColor = vec4(col * k, clamp(alpha * k, 0.0, 1.0) * 0.3);
    if (max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)) < 0.002) discard;
  #endif
  #include <colorspace_fragment>
  #ifdef PRIM_ALPHA
    gl_FragColor.rgb *= gl_FragColor.a;
    // The emitted light adds over the blend, as a light style does.
    gl_FragColor.rgb += linearToOutputTexel(vec4(emit * k, 1.0)).rgb;
  #endif
}
`;
