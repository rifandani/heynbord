import { STYLE } from "@/features/battle/scene/vfx/styles";

const S = STYLE;

/**
 * The helpers of the Bleed look: a liquid that merges like a fluid, and a
 * glossy, wet shade for it. They go before `main` in the effect shader.
 */
export const BLOOD_FUNCS_GLSL = /* glsl */ `
// The smooth minimum of two distances: drops that touch merge like a liquid.
float sminK(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// The field of a pool of blood, in quad units: positive inside. A ragged main
// pool, satellite drops round it and splatter spikes with a bead at each tip.
// 'grow' is the spread, 0 to 1.
float bloodPoolField(vec2 p, float grow, float seed) {
  float r = length(p);
  float n = fbm(p * 2.2 + seed * 3.1);
  float d = r + (n - 0.5) * 0.32 - 0.48 * grow;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 h = hash22(vec2(fi * 3.1 + 0.7, seed));
    float a = h.x * TAU;
    float g = smoothstep(fi * 0.08, fi * 0.08 + 0.35, grow);
    vec2 c = vec2(cos(a), sin(a)) * mix(0.52, 0.8, h.y) * g;
    float rad = mix(0.03, 0.075, hash11(fi * 1.9 + seed * 1.7)) * g;
    d = sminK(d, length(p - c) - rad, 0.06);
  }
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 7.3 + seed);
    float h2 = hash11(fi * 2.9 + seed * 1.3);
    float a = (fi + (h1 - 0.5) * 0.9) / 7.0 * TAU;
    vec2 dir = vec2(cos(a), sin(a));
    float g = smoothstep(0.05, 0.6, grow);
    float reach = mix(0.48, 0.82, h2);
    float bend = (hash11(fi * 5.7 + seed * 2.3) - 0.5) * 0.25;
    vec2 a0 = dir * 0.3 * grow;
    vec2 b0 = (dir + vec2(-dir.y, dir.x) * bend) * reach * g;
    vec2 pa = p - a0;
    vec2 ba = b0 - a0;
    float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    float w = mix(mix(0.03, 0.055, h1), 0.01, pow(hh, 0.7)) * g;
    float spike = length(pa - ba * hh) - w;
    // A bead at the tip, and a smaller drop flung past it.
    float tip = length(p - b0) - mix(0.012, 0.028, h2) * g;
    float flung = length(p - b0 * mix(1.08, 1.16, h1)) - 0.016 * g * step(0.4, h1);
    d = sminK(d, min(min(spike, tip), flung), 0.03);
  }
  return -d;
}

// The height of the surface of the pool (x) and its field (y). The rim rises
// in a meniscus, slow currents move over the top, and drips that land send
// out rings of ripples. 'tt' is the time.
vec2 bloodSurface(vec2 q, float grow, float seed, float tt) {
  float m = bloodPoolField(q, grow, seed);
  float h = smoothstep(0.0, 0.1, m);
  h += (fbm(q * 4.0 + vec2(tt * 0.12, -tt * 0.09) + seed) - 0.5) * 0.1 * h;
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    float cyc = tt / 1.3 + fj * 0.5;
    float k = floor(cyc);
    float lt = fract(cyc);
    vec2 site = (hash22(vec2(k * 1.7 + fj, seed)) - 0.5) * 0.7 * grow;
    float dd = length(q - site);
    float front = lt * 0.45;
    float x = (dd - front) / 0.05;
    h += sin((dd - front) * 70.0) * exp(-x * x) * pow(1.0 - lt, 2.0) * 0.035 * h;
  }
  return vec2(h, m);
}

// Blends wet blood over 'col' and 'alpha' where the distance 'd' is negative.
// Each drop is shaded as a small dome: dark and thick in the middle, red and
// thin at the edge where light goes through it, with a sharp glint on top.
// 'thick' is the distance in from the edge where the blood is at full depth.
void bloodShade(float d, float thick, vec3 A, vec3 B,
                inout vec3 col, inout float alpha, inout vec3 emit) {
  vec2 g = vec2(dFdx(d), dFdy(d));
  float gl = max(length(g), 1e-5);
  float mask = 1.0 - smoothstep(-gl, gl, d);
  vec2 n2 = g / gl;
  float k = clamp(-d / thick, 0.0, 1.0);
  float dome = sqrt(1.0 - (1.0 - k) * (1.0 - k));
  vec3 N = normalize(vec3(n2 * (1.0 - dome), dome + 0.15));
  float nh = max(dot(N, normalize(vec3(-0.45, 0.7, 1.0))), 0.0);
  float spec = pow(nh, 60.0);
  vec3 body = mix(A * 0.95, B * 0.45, dome);
  float a = mask * mix(0.85, 0.98, dome);
  float next = a + alpha * (1.0 - a);
  col = (body * a + col * alpha * (1.0 - a)) / max(next, 0.0001);
  alpha = next;
  emit += vec3(1.0, 0.92, 0.88) * spec * 1.4 * mask;
}
`;

/**
 * The styles of the Bleed look. It is its own `if` chain in the effect
 * shader, after the main chain, so it uses the same inputs: `p`, `uv`, `r`,
 * `t`, `age`, `seed`, `extra`, `A`, `B`, and writes `col`, `alpha` and
 * `emit`.
 */
export const BLOOD_STYLES_GLSL = /* glsl */ `
  if (style == ${S.pool}) {
    // A living pool of blood on the ground. 'extra' is the spread, 0 to 1, and
    // 'age' the heartbeat: the pool swells and a dull glow throbs in it.
    float grow = clamp(extra, 0.0, 1.0) * (1.0 + 0.05 * age);
    float e = 0.012;
    vec2 s0 = bloodSurface(p, grow, seed, t);
    float hx = bloodSurface(p + vec2(e, 0.0), grow, seed, t).x;
    float hy = bloodSurface(p + vec2(0.0, e), grow, seed, t).x;
    float m = s0.y;
    float aa = max(fwidth(m), 0.002);
    float mask = smoothstep(-aa, aa, m);
    // The ground lies flat: x is to the right, y is away from the camera.
    vec3 N = normalize(vec3(-(hx - s0.x) / e * 0.3, -(hy - s0.x) / e * 0.3, 1.0));
    // A low light, so the flat top is dark and only the slopes catch it.
    vec3 L = normalize(vec3(-0.5, 0.9, 0.45));
    vec3 V = normalize(vec3(0.0, -0.7, 0.7));
    float nh = max(dot(N, normalize(L + V)), 0.0);
    float depth = smoothstep(0.0, 0.25, m);
    // Thin blood at the rim lets the light through; deep blood is near black.
    vec3 c = mix(A * 0.75, B * 0.3, depth);
    // A dark band just in from the rim, where the blood starts to clot.
    c = mix(c, B * 0.18, exp(-pow((m - 0.045) / 0.02, 2.0)) * 0.55);
    col = c + B * pow(nh, 14.0) * 0.6;
    alpha = mask * mix(0.7, 0.96, depth);
    // The wet top mirrors a soft sky that slides as the surface moves, with
    // sharp glints on the rim and on the ripples, and the throb of the heart.
    vec3 R = reflect(-V, N);
    float sky = smoothstep(0.5, 0.85, fbm(R.xy * 2.5 + seed * 1.3));
    float core = exp(-r * r * 6.0) * depth;
    emit = (vec3(0.95, 0.78, 0.76) * sky * 0.16 * depth
      + vec3(1.0, 0.93, 0.9) * pow(nh, 60.0) * 1.3
      + A * age * 0.3 * core) * mask;
  } else if (style == ${S.wound}) {
    // A torn gash over the figure, wet and raw. 'extra' opens it: it rips
    // from one end to the other. 'age' is the heartbeat: it throbs and oozes.
    // Rivulets run down from the lower lip; a drop swells at each tip, falls
    // and the next one starts to form.
    vec2 q = p * vec2(0.45, 0.55);
    float open = clamp(extra, 0.0, 1.0);
    float d = 1e3;
    float gash = 1e3;
    for (int k = 0; k < 2; k++) {
      float fk = float(k);
      vec2 c = k == 0 ? vec2(0.0, 0.0) : vec2(0.11, -0.13);
      float len = k == 0 ? 0.36 : 0.2;
      float tilt = (k == 0 ? 0.6 : 0.5) + (hash11(seed + fk * 3.0) - 0.5) * 0.25;
      vec2 dir = vec2(cos(tilt), sin(tilt));
      vec2 nrm = vec2(-dir.y, dir.x);
      vec2 rel = q - c;
      float u = dot(rel, dir) / len + 0.5;
      float across = dot(rel, nrm);
      float reveal = smoothstep(u - 0.1, u + 0.02, open * 1.15 - fk * 0.15);
      float jag = (vnoise(vec2(u * 16.0, fk * 5.0 + seed)) - 0.5) * 0.014;
      float shape = pow(max(sin(clamp(u, 0.0, 1.0) * PI), 0.0), 0.7);
      float hw = (k == 0 ? 0.042 : 0.03) * shape * reveal * (1.0 + 0.15 * age);
      float off = max(max(-u, u - 1.0) * len, 0.0);
      float dg = length(vec2(off, abs(across + jag))) - hw;
      gash = min(gash, dg);
      // A wet lip of blood round the opening.
      d = min(d, dg - 0.012 * reveal);
      // The rivulets from the lower lip.
      for (int j = 0; j < 3; j++) {
        float fj = float(j);
        float h1 = hash11(fj * 5.1 + fk * 11.0 + seed);
        float h2 = hash11(fj * 3.3 + fk * 7.0 + seed * 1.9);
        float us = mix(0.22, 0.78, (fj + h1 * 0.6) / 3.0);
        float hws = (k == 0 ? 0.042 : 0.03) * pow(sin(us * PI), 0.7);
        vec2 start = c + dir * (us - 0.5) * len - nrm * hws * 0.6;
        float grow = smoothstep(0.25 + h1 * 0.3, 1.0, open);
        float runLen = mix(0.05, 0.17, h2) * grow;
        float down = start.y - q.y;
        float fall = clamp(down / max(runLen, 0.001), 0.0, 1.0);
        float xc = start.x + sin(down * 22.0 + h2 * 6.0) * 0.006 * fall;
        float w = mix(0.012, 0.006, fall) * grow;
        float seg = length(q - vec2(xc, clamp(q.y, start.y - runLen, start.y))) - w;
        d = sminK(d, seg, 0.012);
        // A drop that swells at the tip, lets go and falls.
        float ph = fract(t / mix(1.3, 2.1, h2) + h1);
        vec2 tip = vec2(start.x + sin(runLen * 22.0 + h2 * 6.0) * 0.006, start.y - runLen);
        float swell = smoothstep(0.0, 0.75, ph);
        float bead = length(q - tip) - (0.008 + 0.012 * swell) * grow;
        d = sminK(d, bead, 0.01);
        if (ph > 0.75) {
          float ft = (ph - 0.75) / 0.25;
          vec2 dp = tip - vec2(0.0, 0.5 * ft * ft + 0.02);
          float drop = segDist(q, dp, dp + vec2(0.0, 0.03 * ft)) - 0.013 * grow * (1.0 - ft * 0.5);
          d = min(d, drop);
        }
      }
    }
    // A smear of blood and a bruise round the gash.
    float smear = exp(-max(gash, 0.0) / 0.035) * smoothstep(0.35, 0.75, fbm(q * 14.0 + seed));
    col = B * 0.5;
    alpha = smear * 0.35 * open;
    bloodShade(d, 0.012, A, B, col, alpha, emit);
    // The raw inside of the gash: dark, with a deep red glow that throbs.
    float inner = 1.0 - smoothstep(-0.004, 0.002, gash);
    float raw = 0.5 + 0.5 * fbm(q * 30.0 + vec2(0.0, t * 0.6));
    col = mix(col, B * 0.06, inner * 0.92);
    emit += A * inner * raw * (0.35 + 0.9 * age);
  } else if (style == ${S.spurt}) {
    // An arterial spurt from a wound, to +x (a negative width mirrors it): a
    // jet leaves the wound, stretches and breaks into drops that arc down and
    // soak into the pool. 'age' is the flight and 'extra' the strength.
    // The quad stands on the ground and is 2.8 × 1.6 world units at scale 1.
    vec2 q = vec2(p.x * 1.4, p.y * 0.8 + 0.8);
    vec2 o = vec2(0.05, 0.85);
    float power = clamp(extra, 0.0, 1.0);
    float d = 1e3;
    for (int i = 0; i < 26; i++) {
      float fi = float(i);
      float f = fi / 26.0;
      if (f > power) continue;
      float h1 = hash11(fi * 1.31 + seed);
      float h2 = hash11(fi * 2.77 + seed * 1.7);
      float h3 = hash11(fi * 4.13 + seed * 0.3);
      float delay = f * 0.36 + h1 * 0.1;
      float tau = (age - delay) * 0.8;
      if (tau <= 0.0) continue;
      float v = mix(1.5, 0.7, f) * (0.8 + 0.4 * h2) * mix(0.8, 1.0, power);
      float a = mix(0.45, 1.25, h3);
      vec2 v0 = vec2(cos(a), sin(a)) * v;
      float g = 9.0;
      float tHit = (v0.y + sqrt(v0.y * v0.y + 2.0 * g * o.y)) / g;
      if (tau >= tHit) continue;
      // A teardrop: a round head and a tail that thins back along the flight.
      float rad = mix(0.012, 0.03, h2 * h2) * (1.0 - 0.4 * f);
      vec2 pos = o + v0 * tau - vec2(0.0, 0.5 * g * tau * tau);
      vec2 vel = v0 - vec2(0.0, g * tau);
      vec2 tail = pos - vel * mix(0.012, 0.03, h1);
      vec2 pa = q - pos;
      vec2 ba = tail - pos;
      float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      float dd = length(pa - ba * hh) - rad * mix(1.0, 0.55, hh);
      // It soaks into the pool as it lands.
      dd += smoothstep(tHit - 0.06, tHit, tau) * rad;
      d = sminK(d, dd, 0.02);
    }
    // While the beat pushes, a neck of blood joins the wound to the jet.
    float push = 1.0 - smoothstep(0.03, 0.15, age);
    d = sminK(d, length(q - o) - 0.018 * push, 0.03);
    bloodShade(d, 0.025, A, B, col, alpha, emit);
  }
`;
