import { STYLE } from "@/features/battle/scene/vfx/styles";

const S = STYLE;

/**
 * The shader styles of the Skill Card casts (`skill-prims.ts`). It is its own
 * `if` chain in the effect shader (`prim-shader.ts`), after the main chain, so
 * it uses the same inputs: `p`, `uv`, `r`, `ang`, `t`, `age`, `seed`,
 * `extra`, `A`, `B`, and writes `col`, `alpha` and `emit`.
 */
export const SKILL_STYLES_GLSL = /* glsl */ `
  if (style == ${S.missile}) {
    // A magic missile that flies to +x: a head of light and a tail that
    // streams behind it. 'extra' is the look: 0 fire (licking flames), 1 frost
    // (a sharp crystal head and a tail of glints), 2 plasma (a smooth tail).
    vec2 q = vec2(p.x - 0.45, p.y);
    float hr = length(q);
    float tailT = clamp((0.45 - p.x) / 1.45, 0.0, 1.0);
    float behind = 1.0 - smoothstep(0.35, 0.55, p.x);
    float n;
    float headD = hr;
    if (extra < 0.5) {
      n = fbm(vec2(p.x * 3.2 + t * 9.0, p.y * 4.5 + seed)) * 0.75
        + fbm(vec2(p.x * 7.0 + t * 14.0, p.y * 9.0 - seed)) * 0.4;
    } else if (extra < 1.5) {
      headD = abs(q.x) * 0.55 + abs(q.y);
      vec2 v = voronoiEdge(vec2(p.x * 5.0 + t * 10.0, p.y * 7.0 + seed));
      n = 0.45 + (1.0 - smoothstep(0.0, 0.18, v.x)) * 0.8;
    } else {
      n = 0.5 + 0.6 * vnoise(vec2(p.x * 4.0 + t * 8.0, p.y * 6.0 + sin(p.x * 6.0 + t * 5.0) * 1.5));
    }
    float width = mix(0.42, 0.04, pow(tailT, 0.6)) * (0.65 + n * 0.6);
    float tail = behind * exp(-pow(p.y / max(width, 0.02), 2.0)) * pow(1.0 - tailT, 1.3);
    float head = exp(-headD * headD * 34.0);
    float corona = exp(-headD * headD * 6.0)
      * (0.5 + 0.7 * fbm(vec2(atan(q.y, q.x) * 2.0 + t * 6.0, hr * 5.0 - t * 9.0)));
    float heat = head * 1.6 + corona * 0.7 + tail * (0.35 + n * 0.85);
    vec3 ramp = mix(B, A, smoothstep(0.08, 0.6, heat));
    ramp = hot(ramp, smoothstep(0.75, 1.3, heat));
    col = ramp * heat * 1.7;
    col *= (1.0 - smoothstep(0.85, 1.0, abs(p.x))) * (1.0 - smoothstep(0.8, 1.0, abs(p.y)));
    alpha = clamp(heat, 0.0, 1.0);
  } else if (style == ${S.spectral}) {
    // A spectral arrow that flies to +x: a hot shaft, a head and fletching of
    // light, a glow and a spiral wake. 'extra' 1 is a heavy war spear.
    float spear = step(0.5, extra);
    float aa = max(fwidth(p.y), 0.004) * 1.5;
    float ay = abs(p.y);
    float th = mix(0.09, 0.15, spear);
    float shaft = (1.0 - smoothstep(th - aa, th + aa, ay)) * step(-0.72, p.x) * step(p.x, 0.5);
    float hs = mix(0.42, 0.3, spear);
    float hx = (p.x - hs) / (0.95 - hs);
    float hw = mix(0.4, 0.52, spear) * (1.0 - hx);
    float headM = step(0.0, hx) * step(hx, 1.0) * (1.0 - smoothstep(hw - aa, hw + aa, ay));
    float fx = (p.x + 0.74) / 0.34;
    float fw = 0.42 * (1.0 - fx) + 0.1;
    float vane = step(0.0, fx) * step(fx, 1.0) * (1.0 - smoothstep(fw - aa, fw + aa, ay))
      * step(th, ay) * (1.0 - spear);
    float body = max(max(shaft, headM), vane * 0.7);
    float glow = exp(-ay * 9.0) * (0.25 + 0.75 * smoothstep(-1.0, 0.6, p.x)) * 0.7;
    float tip = exp(-length((p - vec2(0.85, 0.0)) * vec2(1.5, 2.5)) * 5.0);
    // Two strands of light that twist round the flight line behind it.
    float wx = clamp((-p.x - 0.1) / 0.9, 0.0, 1.0);
    float ph = p.x * 14.0 - t * 40.0;
    float w1 = abs(p.y - sin(ph) * 0.38 * wx);
    float w2 = abs(p.y + sin(ph) * 0.38 * wx);
    float wake = (exp(-w1 * 28.0) + exp(-w2 * 28.0)) * wx * (1.0 - wx) * 2.6;
    col = A * (glow + body * 0.9 + wake * 0.8 + tip * 0.8) + vec3(1.0) * (body * 0.75 + tip * 0.6);
    col *= 1.0 - smoothstep(0.9, 1.0, abs(p.x));
    alpha = clamp(glow + body + wake, 0.0, 1.0);
  } else if (style == ${S.nova}) {
    // An explosion: a white flash, a ball of fire that grows and burns out
    // from the inside, a hot shell and rays. 'age' drives it.
    float g = 1.0 - pow(1.0 - clamp(age, 0.0, 1.0), 3.0);
    float R = 0.22 + 0.68 * g;
    float n = fbm(vec2(ang * 2.2 + seed * 3.0, r * 3.0 - t * 1.5));
    float n2 = fbm(p * 3.5 + seed + vec2(0.0, -t * 0.8));
    float edge = R * (0.9 + (n - 0.5) * 0.35);
    float ball = 1.0 - smoothstep(edge - 0.12, edge + 0.04, r);
    float hollow = mix(1.0, smoothstep(0.0, edge * 0.85, r + (n2 - 0.5) * 0.3), smoothstep(0.15, 0.75, age));
    float shell = exp(-pow((r - edge) * 10.0, 2.0));
    float life = 1.0 - smoothstep(0.35, 1.0, age);
    float heat = (ball * hollow * (0.45 + n2 * 0.9) + shell * 0.8) * life;
    float core = exp(-r * r * 22.0) * (1.0 - smoothstep(0.0, 0.25, age)) * 1.3;
    float rays = pow(max(0.0, sin(ang * 7.0 + seed * 5.0 + n * 3.0)), 14.0)
      * exp(-r * 2.2) * (1.0 - smoothstep(0.0, 0.4, age)) * 1.4;
    vec3 ramp = mix(B, A, smoothstep(0.15, 0.6, heat));
    ramp = hot(ramp, smoothstep(0.7, 1.1, heat));
    col = ramp * heat * 1.45 + hot(A, 0.6) * (core + rays * 0.8);
    col *= 1.0 - smoothstep(0.9, 1.0, r);
    alpha = clamp(heat + core + rays, 0.0, 1.0);
  } else if (style == ${S.quake}) {
    // Cracks of molten light that run out from the middle on the ground.
    // 'extra' is how far they have run (0 to 1).
    float reveal = clamp(extra, 0.0, 1.0);
    float k = 7.0;
    float a = (ang / TAU + 0.5) * k + seed;
    float cell = floor(a);
    float jag = (noise1(r * 7.0 + cell * 7.3) - 0.5) * 0.7 + (noise1(r * 19.0 + cell * 3.1) - 0.5) * 0.25;
    float d = abs(fract(a) - 0.5 + jag * 0.5) * r * TAU / k;
    float reach = mix(0.55, 0.98, hash11(cell * 3.1)) * reveal;
    float along = step(r, reach);
    float taper = 1.0 - r / max(reach, 0.01);
    float crack = lineMask(d, 0.012 + 0.03 * taper) * along;
    float glowC = exp(-d * 28.0) * along * (0.3 + taper * 0.7);
    vec2 v = voronoiEdge(p * 6.0 + seed);
    float micro = lineMask(v.x, 0.07) * (1.0 - smoothstep(0.0, 0.5 * reveal + 0.01, r));
    float pulse = 0.8 + 0.2 * sin(t * 9.0 - r * 12.0);
    float heat = (crack * 1.3 + glowC * 0.6 + micro * 0.8) * pulse + exp(-r * r * 9.0) * 0.35 * reveal;
    vec3 ramp = mix(B, A, smoothstep(0.1, 0.8, heat));
    col = hot(ramp, smoothstep(0.9, 1.4, heat)) * heat * 1.6;
    col *= 1.0 - smoothstep(0.85, 1.0, r);
    alpha = clamp(heat, 0.0, 1.0);
  } else if (style == ${S.vortex}) {
    // A whirl of wind or magic: arms that spiral in and turn. The sign of
    // 'extra' sets the turn.
    float dir = extra < 0.0 ? -1.0 : 1.0;
    float sp = ang * 3.0 + dir * (log(r + 0.04) * 5.0 - t * 7.0);
    float arm = pow(0.5 + 0.5 * sin(sp), 5.0);
    float n = fbm(vec2(sp * 0.6, r * 5.0 - t * 1.5));
    float mask = (1.0 - smoothstep(0.62, 1.0, r)) * smoothstep(0.04, 0.3, r);
    float k = arm * (0.45 + n * 0.9) * mask;
    float eye = exp(-r * r * 14.0) * 0.4;
    col = mix(B, A, arm) * (k * 1.5 + eye) + vec3(1.0) * pow(arm, 6.0) * mask * 0.35;
    alpha = clamp(k + eye, 0.0, 1.0);
  } else if (style == ${S.rays}) {
    // Shafts of light from above (god rays) that fan out to the ground, with
    // dust that glints in them.
    vec2 d = p - vec2(0.0, 2.6);
    float a = atan(d.x, -d.y);
    float beams = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float c = (hash11(fi * 1.7 + seed) - 0.5) * 0.55;
      float w = 0.012 + 0.03 * hash11(fi * 3.1 + seed);
      float fl = 0.55 + 0.45 * sin(t * (1.3 + fi * 0.4) + fi * 2.1);
      beams += exp(-pow((a - c) / w, 2.0)) * fl;
    }
    float v = smoothstep(-1.0, -0.75, p.y) * (1.0 - smoothstep(0.5, 1.0, p.y));
    float column = exp(-p.x * p.x * 14.0) * 0.14;
    float speck = step(0.993, hash12(floor(vec2(p.x * 50.0, p.y * 50.0 + t * 8.0)))) * (beams + column);
    float k = (beams * 0.8 + column) * v;
    col = A * k + vec3(1.0) * (beams * 0.2 + speck * 1.5) * v;
    alpha = clamp(k, 0.0, 1.0);
  } else if (style == ${S.cloud}) {
    // A storm cloud: rolling dark vapor with a lit top, and lightning that
    // flashes inside it. 'A' is the flash, 'B' the deep cloud, 'extra' the cover.
    vec2 q = p * vec2(1.3, 2.0) + vec2(seed * 3.0 + t * 0.12, seed);
    float dens = fbm(q + fbm(q * 1.6 - vec2(t * 0.1, 0.0)) * 1.3);
    float shape = length(p * vec2(1.0, 1.7));
    float mask = 1.0 - smoothstep(0.35, 1.0, shape + (dens - 0.5) * 0.7);
    float cover = clamp(extra, 0.0, 1.0);
    float lit = smoothstep(0.45, 0.95, dens + p.y * 0.35);
    col = mix(B, B * 3.0 + vec3(0.05, 0.06, 0.09), lit);
    float beat = floor(t * 5.0);
    vec2 fc = (hash22(vec2(beat, seed)) - 0.5) * vec2(1.3, 0.5);
    float on = step(0.45, hash11(beat * 1.3 + seed));
    float fl = on * exp(-length((p - fc) * vec2(1.0, 1.8)) * 2.6) * (0.6 + 0.4 * hash11(floor(t * 30.0)));
    alpha = smoothstep(0.42 - cover * 0.2, 0.7 - cover * 0.2, dens) * mask * cover;
    // The flash lights only the inside of the cloud.
    emit = A * fl * alpha * smoothstep(0.35, 0.8, dens) * 2.4;
  } else if (style == ${S.lock}) {
    // A target lock: a ring, a dashed ring that turns, brackets, cross hairs
    // and a dot.
    float outer = lineMask(abs(r - 0.86), 0.05);
    float hairs = lineMask(min(abs(p.x), abs(p.y)), 0.045) * step(0.45, r) * (1.0 - step(0.98, r));
    float dash = lineMask(abs(r - 0.62), 0.035) * step(0.35, fract((ang - t * 2.2) / TAU * 10.0));
    float brackets = lineMask(abs(r - 0.86), 0.09) * step(0.8, abs(cos(2.0 * (ang + t * 0.9))));
    float pip = exp(-r * r * 90.0);
    float lines = max(max(outer, hairs), max(dash, brackets));
    float halo = exp(-abs(r - 0.86) * 9.0) * 0.35;
    col = A * (lines * 1.3 + halo) + vec3(1.0) * (lines * 0.35 + pip * 1.2);
    col *= 1.0 - smoothstep(0.96, 1.0, r);
    alpha = clamp(lines + halo + pip, 0.0, 1.0);
  } else if (style == ${S.fissure}) {
    // A crack that tears along the ground to +x, molten in its depth. 'extra'
    // is how far it has torn (0 to 1); a flare runs at its head.
    float reveal = clamp(extra, 0.0, 1.0);
    float head = -1.0 + 2.0 * reveal;
    float shown = 1.0 - smoothstep(head - 0.04, head + 0.01, p.x);
    float path = 0.0, amp = 0.32, f = 6.0;
    for (int i = 0; i < 4; i++) {
      path += (noise1(p.x * f + seed * 7.0 + float(i) * 5.0) - 0.5) * amp;
      amp *= 0.5;
      f *= 2.2;
    }
    float d = abs(p.y - path);
    float core = lineMask(d, 0.09);
    float glow = exp(-d * 5.0) * 0.6;
    float bp = path + (noise1(p.x * 18.0 + seed) - 0.5) * 0.9;
    float br = lineMask(abs(p.y - bp), 0.05) * step(0.62, noise1(p.x * 8.0 + seed * 3.0));
    float flow = 0.6 + 0.7 * fbm(vec2(p.x * 8.0 - t * 4.0, p.y * 2.0));
    float flare = exp(-length(vec2(p.x - head, p.y - path) * vec2(9.0, 1.6)) * 4.0) * (1.0 - step(0.999, reveal)) * 1.6;
    float heat = (core * 1.25 + br * 0.75 + glow) * flow * shown + flare;
    vec3 ramp = mix(B, A, smoothstep(0.15, 0.8, heat));
    col = hot(ramp, smoothstep(0.9, 1.4, heat)) * heat * 1.5;
    col *= (1.0 - smoothstep(0.92, 1.0, abs(p.x))) * (1.0 - smoothstep(0.8, 1.0, abs(p.y)));
    alpha = clamp(heat, 0.0, 1.0);
  }
`;
