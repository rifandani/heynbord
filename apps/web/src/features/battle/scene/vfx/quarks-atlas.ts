import { CanvasTexture, SRGBColorSpace } from "three";

import { hash } from "@/features/battle/scene/particles";

/** The tiles of the particle atlas: 5 × 5 tiles of `TILE` px, drawn in code. */
export const TILE_COUNT = 5;

const TILE = 128;

/** The tile of each particle image. */
export const TILES = {
  glow: 0,
  spark: 1,
  ember: 2,
  star: 3,
  smoke: 4,
  smokeB: 5,
  dust: 6,
  snow: 7,
  shard: 8,
  bubble: 9,
  drop: 10,
  leaf: 11,
  cross: 12,
  mote: 13,
  ring: 14,
  flake: 15,
  feather: 16,
  rune: 17,
} as const;

export type TileName = keyof typeof TILES;

type Paint = (context: CanvasRenderingContext2D, size: number) => void;

const radial = (
  context: CanvasRenderingContext2D,
  size: number,
  stops: readonly (readonly [number, string])[],
  radius = size / 2
) => {
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    radius
  );
  for (const [at, color] of stops) {
    gradient.addColorStop(at, color);
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
};

/** A soft puff from many overlapping blobs, so it is not a perfect circle. */
const puff =
  (seed: number, edge: number): Paint =>
  (context, size) => {
    for (let index = 0; index < 26; index += 1) {
      const angle = hash(seed, index, 0) * Math.PI * 2;
      const distance = hash(seed, index, 1) ** 1.5 * size * 0.24;
      const radius = size * (0.12 + hash(seed, index, 2) * 0.16);
      const x = size / 2 + Math.cos(angle) * distance;
      const y = size / 2 + Math.sin(angle) * distance;
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(255,255,255,${edge})`);
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, size, size);
    }
  };

const star =
  (points: number, inner: number): Paint =>
  (context, size) => {
    radial(context, size, [
      [0, "rgba(255,255,255,0.9)"],
      [0.25, "rgba(255,255,255,0.25)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    context.translate(size / 2, size / 2);
    context.beginPath();
    for (let index = 0; index < points * 2; index += 1) {
      const radius = index % 2 === 0 ? size * 0.48 : size * inner;
      const angle = (index / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    context.closePath();
    context.fillStyle = "rgba(255,255,255,0.95)";
    context.shadowColor = "white";
    context.shadowBlur = size * 0.06;
    context.fill();
  };

/** A feather: a quill and a soft vane with a few splits in it. */
const feather: Paint = (context, size) => {
  context.translate(size / 2, size / 2);
  context.rotate(-0.5);
  context.beginPath();
  context.moveTo(0, -size * 0.44);
  context.bezierCurveTo(
    size * 0.2,
    -size * 0.3,
    size * 0.18,
    size * 0.2,
    0,
    size * 0.36
  );
  context.bezierCurveTo(
    -size * 0.16,
    size * 0.2,
    -size * 0.2,
    -size * 0.3,
    0,
    -size * 0.44
  );
  const gradient = context.createLinearGradient(0, -size * 0.4, 0, size * 0.4);
  gradient.addColorStop(0, "rgba(255,255,255,0.95)");
  gradient.addColorStop(1, "rgba(255,255,255,0.55)");
  context.fillStyle = gradient;
  context.fill();
  context.globalCompositeOperation = "destination-out";
  context.lineWidth = size * 0.02;
  for (const [y, side] of [
    [-0.1, 1],
    [0.12, -1],
    [0.2, 1],
  ] as const) {
    context.beginPath();
    context.moveTo(0, size * y);
    context.lineTo(side * size * 0.2, size * (y - 0.08));
    context.stroke();
  }
  context.globalCompositeOperation = "source-over";
  context.strokeStyle = "rgba(255,255,255,1)";
  context.lineWidth = size * 0.022;
  context.beginPath();
  context.moveTo(0, -size * 0.44);
  context.lineTo(0, size * 0.46);
  context.stroke();
};

/** A glowing rune: a stave with a few strokes, on a soft glow. */
const rune: Paint = (context, size) => {
  radial(context, size, [
    [0, "rgba(255,255,255,0.35)"],
    [0.5, "rgba(255,255,255,0.08)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  context.translate(size / 2, size / 2);
  context.strokeStyle = "rgba(255,255,255,1)";
  context.lineCap = "round";
  context.lineWidth = size * 0.06;
  context.shadowColor = "white";
  context.shadowBlur = size * 0.08;
  context.beginPath();
  context.moveTo(0, -size * 0.32);
  context.lineTo(0, size * 0.32);
  context.moveTo(0, -size * 0.1);
  context.lineTo(size * 0.2, -size * 0.3);
  context.moveTo(0, size * 0.04);
  context.lineTo(-size * 0.2, -size * 0.14);
  context.moveTo(0, size * 0.18);
  context.lineTo(size * 0.18, size * 0.32);
  context.stroke();
};

const PAINT: Readonly<Record<TileName, Paint>> = {
  glow: (context, size) =>
    radial(context, size, [
      [0, "rgba(255,255,255,1)"],
      [0.2, "rgba(255,255,255,0.55)"],
      [0.5, "rgba(255,255,255,0.15)"],
      [1, "rgba(255,255,255,0)"],
    ]),
  spark: (context, size) =>
    radial(context, size, [
      [0, "rgba(255,255,255,1)"],
      [0.12, "rgba(255,255,255,0.95)"],
      [0.3, "rgba(255,255,255,0.25)"],
      [1, "rgba(255,255,255,0)"],
    ]),
  ember: (context, size) => {
    radial(context, size, [
      [0, "rgba(255,255,255,1)"],
      [0.18, "rgba(255,240,200,0.9)"],
      [0.45, "rgba(255,180,90,0.25)"],
      [1, "rgba(255,120,40,0)"],
    ]);
  },
  star: star(4, 0.06),
  smoke: puff(3, 0.22),
  smokeB: puff(11, 0.2),
  dust: puff(19, 0.16),
  snow: (context, size) =>
    radial(context, size, [
      [0, "rgba(255,255,255,1)"],
      [0.35, "rgba(255,255,255,0.8)"],
      [0.6, "rgba(255,255,255,0.15)"],
      [1, "rgba(255,255,255,0)"],
    ]),
  shard: (context, size) => {
    context.translate(size / 2, size / 2);
    context.beginPath();
    context.moveTo(0, -size * 0.46);
    context.lineTo(size * 0.16, 0);
    context.lineTo(0, size * 0.46);
    context.lineTo(-size * 0.16, 0);
    context.closePath();
    const gradient = context.createLinearGradient(
      -size * 0.2,
      -size * 0.4,
      size * 0.2,
      size * 0.4
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(1, "rgba(255,255,255,0.45)");
    context.fillStyle = gradient;
    context.fill();
    context.strokeStyle = "rgba(255,255,255,1)";
    context.lineWidth = size * 0.02;
    context.stroke();
  },
  bubble: (context, size) => {
    radial(context, size, [
      [0, "rgba(255,255,255,0.1)"],
      [0.62, "rgba(255,255,255,0.22)"],
      [0.78, "rgba(255,255,255,0.95)"],
      [0.86, "rgba(255,255,255,0.3)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    context.beginPath();
    context.arc(size * 0.38, size * 0.36, size * 0.08, 0, Math.PI * 2);
    context.fillStyle = "rgba(255,255,255,1)";
    context.fill();
  },
  drop: (context, size) => {
    context.translate(size / 2, size / 2);
    context.beginPath();
    context.moveTo(0, -size * 0.42);
    context.bezierCurveTo(
      size * 0.26,
      -size * 0.05,
      size * 0.28,
      size * 0.38,
      0,
      size * 0.38
    );
    context.bezierCurveTo(
      -size * 0.28,
      size * 0.38,
      -size * 0.26,
      -size * 0.05,
      0,
      -size * 0.42
    );
    const gradient = context.createRadialGradient(
      -size * 0.08,
      size * 0.08,
      0,
      0,
      size * 0.1,
      size * 0.36
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(1, "rgba(200,200,200,0.95)");
    context.fillStyle = gradient;
    context.fill();
  },
  leaf: (context, size) => {
    context.translate(size / 2, size / 2);
    context.rotate(0.6);
    context.beginPath();
    context.ellipse(0, 0, size * 0.18, size * 0.42, 0, 0, Math.PI * 2);
    context.fillStyle = "rgba(255,255,255,0.95)";
    context.fill();
    context.strokeStyle = "rgba(160,160,160,1)";
    context.lineWidth = size * 0.025;
    context.beginPath();
    context.moveTo(0, -size * 0.4);
    context.lineTo(0, size * 0.4);
    context.stroke();
  },
  cross: (context, size) => {
    radial(context, size, [
      [0, "rgba(255,255,255,0.5)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    context.fillStyle = "rgba(255,255,255,1)";
    context.shadowColor = "white";
    context.shadowBlur = size * 0.08;
    const arm = size * 0.13;
    context.fillRect(size / 2 - arm, size * 0.18, arm * 2, size * 0.64);
    context.fillRect(size * 0.18, size / 2 - arm, size * 0.64, arm * 2);
  },
  mote: star(4, 0.14),
  ring: (context, size) =>
    radial(context, size, [
      [0, "rgba(255,255,255,0)"],
      [0.7, "rgba(255,255,255,0)"],
      [0.82, "rgba(255,255,255,1)"],
      [0.94, "rgba(255,255,255,0)"],
      [1, "rgba(255,255,255,0)"],
    ]),
  feather,
  rune,
  flake: (context, size) => {
    context.translate(size / 2, size / 2);
    context.strokeStyle = "rgba(255,255,255,1)";
    context.lineCap = "round";
    context.lineWidth = size * 0.05;
    context.shadowColor = "white";
    context.shadowBlur = size * 0.05;
    for (let arm = 0; arm < 6; arm += 1) {
      context.save();
      context.rotate((arm * Math.PI) / 3);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(0, -size * 0.42);
      context.moveTo(0, -size * 0.24);
      context.lineTo(size * 0.1, -size * 0.34);
      context.moveTo(0, -size * 0.24);
      context.lineTo(-size * 0.1, -size * 0.34);
      context.stroke();
      context.restore();
    }
  },
};

let atlas: CanvasTexture | undefined;

/**
 * The particle atlas: white images, so each particle system gives the color.
 * It is drawn once, with no download.
 */
export const quarksAtlas = (): CanvasTexture => {
  if (atlas) {
    return atlas;
  }
  const canvas = document.createElement("canvas");
  canvas.width = TILE * TILE_COUNT;
  canvas.height = TILE * TILE_COUNT;
  const context = canvas.getContext("2d");
  if (context) {
    for (const [name, index] of Object.entries(TILES)) {
      context.save();
      context.translate(
        (index % TILE_COUNT) * TILE,
        Math.floor(index / TILE_COUNT) * TILE
      );
      context.beginPath();
      context.rect(0, 0, TILE, TILE);
      context.clip();
      // SAFETY: the keys of `TILES` are the keys of `PAINT`.
      PAINT[name as TileName](context, TILE);
      context.restore();
    }
  }
  atlas = new CanvasTexture(canvas);
  atlas.colorSpace = SRGBColorSpace;
  atlas.needsUpdate = true;
  return atlas;
};
