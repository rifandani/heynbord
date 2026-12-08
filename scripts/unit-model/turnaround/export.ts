/**
 * Adds a pending `turnaround.json` to the reference folder of one unit:
 *
 *   bun unit-model:turnaround:export shieldbearer
 *
 * The WebP files come from the Real-ESRGAN upscale of ADR-0022 and ADR-0023, not
 * from this script: a plain enlargement is not allowed. This script does not
 * change an existing record, so it keeps the words of the person who approves.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { TurnaroundUnit } from "./turnaround.ts";
import {
  pendingRecordOf,
  readRecord,
  REFERENCE_DIR,
  unitsOf,
} from "./turnaround.ts";

const exportUnit = (unit: TurnaroundUnit) => {
  const folder = path.join(REFERENCE_DIR, unit.name);
  mkdirSync(folder, { recursive: true });
  const record = path.join(folder, "turnaround.json");
  // The `wx` flag keeps an existing record: one call checks and creates it.
  try {
    writeFileSync(
      record,
      `${JSON.stringify(pendingRecordOf(unit), null, 2)}\n`,
      { flag: "wx" }
    );
  } catch (error) {
    // SAFETY: writeFileSync throws an ErrnoException with a string code.
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw error;
    }
  }
  console.log(
    `${unit.name}: approval ${readRecord(record)?.approval.status ?? "not valid"}`
  );
};

const names = Bun.argv.slice(2);
if (names.length === 0) {
  throw new Error("Give one or more Unit Model names.");
}
const units = unitsOf();
const unknown = names.filter(
  (name) => !units.some((unit) => unit.name === name)
);
if (unknown.length > 0) {
  throw new Error(`No Unit Model has the name: ${unknown.join(", ")}`);
}
for (const unit of units.filter((each) => names.includes(each.name))) {
  exportUnit(unit);
}
