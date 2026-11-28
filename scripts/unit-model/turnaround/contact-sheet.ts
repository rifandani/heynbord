/**
 * The contact sheet of a batch: one labeled row with every image of each
 * character, for the approval of the maintainer (ADR-0023).
 *
 * rtk bun scripts/unit-model/turnaround/contact-sheet.ts --out <file.webp> \
 *   shieldbearer cave-bear boss:baron-brassbelly
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

import {
  assetKeysOf,
  REFERENCE_DIR as BOSS_REFERENCE_DIR,
} from "../../boss-art/concepts.ts";
import { ROOT } from "../../creature-art/concepts.ts";
import type { TurnaroundRecord } from "./turnaround.ts";
import { readRecord, REFERENCE_DIR, VIEWS } from "./turnaround.ts";

/** One image of a row, from the repository root. */
export interface SheetTile {
  readonly label: string;
  readonly file: string;
  /** The file does not exist: the sheet shows an empty tile, so the gap is visible. */
  readonly missing?: true;
}

export interface SheetRow {
  readonly title: string;
  readonly tiles: readonly SheetTile[];
}

const relative = (directory: string) => path.relative(ROOT, directory);

const existsInRoot = (file: string) => existsSync(path.join(ROOT, file));

/** Marks a tile whose file does not exist, for example a Prop Sheet view that was not made. */
const markMissingOf =
  (exists: (file: string) => boolean) =>
  (tile: SheetTile): SheetTile =>
    exists(tile.file)
      ? tile
      : { label: `${tile.label} (missing)`, file: tile.file, missing: true };

/**
 * The card painting, the cutout, the views, the Prop Sheets and the mount of a
 * unit. `exists` tells if a file from the repository root exists.
 */
export const unitSheetRowOf = (
  record: TurnaroundRecord,
  exists: (file: string) => boolean = existsInRoot
): SheetRow => {
  const directory = relative(path.join(REFERENCE_DIR, record.id));
  const at = (file: string) => `${directory}/${file}`;
  const { mount } = record;
  return {
    title: `${record.id} (${record.approval.status})`,
    tiles: [
      { label: "card painting", file: record.source },
      { label: "cutout", file: at(record.cutout) },
      ...VIEWS.map((view) => ({ label: view, file: at(record.views[view]) })),
      ...record.propSheets.flatMap((sheet) =>
        Object.entries(sheet.views).map(([view, file]) => ({
          label: `${sheet.item}: ${view}`,
          file: at(file),
        }))
      ),
      ...(mount
        ? VIEWS.map((view) => ({
            label: `${mount.item}: ${view}`,
            file: at(mount.views[view]),
          }))
        : []),
    ].map(markMissingOf(exists)),
  };
};

/** The fields of a Boss review record that the contact sheet reads. */
export interface BossReview {
  readonly assets: Readonly<
    Record<string, { readonly export?: string } | undefined>
  >;
}

/** The exported file of each asset of a Boss in the folder `file`, in the order of `keys`. */
export const bossSheetRowOf = (
  file: string,
  review: BossReview,
  keys: readonly string[]
): SheetRow => ({
  title: `${file} (Boss)`,
  tiles: keys.map((key) => {
    const exported = review.assets[key]?.export;
    if (!exported) {
      throw new Error(`${file}: no exported ${key}`);
    }
    return { label: key, file: exported };
  }),
});

const BOSS_PREFIX = "boss:";

const rowOf = (name: string): SheetRow => {
  if (name.startsWith(BOSS_PREFIX)) {
    const file = name.slice(BOSS_PREFIX.length);
    // SAFETY: the record can be wrong, so the check below and `bossSheetRowOf`
    // give a clear error for a missing `assets` field or a missing asset.
    const review = JSON.parse(
      readFileSync(path.join(BOSS_REFERENCE_DIR, file, "review.json"), "utf-8")
    ) as Partial<BossReview>;
    if (!review.assets) {
      throw new Error(`${file}: no assets in review.json`);
    }
    return bossSheetRowOf(
      file,
      { assets: review.assets },
      assetKeysOf({ file })
    );
  }
  const record = readRecord(path.join(REFERENCE_DIR, name, "turnaround.json"));
  if (!record) {
    throw new Error(`${name}: no complete Turnaround record`);
  }
  return unitSheetRowOf(record);
};

const TILE = 320;
const LABEL = 32;
const TITLE = 44;
const BACKGROUND = "#1b1b1f";
const TILE_BACKGROUND = "#34343a";

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const textOf = (text: string, width: number, height: number, size: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="8" y="${Math.round(height * 0.7)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#f2f2f2">${escape(text)}</text></svg>`
  );

const emptyTileOf = () =>
  sharp({
    create: {
      width: TILE,
      height: TILE,
      channels: 3,
      background: TILE_BACKGROUND,
    },
  })
    .png()
    .toBuffer();

const tileOf = ({ file, missing }: SheetTile) =>
  missing
    ? emptyTileOf()
    : sharp(path.join(ROOT, file))
        .resize(TILE, TILE, { fit: "contain", background: TILE_BACKGROUND })
        .flatten({ background: TILE_BACKGROUND })
        .png()
        .toBuffer();

const writeSheet = async (rows: readonly SheetRow[], output: string) => {
  const columns = Math.max(...rows.map((row) => row.tiles.length));
  const rowHeight = TITLE + TILE + LABEL;
  const layers = await Promise.all(
    rows.flatMap((row, index) => {
      const top = index * rowHeight;
      return [
        Promise.resolve({
          input: textOf(row.title, columns * TILE, TITLE, 26),
          left: 0,
          top,
        }),
        ...row.tiles.flatMap((tile, column) => [
          tileOf(tile).then((input) => ({
            input,
            left: column * TILE,
            top: top + TITLE,
          })),
          Promise.resolve({
            input: textOf(tile.label, TILE, LABEL, 17),
            left: column * TILE,
            top: top + TITLE + TILE,
          }),
        ]),
      ];
    })
  );
  await sharp({
    create: {
      width: columns * TILE,
      height: rows.length * rowHeight,
      channels: 3,
      background: BACKGROUND,
    },
  })
    .composite(layers)
    .webp({ quality: 90 })
    .toFile(output);
};

const main = async () => {
  const args = process.argv.slice(2);
  const at = args.indexOf("--out");
  const output = at === -1 ? undefined : args[at + 1];
  const names = args.filter((_, index) => index !== at && index !== at + 1);
  if (!output || names.length === 0) {
    console.error(
      "Usage: contact-sheet.ts --out <file.webp> <unit>... [boss:<file>]..."
    );
    process.exitCode = 1;
    return;
  }
  await writeSheet(names.map(rowOf), path.resolve(output));
  console.log(
    `Wrote the contact sheet of ${names.length} characters to ${output}.`
  );
};

if (import.meta.main) {
  await main();
}
