import { NOISE_GLSL } from "@/features/battle/scene/vfx/glsl";
import { STYLE } from "@/features/battle/scene/vfx/styles";

const S = STYLE;

/**
 * The ice of a Frozen Unit: the sheet of ice on the ground and the cold
 * vapor. They have their own small shader and batch, so the large effect
 * shader (`prim-shader.ts`) does not grow. The inputs and the output are the
 * same as in the alpha styles of the large shader, so the vertex shader and
 * the batch code are shared.
 */
export const ICE_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
varying vec4 vP;
${NOISE_GLSL}

void main() {
  int style = int(vP.x + 0.5);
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
  vec3 emit = vec3(0.0);

  if (style == ${S.icefloor}) {
    // A sheet of glacial ice round the feet of a Frozen Unit: glossy and
    // deep under the figure, pale at the rim, broken by a net of cracks and
    // radial fractures that glow, with hoarfrost feathers that reach out past
    // its edge, glitter that winks, and a ring of cold light that runs out
    // over it every few seconds. 'extra' is the spread, 0 to 1.
    float grow = clamp(extra, 0.0, 1.0);
    float n = fbm(p * 2.2 + seed * 3.0);
    float edge = (0.56 + (n - 0.5) * 0.3) * grow + 0.001;
    float sheet = 1.0 - smoothstep(edge - 0.07, edge, r);
    float deepT = (1.0 - smoothstep(0.0, edge, r));
    // Hoarfrost: fern-like feathers, each one a spine with barbs, that
    // reach a little past the edge of the sheet.
    float fa = ang * 9.0 + n * 2.5;
    float which = floor(fa / PI + 0.5);
    float reach = edge + (0.04 + 0.1 * hash11(which + seed * 7.0)) * grow;
    float spine = spow(abs(cos(fa)), 90.0);
    float barbs = spow(abs(cos(fa * 4.0 - r * 34.0)), 14.0) * spow(abs(cos(fa)), 10.0);
    float feather = (spine + barbs * 0.6)
      * (1.0 - smoothstep(reach - 0.1, reach, r)) * smoothstep(edge - 0.1, edge, r);
    // Cracks: a coarse net, a fine net and fractures out from the middle.
    vec2 v1 = voronoiEdge(p * 3.0 + seed * 5.0);
    vec2 v2 = voronoiEdge(p * 7.5 + seed * 2.0);
    float crack = lineMask(v1.x, 0.06) * sheet;
    float fine = lineMask(v2.x, 0.04) * sheet * smoothstep(0.15, 0.5, r);
    float radial = spow(abs(sin(ang * 3.5 + n * 5.0 + seed)), 90.0) * sheet * smoothstep(0.08, 0.3, r);
    // The ice: a deep, clear blue under the figure that goes to glacier
    // cyan at the rim, a frosted white lip, and a sky reflection that slides
    // over it.
    vec3 ice = mix(A * 0.42, B * 0.9, smoothstep(0.05, 0.85, deepT));
    float lip = smoothstep(edge - 0.09, edge - 0.02, r) * sheet;
    ice = mix(ice, mix(A, vec3(1.0), 0.5), lip * 0.55);
    float refl = smoothstep(0.62, 0.95, fbm(vec2(p.x * 1.4 + p.y * 0.6 - t * 0.12, p.y * 3.5)));
    col = ice + A * refl * 0.22 * sheet;
    // Each plate of the net has its own tint.
    col *= 0.85 + 0.3 * v1.y;
    float lines = clamp(crack * 0.8 + fine * 0.35 + radial * 0.6, 0.0, 1.0);
    col = mix(col, mix(A, vec3(1.0), 0.6), lines);
    col = mix(col, vec3(0.88, 0.97, 1.0), clamp(feather, 0.0, 1.0));
    // A ring of cold light runs out from the feet.
    float pr = fract(t * 0.3);
    float pd = (r - pr * (edge + 0.15)) * 14.0;
    float pulse = exp(-pd * pd) * (1.0 - pr) * grow;
    // Glitter that winks on the ice and the frost.
    vec2 gc = floor(p * 44.0);
    float gw = hash12(gc + floor(seed * 13.0));
    float glint = step(0.93, gw) * spow(max(sin(t * (1.5 + gw * 4.0) + gw * 60.0), 0.0), 14.0) * (sheet + feather);
    float rim = 1.0 - smoothstep(0.95, 1.0, r);
    alpha = clamp(sheet * (0.62 + 0.25 * deepT + 0.2 * lip + 0.3 * lines) + feather * 0.6, 0.0, 0.9) * rim;
    emit = (A * (crack * 0.35 + radial * 0.5 + deepT * 0.12 * sheet)
      + A * pulse * 0.6 + vec3(1.0) * glint * 1.6) * rim;
  } else if (style == ${S.chill}) {
    // Cold vapor that rolls down off the ice and pools at the feet, with
    // faint threads of frost light that rise through it. 'extra' is the
    // strength, 0 to 1.
    float drift = fbm(vec2(p.x * 2.0 + sin(t * 0.3) * 0.3, uv.y * 2.5 + t * 0.3));
    float wisp = fbm(vec2(p.x * 3.6 - t * 0.15, uv.y * 5.0 + t * 0.55) + drift * 1.6);
    float low = (1.0 - smoothstep(0.0, 0.62, uv.y));
    float side = (1.0 - smoothstep(0.25, 1.0, abs(p.x))) * smoothstep(0.0, 0.18, uv.y);
    float mist = smoothstep(0.42, 0.85, wisp + low * 0.4) * low * side;
    float strand = spow(abs(sin(p.x * 7.0 + noise1(uv.y * 2.5 - t * 0.9 + seed) * 2.5)), 40.0)
      * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.55, 1.0, uv.y)) * side;
    col = mix(A, vec3(1.0), 0.45);
    alpha = clamp(mist * 0.38, 0.0, 0.38) * clamp(extra, 0.0, 1.0);
    emit = (A * mist * 0.15 + A * strand * 0.3 * (0.5 + 0.5 * sin(t * 2.0 + p.x * 4.0))) * clamp(extra, 0.0, 1.0);
  }

  float k = vA.a;
  float a = clamp(alpha * k, 0.0, 1.0);
  if (a < 0.003 && max(emit.r, max(emit.g, emit.b)) * k < 0.002) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
  gl_FragColor.rgb += linearToOutputTexel(vec4(emit * k, 1.0)).rgb;
}
`;
