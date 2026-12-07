import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

import type { LoadedView } from "../unit-model/turnaround/check.ts";
import {
  cutoutOf,
  cutoutProblemsOf,
  rasterOf,
  referenceAdmissionOf,
  sizeProblemsOf,
} from "../unit-model/turnaround/check.ts";
import type { PropView, View } from "../unit-model/turnaround/turnaround.ts";
import {
  mountFileOf,
  propFileOf,
  propViewsOf,
} from "../unit-model/turnaround/turnaround.ts";
import type { BossConcept } from "./concepts.ts";
import {
  assetKeysOf,
  readBosses,
  REFERENCE_DIR,
  ROOT,
  turnaroundOf,
  VIEWS,
} from "./concepts.ts";

/** A Boss Illustration keeps its card size. ADR-0023 changes only the views. */
const ILLUSTRATION_SIZE = { width: 600, height: 800 } as const;

interface Asset {
  readonly status: string;
  readonly approval?: string;
  readonly source: string;
  readonly sha256: string;
  readonly export?: string;
  readonly exportSha256?: string;
  readonly prompt?: string;
  readonly promptSha256?: string;
  readonly illustrationSha256?: string | null;
  readonly visualReview?: { readonly status?: string };
}

const full = (file: string | undefined) => (file ? path.join(ROOT, file) : "");

const sizeOf = async (file: string | undefined) => {
  if (!file || !existsSync(full(file))) {
    return;
  }
  const { width = 0, height = 0 } = await sharp(full(file)).metadata();
  return { width, height };
};

/** The problems of the Boss Illustration, and of a portrait Turnaround and Illustration Cutout from before ADR-0023. */
const portraitProblemsOf = async (
  key: string,
  asset: Asset
): Promise<readonly { readonly code: string; readonly detail: string }[]> => {
  if (key === "cutout") {
    const source = sharp(full(asset.source));
    const { hasAlpha = false } = await source.metadata();
    const { isOpaque } = await source.stats();
    return cutoutProblemsOf({ hasAlpha, isOpaque });
  }
  const size = await sizeOf(asset.export);
  if (!size) {
    return [{ code: "missing", detail: `No ${key} export.` }];
  }
  // A portrait view has the size of the Boss Illustration.
  return sizeProblemsOf(size, ILLUSTRATION_SIZE);
};

const loadedOf = async (asset: Asset | undefined) =>
  asset?.status === "generated" && existsSync(full(asset.export))
    ? await rasterOf(full(asset.export))
    : undefined;

const presentOf = <Key, Value>(
  entries: readonly (readonly [Key, Value | undefined])[]
): ReadonlyMap<Key, Value> =>
  new Map(
    entries.flatMap(([key, value]) =>
      value === undefined ? [] : [[key, value] as const]
    )
  );

/**
 * The image problems of an ADR-0023 Boss: the same admission as a Unit
 * Turnaround, with the Boss Illustration as the palette reference.
 */
const referenceProblemsOf = async (
  boss: BossConcept,
  assets: Readonly<Record<string, Asset | undefined>>
) => {
  const turnaround = turnaroundOf(boss);
  const heldItems = turnaround?.heldItems ?? [];
  const views = presentOf<View, LoadedView>(
    await Promise.all(
      VIEWS.map(async (view) => [view, await loadedOf(assets[view])] as const)
    )
  );
  const propSheets = new Map(
    await Promise.all(
      heldItems.map(
        async (held) =>
          [
            held.item,
            presentOf<PropView, LoadedView>(
              await Promise.all(
                propViewsOf(held).map(
                  async (view) =>
                    [
                      view,
                      await loadedOf(assets[propFileOf(held.item, view)]),
                    ] as const
                )
              )
            ),
          ] as const
      )
    )
  );
  const mount = turnaround?.mount
    ? presentOf<View, LoadedView>(
        await Promise.all(
          VIEWS.map(
            async (view) =>
              [view, await loadedOf(assets[mountFileOf(view)])] as const
          )
        )
      )
    : undefined;
  const cutout = assets.cutout?.export
    ? await cutoutOf(full(assets.cutout.export))
    : undefined;
  const painting = await rasterOf(full(assets.illustration?.source));
  return referenceAdmissionOf({
    views,
    propSheets: heldItems.map((held) => ({
      item: held.item,
      views: propViewsOf(held),
    })),
    loadedPropSheets: propSheets,
    cutout,
    mounted: turnaround?.mount !== undefined,
    mount,
    painting: painting.image,
    maxOffPalette: turnaround?.palette?.max,
    maxPropOffPalette: turnaround?.palette?.propMax ?? turnaround?.palette?.max,
  }).problems;
};

const failures: string[] = [];
const report = await Promise.all(
  readBosses().map(async (boss) => {
    const record = JSON.parse(
      readFileSync(path.join(REFERENCE_DIR, boss.file, "review.json"), "utf-8")
    );
    const keys = assetKeysOf(boss);
    const adr0023 = turnaroundOf(boss) !== undefined;
    const assets = await Promise.all(
      keys.map(async (key) => {
        const asset: Asset | undefined = record.assets[key];
        const label = `${boss.file}/${key}`;
        if (asset?.status !== "generated") {
          failures.push(`${label}: ${asset?.status ?? "not-generated"}`);
          return { key, status: asset?.status ?? "not-generated" };
        }
        for (const [file, hash] of [
          [asset.source, asset.sha256],
          [asset.export, asset.exportSha256],
          [asset.prompt, asset.promptSha256],
        ]) {
          if (
            !file ||
            !existsSync(full(file)) ||
            createHash("sha256")
              .update(readFileSync(full(file)))
              .digest("hex") !== hash
          ) {
            failures.push(`${label}: missing or stale file ${file}`);
          }
        }
        const metadata = await sharp(full(asset.source)).metadata();
        if (metadata.format !== "png") {
          failures.push(`${label}: source is not PNG`);
        }
        if (key === "illustration" || !adr0023) {
          for (const { code, detail } of await portraitProblemsOf(key, asset)) {
            failures.push(`${label}: ${code}: ${detail}`);
          }
        }
        if (
          key !== "illustration" &&
          asset.illustrationSha256 !== record.assets.illustration.sha256
        ) {
          failures.push(`${label}: stale main reference`);
        }
        return {
          key,
          status: "generated",
          source: asset.source,
          sha256: asset.sha256,
          approval: asset.approval,
          visualReview: asset.visualReview?.status ?? "not-reviewed",
        };
      })
    );
    if (adr0023) {
      for (const { view, code, detail } of await referenceProblemsOf(
        boss,
        record.assets
      )) {
        failures.push(
          `${boss.file}/${view ?? "turnaround"}: ${code}: ${detail}`
        );
      }
    }
    return { id: boss.id, role: boss.role, assets };
  })
);
const expectedAssets = report.reduce(
  (sum, { assets }) => sum + assets.length,
  0
);
const manifest = JSON.parse(
  readFileSync(
    path.join(ROOT, "apps/web/src/features/battle/boss-art.manifest.json"),
    "utf-8"
  )
);
await Promise.all(
  readBosses().flatMap((boss) =>
    [
      ["illustration", 600, 800],
      ["portrait", 128, 128],
    ].map(async ([kind, width, height]) => {
      const files = manifest[boss.id];
      const file = path.join(
        ROOT,
        `apps/web/public${files?.[kind] ?? "/missing"}`
      );
      if (!existsSync(file)) {
        failures.push(`${boss.id}: missing public ${kind}`);
        return;
      }
      const metadata = await sharp(file).metadata();
      if (metadata.width !== width || metadata.height !== height) {
        failures.push(`${boss.id}: wrong public ${kind} size`);
      }
    })
  )
);
const result = { bosses: report.length, expectedAssets, failures, report };
writeFileSync(
  path.join(REFERENCE_DIR, "validation.json"),
  `${JSON.stringify(result, null, 2)}\n`
);
if (failures.length > 0) {
  throw new Error(failures.join("\n"));
}
console.log(
  `All ${expectedAssets} Boss assets and 24 public images pass file, hash, dimensions, alpha and source-reference checks. Visual review and human approval remain separate.`
);
