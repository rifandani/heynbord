import { lazy, Suspense, useState } from "react";

import { Label } from "@/core/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSection,
  SelectTrigger,
} from "@/core/components/ui/select";

import { useInBrowser } from "../use-in-browser";
import { Variant } from "../variant";
import type { FxLabChoice } from "./fx-lab-shows";
import { ALL_SHOWS, FX_LAB_GROUPS, isFxLabChoice } from "./fx-lab-shows";

// The stage has Three.js and the whole effect layer: it loads in its own
// chunk, only in the browser, and only when the catalog renders this entry.
const FxLabStage = lazy(() => import("./fx-lab"));

const ZOOMS = [
  { id: "1", name: "1×" },
  { id: "1.5", name: "1.5×" },
  { id: "2", name: "2×" },
  { id: "3", name: "3×" },
] as const;

type Zoom = (typeof ZOOMS)[number]["id"];

const isZoom = (key: unknown): key is Zoom =>
  ZOOMS.some((zoom) => zoom.id === key);

/**
 * The Battle FX lab: dummies with every Status loop, two Field Effects, and
 * the attacks, bursts and Skill Card casts on the middle Lane. The default
 * plays every effect in turn. Pick one effect to play it on a loop.
 */
export const FxLabShowcase = () => {
  const [choice, setChoice] = useState<FxLabChoice>(ALL_SHOWS);
  const [zoom, setZoom] = useState<Zoom>("1");
  const mounted = useInBrowser();

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <Select
          className="w-80"
          selectedKey={choice}
          onSelectionChange={(key) => {
            if (isFxLabChoice(key)) {
              setChoice(key);
            }
          }}
        >
          <Label>Effect</Label>
          <SelectTrigger />
          <SelectContent>
            {FX_LAB_GROUPS.map((group) => (
              <SelectSection
                key={group.name}
                id={group.name}
                title={group.name}
                items={group.options}
              >
                {(option) => (
                  <SelectItem id={option.id}>{option.name}</SelectItem>
                )}
              </SelectSection>
            ))}
          </SelectContent>
        </Select>
        <Select
          className="w-28"
          selectedKey={zoom}
          onSelectionChange={(key) => {
            if (isZoom(key)) {
              setZoom(key);
            }
          }}
        >
          <Label>Zoom</Label>
          <SelectTrigger />
          <SelectContent items={ZOOMS}>
            {(item) => <SelectItem>{item.name}</SelectItem>}
          </SelectContent>
        </Select>
      </div>
      <Variant label="Battle FX" className="w-full">
        <div className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-lg bg-black">
          {mounted ? (
            <Suspense fallback={null}>
              <FxLabStage key={choice} choice={choice} zoom={Number(zoom)} />
            </Suspense>
          ) : null}
        </div>
      </Variant>
    </div>
  );
};
