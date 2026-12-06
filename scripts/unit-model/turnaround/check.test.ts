import { describe, expect, test } from "bun:test";

import type { CutoutFile, LoadedView, Raster } from "./check.ts";
import { admissionOf, referenceAdmissionOf } from "./check.ts";
import type {
  MountTurnaround,
  PropView,
  TurnaroundRecord,
  View,
} from "./turnaround.ts";
import { PROP_VIEWS, VIEW_SIZE, VIEWS } from "./turnaround.ts";

type Color = readonly [number, number, number];

const GREY: Color = [230, 230, 230];
const FOREST: Color = [70, 110, 80];
const RED: Color = [170, 40, 30];
const BLUE: Color = [30, 60, 160];
const YELLOW: Color = [240, 230, 20];

/** A small square image, so the tests stay fast. The gate scales each image first. */
const raster = (paint: (x: number, y: number) => Color): Raster => {
  const width = 80;
  const height = 80;
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(paint(x, y), (y * width + x) * 3);
    }
  }
  return { data, width, height };
};

/** A red and blue figure that fills `share` of the height, on a background. */
const figure = (
  background: Color,
  { share = 0.8, top = RED, bottom = BLUE } = {}
): Raster => {
  const margin = (80 * (1 - share)) / 2;
  return raster((x, y) => {
    if (x < 30 || x >= 50 || y < margin || y >= 80 - margin) {
      return background;
    }
    return y < 40 ? top : bottom;
  });
};

/** A T-pose: the arms go out to the sides, so the figure is as wide as it is tall. */
const tPose = (background: Color): Raster =>
  raster((x, y) => {
    const arms = y >= 18 && y < 26 && x >= 6 && x < 74;
    const body = x >= 32 && x < 48 && y >= 6 && y < 74;
    if (arms) {
      return RED;
    }
    return body ? BLUE : background;
  });

const painting = figure(FOREST);

const good: TurnaroundRecord = {
  id: "crag-rhino",
  source: "apps/web/public/creature/feral/crag-rhino.webp",
  views: {
    front: "front.webp",
    "three-quarter": "three-quarter.webp",
    side: "side.webp",
    back: "back.webp",
    details: "details.webp",
  },
  props: ["broken shield"],
  propSheets: [
    {
      item: "broken shield",
      views: {
        front: "prop-broken-shield-front.webp",
        side: "prop-broken-shield-side.webp",
        back: "prop-broken-shield-back.webp",
      },
      scale: "As wide as the shoulders of the rhino.",
    },
  ],
  cutout: "cutout.webp",
  approval: {
    status: "approved",
    by: "rifandani",
    date: "2026-11-05",
    notes: "",
  },
};

const viewsWith = (
  changes: Partial<Record<View, Raster | undefined>> = {}
): ReadonlyMap<View, LoadedView> =>
  new Map(
    VIEWS.flatMap((view) => {
      const image = view in changes ? changes[view] : figure(GREY);
      return image ? [[view, { image, size: VIEW_SIZE }] as const] : [];
    })
  );

const sheetWith = (
  changes: Partial<Record<PropView, Raster | undefined>> = {}
): ReadonlyMap<string, ReadonlyMap<PropView, LoadedView>> =>
  new Map([
    [
      "broken shield",
      new Map(
        PROP_VIEWS.flatMap((view) => {
          const image = view in changes ? changes[view] : figure(GREY);
          return image ? [[view, { image, size: VIEW_SIZE }] as const] : [];
        })
      ),
    ],
  ]);

const goodCutout: CutoutFile = {
  size: VIEW_SIZE,
  hasAlpha: true,
  isOpaque: false,
};

const admit = (
  record: TurnaroundRecord | undefined = good,
  views = viewsWith(),
  files: {
    readonly propSheets?: ReadonlyMap<
      string,
      ReadonlyMap<PropView, LoadedView>
    >;
    readonly cutout?: CutoutFile | undefined;
    readonly mounted?: boolean;
    readonly mount?: ReadonlyMap<View, LoadedView>;
    readonly maxOffPalette?: number;
    readonly subjectRow?: string;
  } = {}
) =>
  admissionOf({
    maxOffPalette: files.maxOffPalette,
    subjectRow: files.subjectRow ?? "",
    id: "crag-rhino",
    record,
    views,
    propSheets: files.propSheets ?? sheetWith(),
    // `undefined` is a missing cutout, so a default parameter does not work here.
    cutout: "cutout" in files ? files.cutout : goodCutout,
    mounted: files.mounted ?? false,
    mount: files.mount ?? new Map(),
    painting,
    propsRow:
      "One broken shield on its horn, a second shield that flies, and a war cart.",
  });

const warCart: MountTurnaround = {
  item: "war cart",
  views: {
    front: "mount-front.webp",
    "three-quarter": "mount-three-quarter.webp",
    side: "mount-side.webp",
    back: "mount-back.webp",
    details: "mount-details.webp",
  },
  scale: "As long as the rhino.",
};

const mounted: TurnaroundRecord = { ...good, mount: warCart };

const codesOf = (result: ReturnType<typeof admit>) =>
  result.problems.map(({ view, code }) => (view ? `${view}:${code}` : code));

describe("the reference admission gate", () => {
  test("takes the palette limit of a unit whose card painting has a strong colored light", () => {
    const views = viewsWith({ side: figure(GREY, { top: YELLOW }) });

    expect(codesOf(admit(good, views))).toEqual(["side:palette"]);
    expect(codesOf(admit(good, views, { maxOffPalette: 0.6 }))).toEqual([]);
  });

  test("passes a good Turnaround", () => {
    const result = admit();

    expect(result.problems).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test("fails on a missing view", () => {
    expect(codesOf(admit(good, viewsWith({ back: undefined })))).toEqual([
      "back:missing",
    ]);
  });

  test("fails on a missing detail sheet", () => {
    expect(codesOf(admit(good, viewsWith({ details: undefined })))).toEqual([
      "details:missing",
    ]);
  });

  test("passes a square T-pose figure", () => {
    expect(codesOf(admit(good, viewsWith({ front: tPose(GREY) })))).toEqual([]);
  });

  test("fails on a portrait view, the size of the old Turnaround", () => {
    const views = new Map(viewsWith());
    views.set("side", {
      image: figure(GREY),
      size: { width: 600, height: 800 },
    });

    expect(codesOf(admit(good, views))).toEqual(["side:size"]);
  });

  test("fails on a view with a painted background", () => {
    const scene = raster((x, y) => [(x * 4) % 256, (y * 3) % 256, 90]);

    expect(codesOf(admit(good, viewsWith({ front: scene })))).toContain(
      "front:background"
    );
  });

  test("fails on a palette outside the card painting", () => {
    const yellow = figure(GREY, { top: YELLOW, bottom: YELLOW });

    expect(codesOf(admit(good, viewsWith({ side: yellow })))).toEqual([
      "side:palette",
    ]);
  });

  test("does not count the background of the painting as a palette", () => {
    const green = figure(GREY, { top: FOREST, bottom: FOREST });

    expect(codesOf(admit(good, viewsWith({ side: green })))).toEqual([
      "side:palette",
    ]);
  });

  test("fails on a figure that does not fill the frame", () => {
    const small = figure(GREY, { share: 0.4 });

    expect(codesOf(admit(good, viewsWith({ front: small })))).toEqual([
      "front:fill",
    ]);
  });

  test("does not ask the detail sheet to fill the frame", () => {
    const sheet = figure(GREY, { share: 0.4 });

    expect(codesOf(admit(good, viewsWith({ details: sheet })))).toEqual([]);
  });

  test("fails on a missing record", () => {
    expect(
      admissionOf({
        id: "crag-rhino",
        record: undefined,
        views: viewsWith(),
        propSheets: new Map(),
        cutout: goodCutout,
        mounted: false,
        mount: new Map(),
        painting,
        propsRow: "",
      }).problems.map(({ code }) => code)
    ).toEqual(["record"]);
  });

  test("fails on a record of another unit", () => {
    expect(codesOf(admit({ ...good, id: "bone-rampart" }))).toEqual(["record"]);
  });

  test.each(["pending", "rejected"] as const)(
    "fails on a %s approval",
    (status) => {
      expect(
        codesOf(admit({ ...good, approval: { ...good.approval, status } }))
      ).toEqual(["approval"]);
    }
  );

  test("fails on an approval with no person or no date", () => {
    expect(
      codesOf(admit({ ...good, approval: { ...good.approval, by: "" } }))
    ).toEqual(["approval"]);
    expect(
      codesOf(admit({ ...good, approval: { ...good.approval, date: "" } }))
    ).toEqual(["approval"]);
  });

  test("fails on an empty list of props", () => {
    expect(codesOf(admit({ ...good, props: [] }))).toEqual(["props"]);
  });

  test("fails on a prop that is not in the Props row", () => {
    const result = admit({ ...good, props: ["broken shield", "war banner"] });

    expect(codesOf(result)).toEqual(["props"]);
    expect(result.problems[0]?.detail).toContain("war banner");
  });

  test("reads a prop with no regard to capital letters", () => {
    expect(codesOf(admit({ ...good, props: ["Broken Shield"] }))).toEqual([]);
  });

  test("reports all problems of a unit together", () => {
    expect(
      codesOf(
        admit({ ...good, props: [] }, viewsWith({ back: undefined }))
      ).toSorted()
    ).toEqual(["back:missing", "props"]);
  });

  test.each(PROP_VIEWS)(
    "fails on a missing %s view of a Prop Sheet",
    (view) => {
      expect(
        codesOf(
          admit(good, viewsWith(), {
            propSheets: sheetWith({ [view]: undefined }),
          })
        )
      ).toEqual([`broken shield ${view}:missing`]);
    }
  );

  test("fails on a Prop Sheet that has no files", () => {
    expect(
      codesOf(admit(good, viewsWith(), { propSheets: new Map() })).toSorted()
    ).toEqual([
      "broken shield back:missing",
      "broken shield front:missing",
      "broken shield side:missing",
    ]);
  });

  test("does not ask a Prop Sheet to fill the frame", () => {
    const small = figure(GREY, { share: 0.3 });

    expect(
      codesOf(
        admit(good, viewsWith(), {
          propSheets: sheetWith({ front: small, side: small, back: small }),
        })
      )
    ).toEqual([]);
  });

  test("fails on a Prop Sheet with a painted background", () => {
    const scene = raster((x, y) => [(x * 4) % 256, (y * 3) % 256, 90]);

    expect(
      codesOf(
        admit(good, viewsWith(), { propSheets: sheetWith({ side: scene }) })
      )
    ).toContain("broken shield side:background");
  });

  test("fails on a Prop Sheet of an item that is not in the Props row", () => {
    const record = {
      ...good,
      propSheets: good.propSheets.map((sheet) => ({
        ...sheet,
        item: "war banner",
      })),
    };
    const result = admit(record, viewsWith(), {
      propSheets: new Map([
        ["war banner", sheetWith().get("broken shield") ?? new Map()],
      ]),
    });

    expect(codesOf(result)).toEqual(["props"]);
    expect(result.problems[0]?.detail).toContain("war banner");
  });

  test("fails on a missing Illustration Cutout", () => {
    expect(codesOf(admit(good, viewsWith(), { cutout: undefined }))).toEqual([
      "cutout:missing",
    ]);
  });

  test("fails on an Illustration Cutout with no transparent pixels", () => {
    expect(
      codesOf(
        admit(good, viewsWith(), {
          cutout: { size: VIEW_SIZE, hasAlpha: true, isOpaque: true },
        })
      )
    ).toEqual(["cutout:alpha"]);
  });

  test("fails on an Illustration Cutout of the wrong size", () => {
    expect(
      codesOf(
        admit(good, viewsWith(), {
          cutout: { ...goodCutout, size: { width: 600, height: 800 } },
        })
      )
    ).toEqual(["cutout:size"]);
  });

  test("passes a mounted unit with a mount Turnaround", () => {
    expect(
      codesOf(
        admit(mounted, viewsWith(), { mounted: true, mount: viewsWith() })
      )
    ).toEqual([]);
  });

  test("fails on a mounted unit with no mount Turnaround", () => {
    expect(
      codesOf(admit(good, viewsWith(), { mounted: true, mount: viewsWith() }))
    ).toEqual(["mount:missing"]);
  });

  test("fails on a missing view of a mount Turnaround", () => {
    expect(
      codesOf(
        admit(mounted, viewsWith(), {
          mounted: true,
          mount: viewsWith({ side: undefined }),
        })
      )
    ).toEqual(["mount side:missing"]);
  });

  test("asks the mount views to fill the frame, but not its detail sheet", () => {
    const small = figure(GREY, { share: 0.4 });

    expect(
      codesOf(
        admit(mounted, viewsWith(), {
          mounted: true,
          mount: viewsWith({ front: small, details: small }),
        })
      )
    ).toEqual(["mount front:fill"]);
  });

  test("fails on a mount that is not in the Props row", () => {
    const result = admit(
      { ...mounted, mount: { ...warCart, item: "flying carpet" } },
      viewsWith(),
      { mounted: true, mount: viewsWith() }
    );

    expect(codesOf(result)).toEqual(["props"]);
    expect(result.problems[0]?.detail).toContain("flying carpet");
  });

  test("passes a mount that the Subject row names and the Props row does not", () => {
    const result = admit(
      { ...mounted, mount: { ...warCart, item: "spectral marsh pony" } },
      viewsWith(),
      {
        mounted: true,
        mount: viewsWith(),
        subjectRow: "A nervous rhino on a spectral marsh pony.",
      }
    );

    expect(codesOf(result)).toEqual([]);
  });

  test("fails on a mount whose words run from the end of the Props row into the Subject row", () => {
    const result = admit(
      { ...mounted, mount: { ...warCart, item: "war cart. a nervous" } },
      viewsWith(),
      {
        mounted: true,
        mount: viewsWith(),
        subjectRow: "A nervous rhino on a spectral marsh pony.",
      }
    );

    expect(codesOf(result)).toEqual(["props"]);
  });

  test("does not take a prop from the Subject row", () => {
    const result = admit(
      { ...good, props: ["spectral marsh pony"] },
      viewsWith(),
      { subjectRow: "A nervous rhino on a spectral marsh pony." }
    );

    expect(codesOf(result)).toEqual(["props"]);
  });

  test("does not ask a unit with no mount for a mount Turnaround", () => {
    expect(codesOf(admit(good, viewsWith(), { mounted: false }))).toEqual([]);
  });
});

const images = (
  changes: {
    readonly views?: ReadonlyMap<View, LoadedView>;
    readonly propSheets?: ReadonlyMap<
      string,
      ReadonlyMap<PropView, LoadedView>
    >;
    readonly cutout?: CutoutFile | undefined;
    readonly maxOffPalette?: number;
    readonly maxPropOffPalette?: number;
  } = {}
) =>
  referenceAdmissionOf({
    maxOffPalette: changes.maxOffPalette,
    maxPropOffPalette: changes.maxPropOffPalette,
    views: changes.views ?? viewsWith(),
    propSheets: [{ item: "broken shield", views: PROP_VIEWS }],
    loadedPropSheets: changes.propSheets ?? sheetWith(),
    cutout: "cutout" in changes ? changes.cutout : goodCutout,
    mounted: false,
    mount: undefined,
    painting,
  }).problems.map(({ view, code }) => (view ? `${view}:${code}` : code));

/** A crossbow Prop Sheet with the given loaded views. */
const levelSheet = (views: readonly PropView[]) =>
  referenceAdmissionOf({
    views: viewsWith(),
    propSheets: [{ item: "crossbow", views: ["side", "top", "front"] }],
    loadedPropSheets: new Map([
      [
        "crossbow",
        new Map(
          views.map(
            (view) => [view, { image: figure(GREY), size: VIEW_SIZE }] as const
          )
        ),
      ],
    ]),
    cutout: goodCutout,
    mounted: false,
    mount: undefined,
    painting,
  }).problems.map(({ view, code }) => `${view}:${code}`);

/** The image part of the admission, with no record: the Boss checker uses it. */
describe("the reference images of the admission", () => {
  test("passes square T-pose views, a Prop Sheet and a cutout with no record", () => {
    expect(
      images({ views: viewsWith({ front: tPose(GREY), back: tPose(GREY) }) })
    ).toEqual([]);
  });

  test("takes a higher palette limit for a painting in a different light", () => {
    const half = figure(GREY, { top: YELLOW });
    const views = viewsWith({ side: half });

    expect(images({ views })).toEqual(["side:palette"]);
    expect(images({ views, maxOffPalette: 0.6 })).toEqual([]);
  });

  test("takes a separate palette limit for the Prop Sheets", () => {
    const half = figure(GREY, { top: YELLOW });
    const propSheets = sheetWith({ side: half });

    expect(images({ propSheets, maxOffPalette: 0.6 })).toEqual([]);
    expect(images({ propSheets, maxPropOffPalette: 0.6 })).toEqual([]);
    expect(
      images({
        views: viewsWith({ side: half }),
        propSheets,
        maxPropOffPalette: 0.6,
      })
    ).toEqual(["side:palette"]);
  });

  test("checks the views of a level Prop Sheet: side, top and front", () => {
    expect(levelSheet(["side", "top", "front"])).toEqual([]);
    expect(levelSheet(["front", "side", "back"])).toEqual([
      "crossbow top:missing",
    ]);
  });

  test("fails on a missing view of a named Prop Sheet", () => {
    expect(images({ propSheets: sheetWith({ back: undefined }) })).toEqual([
      "broken shield back:missing",
    ]);
  });

  test("fails on a portrait view and an opaque cutout", () => {
    expect(
      images({
        views: new Map([
          ...viewsWith(),
          ["side", { image: figure(GREY), size: { width: 600, height: 800 } }],
        ]),
        cutout: { ...goodCutout, isOpaque: true },
      })
    ).toEqual(["side:size", "cutout:alpha"]);
  });

  test("gives the image problems of the full admission", () => {
    const views = viewsWith({ side: undefined });
    const full = admit(good, views).problems.filter(
      ({ code }) => code !== "approval" && code !== "props" && code !== "record"
    );

    expect(
      referenceAdmissionOf({
        views,
        propSheets: [{ item: "broken shield", views: PROP_VIEWS }],
        loadedPropSheets: sheetWith(),
        cutout: goodCutout,
        mounted: false,
        mount: undefined,
        painting,
      }).problems
    ).toEqual(full);
  });
});
