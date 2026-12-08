import type { RaceId } from "@workspace/rules";
import { creaturePower, getCard, TOKENS, tokenPower } from "@workspace/rules";
import type { Key } from "react";
import { lazy, Suspense, useState } from "react";

import { Label } from "@/core/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/core/components/ui/select";
import { Switch, SwitchField } from "@/core/components/ui/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/core/components/ui/toggle-group";
import { BattlePainting } from "@/features/battle/components/battle-painting";
import { REVIEW_CANVAS } from "@/features/battle/scene/review-camera";
import type { UnitClipName } from "@/features/battle/scene/unit-clips";
import { UNIT_CLIP_NAMES } from "@/features/battle/scene/unit-clips";
import {
  unitModelCardNamed,
  unitModelCards,
} from "@/features/battle/scene/unit-models";

import { useInBrowser } from "../use-in-browser";
import { Variant } from "../variant";

// The stage has Three.js: it loads in its own chunk, and only in the browser.
const UnitModelStage = lazy(() => import("./unit-model-stage"));

const UnitModelReviewStage = lazy(async () => {
  const stage = await import("./unit-model-stage");
  return { default: stage.UnitModelReviewStage };
});

const isClipName = (key: Key | undefined): key is UnitClipName =>
  UNIT_CLIP_NAMES.some((clip) => clip === key);

/** The Races in the order of the dropdown: Human first. */
const RACE_ORDER: readonly RaceId[] = [
  "human",
  "elf",
  "undead",
  "orc",
  "goblin",
  "feral",
];

/** The Race and the Power Points of a card or a Token, at its Base Rank. */
const raceAndPower = (id: string) => {
  const token = Object.values(TOKENS).find((candidate) => candidate.id === id);
  if (token) {
    return {
      race: token.race,
      power: tokenPower(token, "common"),
    };
  }
  const card = getCard(id);
  if (card.kind !== "creature") {
    throw new Error(`A Unit Model is for a Creature Card or a Token: ${id}`);
  }
  return { race: card.race, power: creaturePower(card) };
};

/** By Race, then from the highest Power Points to the lowest. */
const sortedCards = (ids: readonly string[]): string[] =>
  ids
    .map((id) => ({ id, ...raceAndPower(id) }))
    .toSorted(
      (a, b) =>
        RACE_ORDER.indexOf(a.race) - RACE_ORDER.indexOf(b.race) ||
        b.power - a.power
    )
    .map(({ id }) => id);

const MODEL_CARDS = sortedCards(unitModelCards());

const MODEL_CARD_ITEMS = MODEL_CARDS.map((id) => ({ id }));

const isModelCard = (key: Key | null | undefined): key is string =>
  MODEL_CARDS.some((id) => id === key);

/** The largest z-index: the dev tools and the toasts must not show in a capture. */
const ABOVE_DEV_TOOLS = 2_147_483_647;

/**
 * The Review Scene of one Unit Model (`/master-design?review=<name>`). `name`
 * is the file name of the GLB. It covers the page, so a screenshot shows only
 * the scene. The capture API is on `window` when the model is ready.
 */
export const UnitModelReview = ({ name }: { readonly name: string }) => {
  const cardId = unitModelCardNamed(name);
  const mounted = useInBrowser();
  return (
    <div
      data-unit-model-review
      className="fixed top-0 left-0 isolate overflow-hidden"
      style={{
        width: REVIEW_CANVAS.width,
        height: REVIEW_CANVAS.height,
        zIndex: ABOVE_DEV_TOOLS,
      }}
    >
      <BattlePainting src={null} />
      {cardId === undefined ? <p>No Unit Model has the name {name}.</p> : null}
      {mounted && cardId !== undefined ? (
        <Suspense fallback={null}>
          <UnitModelReviewStage cardId={cardId} />
        </Suspense>
      ) : null}
    </div>
  );
};

/**
 * The Unit Model of a card or a Token (art direction 2.2), on the Battle
 * light. Pick a card or a Token and a clip to play it on a loop: the rare
 * clips (death, rebirth, Low HP) are hard to see in a Battle.
 */
export const UnitModelShowcase = () => {
  const [cardId, setCardId] = useState(MODEL_CARDS[0] ?? "");
  const [clip, setClip] = useState<UnitClipName>("idle");
  const [enemy, setEnemy] = useState(false);
  const [fast, setFast] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [battleCamera, setBattleCamera] = useState(false);
  const mounted = useInBrowser();

  return (
    <div className="flex w-full flex-col gap-4">
      <Select
        className="w-80"
        selectedKey={cardId}
        onSelectionChange={(key) => {
          if (isModelCard(key)) {
            setCardId(key);
          }
        }}
      >
        <Label>Card</Label>
        <SelectTrigger />
        <SelectContent items={MODEL_CARD_ITEMS}>
          {(item) => <SelectItem id={item.id}>{item.id}</SelectItem>}
        </SelectContent>
      </Select>
      <Variant label="clip">
        <ToggleGroup
          selectedKeys={[clip]}
          disallowEmptySelection
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (isClipName(key)) {
              setClip(key);
            }
          }}
        >
          {UNIT_CLIP_NAMES.map((name) => (
            <ToggleGroupItem key={name} id={name}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Variant>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <SwitchField isSelected={enemy} onChange={setEnemy}>
          <Switch>Enemy side</Switch>
        </SwitchField>
        <SwitchField isSelected={fast} onChange={setFast}>
          <Switch>Speed ×2</Switch>
        </SwitchField>
        <SwitchField isSelected={reducedMotion} onChange={setReducedMotion}>
          <Switch>Reduced motion</Switch>
        </SwitchField>
        <SwitchField isSelected={battleCamera} onChange={setBattleCamera}>
          <Switch>Battle camera distance</Switch>
        </SwitchField>
      </div>
      <Variant label="Unit Model" className="w-full">
        <div className="from-elf-green via-battle-meadow to-crypt relative aspect-video w-full max-w-3xl overflow-hidden rounded-lg bg-radial-[at_50%_48%] from-0% via-42% to-100%">
          {mounted ? (
            <Suspense fallback={null}>
              <UnitModelStage
                options={{
                  cardId,
                  clip,
                  enemy,
                  speed: fast ? 2 : 1,
                  reducedMotion,
                  battleCamera,
                }}
              />
            </Suspense>
          ) : null}
        </div>
      </Variant>
    </div>
  );
};
