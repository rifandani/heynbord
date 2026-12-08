/**
 * The reference admission gate: is this Turnaround a good target for a Unit
 * Model?
 *
 *   bun unit-model:turnaround:check
 *   bun unit-model:turnaround:check warden-saelith
 *
 * It checks each folder in `apps/web/art/units/reference/`. A unit with no
 * folder passes until its Migration issue. The gate writes `admission.json` in
 * each folder, with no timestamp, so that the same input gives the same file.
 *
 * A mounted unit has a second Turnaround for its mount, with the same 5 views.
 *
 * A pixel check cannot find a prop. The person who approves lists the props, and
 * the gate checks that list against the Props row of the card. A mount can also
 * be in the Subject row, because a card can name its mount only there.
 */
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { ROOT } from "../../creature-art/concepts.ts";
import type {
  PropSheet,
  PropView,
  TurnaroundRecord,
  TurnaroundUnit,
  View,
} from "./turnaround.ts";
import {
  CUTOUT_FILE,
  mountOf,
  paletteLimitOf,
  propsRowOf,
  readRecord,
  REFERENCE_DIR,
  sourceOf,
  subjectRowOf,
  unitsOf,
  VIEW_SIZE,
  VIEWS,
} from "./turnaround.ts";

/** RGB pixels, 3 bytes each, row by row. */
export interface Raster {
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

export interface LoadedView {
  readonly image: Raster;
  readonly size: Size;
}

/** What the gate reads from an Illustration Cutout file. */
export interface CutoutFile {
  readonly size: Size;
  readonly hasAlpha: boolean;
  readonly isOpaque: boolean;
}

type ProblemCode =
  | "alpha"
  | "approval"
  | "background"
  | "fill"
  | "missing"
  | "palette"
  | "props"
  | "record"
  | "size";

interface Problem {
  /** A Turnaround view, a Prop Sheet view such as `short sword side`, or `cutout`. */
  readonly view?: string;
  readonly code: ProblemCode;
  readonly detail: string;
}

interface ViewMeasure {
  /** The share of the image edge that shows the background. */
  readonly backgroundEdge: number;
  /** The share of the figure with a color that the card painting does not have. */
  readonly offPalette: number;
  /** The figure size in the frame, on its longer axis. */
  readonly fill: number;
}

interface Admission {
  readonly id: string;
  readonly passed: boolean;
  readonly problems: readonly Problem[];
  readonly measures: Readonly<Record<string, ViewMeasure>>;
}

/** The size that the gate measures. It is enough for colors and it stays fast. */
const MEASURE_SIZE = { width: 200, height: 200 } as const;

/** A pixel further than this delta-E from the background is part of the figure. */
const FOREGROUND_DELTA = 12;
/** A flat background shows on most of the image edge. A wide figure hides some. */
const MIN_BACKGROUND_EDGE = 0.7;
/** A color nearer than this delta-E to the painting is in its palette. */
const PALETTE_DELTA = 8;
/**
 * Shade on a side that the painting does not show can leave its palette.
 * Calibrated on the 3 pilot Turnarounds on 2026-11-06: their own views are at
 * 0.108 or less. Warden Saelith against the other 2 cards is at 0.355 or more.
 */
const MAX_OFF_PALETTE = 0.12;
/** A color with less than this share of the painting is noise. */
const MIN_PALETTE_SHARE = 0.001;
/** The size of one color cell of the palette, in delta-E. */
const PALETTE_CELL = 6;
const MIN_FILL = 0.7;
/** The edge of the image, as a share of its short side. */
const EDGE_SHARE = 0.06;
/** A row or a column with less figure than this is noise. */
const MIN_LINE_SHARE = 0.01;

type Lab = readonly [number, number, number];

const linear = (channel: number): number => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const pivot = (value: number): number =>
  value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;

/** sRGB to CIE Lab, with the D65 white point. */
const labOf = (red: number, green: number, blue: number): Lab => {
  const r = linear(red);
  const g = linear(green);
  const b = linear(blue);
  const x = pivot((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = pivot(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = pivot((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

const deltaE = (one: Lab, other: Lab): number =>
  Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]);

const labsOf = (image: Raster): readonly Lab[] => {
  const labs: Lab[] = [];
  for (let index = 0; index < image.width * image.height; index += 1) {
    labs.push(
      labOf(
        image.data[index * 3] ?? 0,
        image.data[index * 3 + 1] ?? 0,
        image.data[index * 3 + 2] ?? 0
      )
    );
  }
  return labs;
};

const meanOf = (labs: readonly Lab[]): Lab => {
  const total = labs.reduce<[number, number, number]>(
    (sum, lab) => [sum[0] + lab[0], sum[1] + lab[1], sum[2] + lab[2]],
    [0, 0, 0]
  );
  const count = Math.max(labs.length, 1);
  return [total[0] / count, total[1] / count, total[2] / count];
};

const isEdge = (image: Size, band: number, x: number, y: number): boolean =>
  x < band || y < band || x >= image.width - band || y >= image.height - band;

/** The Lab colors of the image edge, and the mean of its 4 corners. */
const edgeOf = (image: Raster, labs: readonly Lab[]) => {
  const band = Math.max(
    1,
    Math.round(Math.min(image.width, image.height) * EDGE_SHARE)
  );
  const edge: Lab[] = [];
  const corners: Lab[] = [];
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const lab = labs[y * image.width + x];
      if (lab && isEdge(image, band, x, y)) {
        edge.push(lab);
        const insideX = x < band || x >= image.width - band;
        const insideY = y < band || y >= image.height - band;
        if (insideX && insideY) {
          corners.push(lab);
        }
      }
    }
  }
  return { edge, background: meanOf(corners) };
};

/** The colors of a card painting, with no colors of its painted background. */
const paletteOf = (image: Raster): readonly Lab[] => {
  const labs = labsOf(image);
  const { background } = edgeOf(image, labs);
  const figure = labs.filter(
    (lab) => deltaE(lab, background) > FOREGROUND_DELTA
  );
  const cells = new Map<string, Lab[]>();
  for (const lab of figure) {
    const key = lab.map((part) => Math.round(part / PALETTE_CELL)).join(",");
    const cell = cells.get(key);
    if (cell) {
      cell.push(lab);
    } else {
      cells.set(key, [lab]);
    }
  }
  return [...cells.values()]
    .filter((cell) => cell.length >= figure.length * MIN_PALETTE_SHARE)
    .map(meanOf);
};

const offPaletteOf = (
  figure: readonly Lab[],
  palette: readonly Lab[]
): number => {
  if (figure.length === 0) {
    return 1;
  }
  const outside = figure.filter(
    (lab) => !palette.some((color) => deltaE(lab, color) <= PALETTE_DELTA)
  );
  return outside.length / figure.length;
};

/** The first to the last line with more figure than noise. */
const spanOf = (lines: readonly number[], length: number): number => {
  const used = lines.flatMap((count, index) =>
    count >= length * MIN_LINE_SHARE ? [index] : []
  );
  const [first = 0] = used;
  return used.length === 0 ? 0 : (used.at(-1) ?? 0) - first + 1;
};

/** The figure size in the frame, on its longer axis. Noise does not count. */
const fillOf = (image: Raster, mask: readonly boolean[]): number => {
  const rows = Array.from({ length: image.height }, () => 0);
  const columns = Array.from({ length: image.width }, () => 0);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (mask[y * image.width + x]) {
        rows[y] = (rows[y] ?? 0) + 1;
        columns[x] = (columns[x] ?? 0) + 1;
      }
    }
  }
  return Math.max(
    spanOf(rows, image.width) / image.height,
    spanOf(columns, image.height) / image.width
  );
};

const round = (value: number): number => Math.round(value * 1000) / 1000;

const measureOf = (image: Raster, palette: readonly Lab[]): ViewMeasure => {
  const labs = labsOf(image);
  const { edge, background } = edgeOf(image, labs);
  const mask = labs.map((lab) => deltaE(lab, background) > FOREGROUND_DELTA);
  const onBackground = edge.filter(
    (lab) => deltaE(lab, background) <= FOREGROUND_DELTA
  );
  return {
    backgroundEdge: round(onBackground.length / edge.length),
    offPalette: round(
      offPaletteOf(
        labs.filter((_, index) => mask[index]),
        palette
      )
    ),
    fill: round(fillOf(image, mask)),
  };
};

/** A detail sheet and a Prop Sheet do not show one full figure, so they have no fill check. */
const viewProblems = (
  view: string,
  measure: ViewMeasure,
  {
    fill,
    maxOffPalette,
  }: { readonly fill: boolean; readonly maxOffPalette: number }
): readonly Problem[] => [
  ...(measure.backgroundEdge < MIN_BACKGROUND_EDGE
    ? [
        {
          view,
          code: "background" as const,
          detail: `${measure.backgroundEdge} of the edge shows a flat background. Minimum: ${MIN_BACKGROUND_EDGE}.`,
        },
      ]
    : []),
  ...(measure.offPalette > maxOffPalette
    ? [
        {
          view,
          code: "palette" as const,
          detail: `${measure.offPalette} of the figure is outside the card painting. Maximum: ${maxOffPalette}.`,
        },
      ]
    : []),
  ...(fill && measure.fill < MIN_FILL
    ? [
        {
          view,
          code: "fill" as const,
          detail: `The figure fills ${measure.fill} of the frame. Minimum: ${MIN_FILL}.`,
        },
      ]
    : []),
];

/** An image of a size other than the required size is a problem. */
export const sizeProblemsOf = (
  size: Size,
  required: Size
): readonly Problem[] =>
  size.width === required.width && size.height === required.height
    ? []
    : [
        {
          code: "size",
          detail: `${size.width} × ${size.height}. Required: ${required.width} × ${required.height}.`,
        },
      ];

/**
 * The problems of one view file that the gate finds before it measures pixels:
 * no file, or a file of the wrong size. The boss art checker uses this rule
 * too, so that a change to the views applies to Units and Bosses.
 */
export const viewFileProblemsOf = (
  view: string,
  loaded: { readonly size: Size } | undefined
): readonly Problem[] => {
  if (!loaded) {
    return [{ view, code: "missing", detail: `No ${view} view.` }];
  }
  return sizeProblemsOf(loaded.size, VIEW_SIZE).map((problem) => ({
    view,
    ...problem,
  }));
};

/** An Illustration Cutout must show the figure on transparent pixels. */
export const cutoutProblemsOf = ({
  hasAlpha,
  isOpaque,
}: {
  readonly hasAlpha: boolean;
  readonly isOpaque: boolean;
}): readonly Problem[] =>
  hasAlpha && !isOpaque
    ? []
    : [
        {
          code: "alpha",
          detail: "The Illustration Cutout has no transparent pixels.",
        },
      ];

/** The problems of an Illustration Cutout file: missing, wrong size or opaque. */
const cutoutFileProblemsOf = (cutout: CutoutFile | undefined): Problem[] => {
  if (!cutout) {
    return [
      { view: "cutout", code: "missing", detail: "No Illustration Cutout." },
    ];
  }
  return [
    ...sizeProblemsOf(cutout.size, VIEW_SIZE),
    ...cutoutProblemsOf(cutout),
  ].map((problem) => ({ view: "cutout", ...problem }));
};

/** True when no row of the card names the prop, with no regard to capital letters. */
const notIn =
  (...rows: readonly string[]) =>
  (prop: string) =>
    !rows.some((row) => row.toLowerCase().includes(prop.trim().toLowerCase()));

/** The rows of the card that can name a prop or a mount. */
interface CardRows {
  readonly propsRow: string;
  /** Only a mount can come from the Subject row. */
  readonly subjectRow: string;
}

const recordProblems = (
  id: string,
  record: TurnaroundRecord | undefined,
  { propsRow, subjectRow }: CardRows
): readonly Problem[] => {
  if (record?.id !== id) {
    return [
      {
        code: "record",
        detail: `turnaround.json of ${id} is missing, not valid or names another unit.`,
      },
    ];
  }
  const { status, by, date } = record.approval;
  const unknown = [
    ...[...record.props, ...record.propSheets.map(({ item }) => item)].filter(
      notIn(propsRow)
    ),
    ...(record.mount ? [record.mount.item] : []).filter(
      notIn(propsRow, subjectRow)
    ),
  ];
  return [
    ...(status === "approved" && by !== "" && date !== ""
      ? []
      : [
          {
            code: "approval" as const,
            detail: `The approval is ${status}, by "${by}", on "${date}". A person must approve.`,
          },
        ]),
    ...(record.props.length === 0
      ? [
          {
            code: "props" as const,
            detail: "The person who approves must list the props.",
          },
        ]
      : []),
    ...(unknown.length > 0
      ? [
          {
            code: "props" as const,
            detail: `Not in the Props row of the card: ${unknown.join(", ")}.`,
          },
        ]
      : []),
  ];
};

const PROP_VIEW_ORDER: readonly PropView[] = ["front", "side", "back", "top"];

/** The views that a Prop Sheet record names: its stance gave them when the record was made. */
const propViewsOfRecord = (sheet: PropSheet): readonly PropView[] =>
  PROP_VIEW_ORDER.filter((view) => sheet.views[view] !== undefined);

/**
 * The problems of the reference images of one character: the views, the Prop
 * Sheets, the mount Turnaround and the Illustration Cutout. It reads no record,
 * so that the Boss art checker uses the same rule (ADR-0023).
 */
export const referenceAdmissionOf = ({
  views,
  propSheets,
  loadedPropSheets,
  cutout,
  mounted,
  mount,
  painting,
  maxOffPalette = MAX_OFF_PALETTE,
  maxPropOffPalette = maxOffPalette,
}: {
  readonly views: ReadonlyMap<View, LoadedView>;
  /** Each held item and the views that its Prop Sheet must have. */
  readonly propSheets: readonly {
    readonly item: string;
    readonly views: readonly PropView[];
  }[];
  /** The loaded views of each Prop Sheet, by its item name. */
  readonly loadedPropSheets: ReadonlyMap<
    string,
    ReadonlyMap<PropView, LoadedView>
  >;
  readonly cutout: CutoutFile | undefined;
  /** True when the character has a mount (ADR-0023). */
  readonly mounted: boolean;
  /** The loaded views of the mount Turnaround, or `undefined` when no record names one. */
  readonly mount: ReadonlyMap<View, LoadedView> | undefined;
  /** The card painting or the Boss Illustration: the palette reference. */
  readonly painting: Raster;
  /**
   * The palette limit. A Boss Illustration in a strong colored light needs a
   * higher limit than a card painting, with its calibration in the Boss table.
   */
  readonly maxOffPalette?: number | undefined;
  /**
   * The palette limit of the Prop Sheets, if it is not the limit of the views.
   * A small held item in a strong colored light gives the painting few of its
   * true colors.
   */
  readonly maxPropOffPalette?: number | undefined;
}) => {
  const palette = paletteOf(painting);
  const measures: Record<string, ViewMeasure> = {};
  const problems: Problem[] = [];
  const check = (
    label: string,
    loaded: LoadedView | undefined,
    options: { readonly fill: boolean; readonly maxOffPalette: number }
  ) => {
    const fileProblems = viewFileProblemsOf(label, loaded);
    if (!loaded || fileProblems.length > 0) {
      problems.push(...fileProblems);
      return;
    }
    const measure = measureOf(loaded.image, palette);
    measures[label] = measure;
    problems.push(...viewProblems(label, measure, options));
  };
  for (const view of VIEWS) {
    check(view, views.get(view), {
      fill: view !== "details",
      maxOffPalette,
    });
  }
  for (const { item, views: sheetViews } of propSheets) {
    for (const view of sheetViews) {
      check(`${item} ${view}`, loadedPropSheets.get(item)?.get(view), {
        fill: false,
        maxOffPalette: maxPropOffPalette,
      });
    }
  }
  if (mount) {
    for (const view of VIEWS) {
      check(`mount ${view}`, mount.get(view), {
        fill: view !== "details",
        maxOffPalette,
      });
    }
  } else if (mounted) {
    problems.push({
      view: "mount",
      code: "missing",
      detail: "No mount Turnaround. A mounted unit needs one.",
    });
  }
  problems.push(...cutoutFileProblemsOf(cutout));
  return { problems, measures };
};

/** All failures of one Turnaround. It reads no file, so that a test can use it. */
export const admissionOf = ({
  id,
  record,
  views,
  propSheets,
  cutout,
  mounted,
  mount,
  painting,
  propsRow,
  subjectRow,
  maxOffPalette,
  maxPropOffPalette,
}: {
  readonly id: string;
  readonly record: TurnaroundRecord | undefined;
  readonly views: ReadonlyMap<View, LoadedView>;
  /** The loaded views of each Prop Sheet, by the item name of the record. */
  readonly propSheets: ReadonlyMap<string, ReadonlyMap<PropView, LoadedView>>;
  readonly cutout: CutoutFile | undefined;
  /** True when the unit table gives the unit a mount (ADR-0023). */
  readonly mounted: boolean;
  /** The loaded views of the mount Turnaround. */
  readonly mount: ReadonlyMap<View, LoadedView>;
  readonly painting: Raster;
  readonly propsRow: string;
  /** The Subject row of the card. Only a mount can come from it. */
  readonly subjectRow: string;
  /** The palette limit of a unit whose card painting has a strong colored light. */
  readonly maxOffPalette?: number | undefined;
  /** The palette limit of its Prop Sheets, if it is not the limit of the views. */
  readonly maxPropOffPalette?: number | undefined;
}): Admission => {
  const images = referenceAdmissionOf({
    views,
    propSheets: (record?.propSheets ?? []).map((sheet) => ({
      item: sheet.item,
      views: propViewsOfRecord(sheet),
    })),
    loadedPropSheets: propSheets,
    cutout,
    mounted,
    mount: record?.mount ? mount : undefined,
    painting,
    maxOffPalette,
    maxPropOffPalette,
  });
  const problems = [
    ...images.problems,
    ...recordProblems(id, record, { propsRow, subjectRow }),
  ];
  return {
    id,
    passed: problems.length === 0,
    problems,
    measures: images.measures,
  };
};

/** Reads one view file at the measure size. The Boss art checker uses it too. */
export const rasterOf = async (file: string): Promise<LoadedView> => {
  const { width = 0, height = 0 } = await sharp(file).metadata();
  const { data, info } = await sharp(file)
    .removeAlpha()
    .resize({ ...MEASURE_SIZE, fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    image: { data, width: info.width, height: info.height },
    size: { width, height },
  };
};

const propSheetOf = async (
  folder: string,
  sheet: PropSheet
): Promise<ReadonlyMap<PropView, LoadedView>> => {
  const loaded = await Promise.all(
    propViewsOfRecord(sheet).map(async (view) => {
      const file = path.join(folder, sheet.views[view] ?? "");
      return existsSync(file) ? ([view, await rasterOf(file)] as const) : null;
    })
  );
  return new Map(loaded.filter((entry) => entry !== null));
};

/** Reads what the gate needs from an Illustration Cutout file. */
export const cutoutOf = async (
  file: string
): Promise<CutoutFile | undefined> => {
  if (!existsSync(file)) {
    return;
  }
  const {
    width = 0,
    height = 0,
    hasAlpha = false,
  } = await sharp(file).metadata();
  const { isOpaque } = await sharp(file).stats();
  return { size: { width, height }, hasAlpha, isOpaque };
};

const admit = async (unit: TurnaroundUnit): Promise<Admission> => {
  const folder = path.join(REFERENCE_DIR, unit.name);
  const record = readRecord(path.join(folder, "turnaround.json"));
  const loaded = await Promise.all(
    VIEWS.map(async (view) => {
      const file = path.join(folder, record?.views[view] ?? `${view}.webp`);
      return existsSync(file) ? ([view, await rasterOf(file)] as const) : null;
    })
  );
  const views = new Map(loaded.filter((entry) => entry !== null));
  const propSheets = new Map(
    await Promise.all(
      (record?.propSheets ?? []).map(
        async (sheet) => [sheet.item, await propSheetOf(folder, sheet)] as const
      )
    )
  );
  const mountLoaded = await Promise.all(
    VIEWS.map(async (view) => {
      const name = record?.mount?.views[view];
      const file = name ? path.join(folder, name) : undefined;
      return file && existsSync(file)
        ? ([view, await rasterOf(file)] as const)
        : null;
    })
  );
  const mount = new Map(mountLoaded.filter((entry) => entry !== null));
  const cutout = await cutoutOf(
    path.join(folder, record?.cutout ?? CUTOUT_FILE)
  );
  const painting = await rasterOf(path.join(ROOT, sourceOf(unit)));
  const limit = paletteLimitOf(unit);
  const admission = admissionOf({
    id: unit.name,
    record,
    views,
    propSheets,
    cutout,
    mounted: mountOf(unit) !== undefined,
    mount,
    painting: painting.image,
    propsRow: propsRowOf(unit),
    subjectRow: subjectRowOf(unit),
    maxOffPalette: limit?.max,
    maxPropOffPalette: limit?.propMax,
  });
  writeFileSync(
    path.join(folder, "admission.json"),
    `${JSON.stringify(admission, null, 2)}\n`
  );
  return admission;
};

const main = async () => {
  const units = unitsOf();
  const asked = Bun.argv.slice(2);
  const names =
    asked.length > 0
      ? asked
      : existsSync(REFERENCE_DIR)
        ? readdirSync(REFERENCE_DIR, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name)
        : [];
  if (names.length === 0) {
    console.log("No Turnaround to check.");
    return;
  }
  const unknown = names.filter(
    (name) => !units.some((unit) => unit.name === name)
  );
  const admissions = await Promise.all(
    units.filter((unit) => names.includes(unit.name)).map(admit)
  );
  for (const name of unknown) {
    console.error(`${name}: FAIL no Unit Model has this name`);
  }
  for (const { id, passed, problems } of admissions) {
    console.log(`${id}: ${passed ? "PASS" : "FAIL"}`);
    for (const { view, code, detail } of problems) {
      console.log(`  ${view ? `${view} ` : ""}${code}: ${detail}`);
    }
  }
  if (unknown.length > 0 || admissions.some(({ passed }) => !passed)) {
    process.exitCode = 1;
  }
};

if (import.meta.main) {
  await main();
}
