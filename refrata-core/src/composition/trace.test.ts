import { describe, expect, it } from "vitest";

import strobeJson from "../../../refrata-library/generic/atomic-like-panel.refrata-fixture";
import beamJson from "../../../refrata-library/generic/beam-moving-head.refrata-fixture";
import { executeCommand } from "../command/execute.ts";
import { createBuiltInRegistry } from "../commands/index.ts";
import { emptyDocument, type Document } from "../document/document.ts";
import { resolveDocument } from "./resolve.ts";
import { TraceRecorder, type TraceTarget } from "./trace.ts";
import type {
  SlotOutput,
  VisualOutput,
  VisualOutputs,
} from "./visual-contributions.ts";

const registry = createBuiltInRegistry();

function apply(document: Document, steps: readonly [string, unknown][]) {
  let current = document;
  for (const [name, payload] of steps) {
    const result = executeCommand(registry, current, name, payload);
    if (!result.ok) throw new Error(result.error);
    current = result.document;
  }
  return current;
}

const PANEL = "s1/panel-1";
const warm = [1, 0xb0 / 255, 0x60 / 255, 1];

/** One Strobe, a Set of its Panels, and the Scene Verse playing nothing yet. */
function rig(): Document {
  return apply(emptyDocument("Club"), [
    [
      "fixture.create",
      {
        id: "s1",
        typeKey: "generic/atomic-like-panel",
        modeKey: "32ch",
        fixtureType: strobeJson,
        name: "Wash 4",
      },
    ],
    ["set.create", { id: "panels", name: "Panels", rules: [["panel"]] }],
    ["scene.create", { id: "verse", name: "Verse" }],
    ["address.trigger", { address: "scene/verse/play" }],
  ]);
}

const look = (
  id: string,
  rows: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): [string, unknown][] => [
  [
    "layer.create",
    { id, sceneId: "verse", name: id, targets: ["set:panels"], ...extra },
  ],
  ...Object.entries(rows).map(([attribute, value]): [string, unknown] => [
    "layer.row.set",
    { layerId: id, targets: ["all"], attribute, value },
  ]),
];

/** The user's example: red at 100 % that comes out pink at 20 %. */
function example(): Document {
  return apply(rig(), [
    ...look("Warm base", { color: warm, dimmer: 0.6 }),
    ...look("Panels red", { color: [1, 0, 0, 1], dimmer: 1 }),
    [
      "layer.create",
      {
        id: "sparkle",
        kind: "visual",
        visual: "shimmer",
        sceneId: "verse",
        name: "Blue sparkle",
        targets: ["set:panels"],
      },
    ],
    ["layer.update", { layerId: "sparkle", blendMode: "add", opacity: 0.5 }],
    [
      "layer.create",
      {
        id: "breath",
        kind: "visual",
        visual: "lfo",
        sceneId: "verse",
        name: "Breath",
        targets: ["set:panels"],
      },
    ],
    [
      "layer.binding.set",
      { layerId: "breath", slot: "value", attribute: "dimmer", from: 0, to: 1 },
    ],
    ["layer.update", { layerId: "breath", blendMode: "multiply" }],
    ["address.set", { address: "installation/master", value: 0.8 }],
  ]);
}

/** What the two Visuals wrote this frame, fixed so the trace is exact. */
/** One Slot's output on the Layer's one Target, the Set of Panels. */
const wrote = (slotKey: string, value: SlotOutput["value"]): VisualOutput =>
  new Map([[slotKey, new Map([["set:panels", { value, alpha: 1 }]])]]);
const visuals: VisualOutputs = new Map([
  ["sparkle", wrote("color", [0, 0, 1, 1])],
  ["breath", wrote("value", 0.25)],
]);

/** The trace of `target`, after checking its final value is what Resolve returns. */
function trace(
  document: Document,
  target: TraceTarget,
  outputs?: VisualOutputs,
) {
  const recorder = new TraceRecorder([target]);
  const traced = resolveDocument(document, outputs, undefined, recorder);
  const result = recorder.trace(target);
  if (result === null || result === undefined) throw new Error("No trace.");
  const resolved = resolveDocument(document, outputs).get(target.element);
  expect(traced.get(target.element)).toEqual(resolved);
  for (const attribute of result.attributes)
    expect(result.value[attribute]).toEqual(resolved?.[attribute]);
  return result;
}

describe("Parameter Trace", () => {
  it("shows every step of the user's example, topmost first", () => {
    const result = trace(
      example(),
      { element: PANEL, attributes: ["dimmer", "color"] },
      visuals,
    );
    expect(result.attributes).toEqual(["dimmer", "color"]);
    expect(result.value.dimmer).toBeCloseTo(0.2);
    expect(result.value.color).toEqual([1, 0, 0.5, 1]);
    expect(result.stages.map((stage) => stage.stage)).toEqual(["master"]);
    expect(result.stages[0]?.cells.dimmer?.gives).toBe(0.8);
    expect(result.stages[0]?.cells.dimmer?.result).toBeCloseTo(0.2);
    expect(result.scene).toEqual({ id: "verse", name: "Verse" });
    expect(
      result.layers.map((row) => [row.name, row.kind, row.blendMode]),
    ).toEqual([
      ["Breath", "visual", "multiply"],
      ["Blue sparkle", "visual", "add"],
      ["Panels red", "look", "normal"],
      ["Warm base", "look", "normal"],
    ]);
    const [breath, sparkle, red, base] = result.layers;
    expect(breath?.cells).toEqual({
      dimmer: { weight: 1, gives: 0.25, result: 0.25 },
    });
    expect(sparkle?.cells).toEqual({
      color: { weight: 0.5, gives: [0, 0, 1, 1], result: [1, 0, 0.5, 1] },
    });
    expect(red?.cells).toEqual({
      color: { weight: 1, gives: [1, 0, 0, 1], result: [1, 0, 0, 1] },
      dimmer: { weight: 1, gives: 1, result: 1 },
    });
    expect(base?.cells).toEqual({
      color: { weight: 1, gives: warm, result: warm },
      dimmer: { weight: 1, gives: 0.6, result: 0.6 },
    });
    expect(result.defaults).toEqual({ dimmer: 0, color: [0, 0, 0, 1] });
  });

  it("lists only Layers that gave a value, and a colour's alpha in its weight", () => {
    const document = apply(rig(), [
      ...look("Base", { dimmer: 1 }),
      ...look("Off", { color: [0, 1, 0, 1] }),
      ["layer.update", { layerId: "Off", enabled: false }],
      ...look("Faded", { color: [0, 1, 0, 1] }),
      ["layer.update", { layerId: "Faded", opacity: 0 }],
      ["layer.create", { id: "g", kind: "group", sceneId: "verse", name: "G" }],
      ...look("Inside", { color: [0, 1, 0, 1] }, { parentId: "g" }),
      ["layer.update", { layerId: "g", enabled: false }],
      ...look("Tint", { color: [0, 0, 1, 1] }),
      [
        "layer.row.set",
        { layerId: "Tint", targets: ["all"], attribute: "color", alpha: 0.4 },
      ],
    ]);
    const result = trace(document, {
      element: PANEL,
      attributes: ["color", "dimmer"],
    });
    expect(result.layers.map((row) => row.name)).toEqual(["Tint", "Base"]);
    expect(result.layers[0]?.cells).toEqual({
      color: {
        weight: 0.4,
        gives: [0, 0, 1, 1],
        result: [0, 0, 0.4, 1],
      },
    });
    expect(result.layers[1]?.cells.color).toBeUndefined();
    expect(result.stages).toEqual([]);
  });

  it("weighs a choice and takes it over from one half up", () => {
    const beam = (opacity: number) =>
      apply(emptyDocument("Club"), [
        [
          "fixture.create",
          {
            id: "beam",
            typeKey: "generic/beam-moving-head",
            modeKey: "12ch",
            fixtureType: beamJson,
            name: "Beam",
          },
        ],
        ["scene.create", { id: "verse", name: "Verse" }],
        ["layer.create", { id: "g", sceneId: "verse", targets: ["beam/root"] }],
        [
          "layer.row.set",
          {
            layerId: "g",
            targets: ["beam/root"],
            attribute: "gobo1",
            value: "flower",
          },
        ],
        ["layer.update", { layerId: "g", opacity }],
      ]);
    const target = { element: "beam/root", attributes: ["gobo1"] };
    expect(trace(beam(0.3), target).layers[0]?.cells.gobo1).toEqual({
      weight: 0.3,
      gives: "flower",
      result: "open",
    });
    expect(trace(beam(0.5), target).layers[0]?.cells.gobo1?.result).toBe(
      "flower",
    );
  });

  it("shows Range, Highlight and Swatch only when they changed something", () => {
    const added = apply(rig(), [
      ...look("Low", { dimmer: 0.8 }),
      ...look("Boost", { dimmer: 0.8 }),
      ["layer.update", { layerId: "Boost", blendMode: "add" }],
    ]);
    const target = { element: PANEL, attributes: ["dimmer", "color"] };
    expect(trace(added, target).stages).toEqual([
      { stage: "range", cells: { dimmer: { result: 1 } } },
    ]);

    const held = apply(added, [
      ["address.set", { address: `element/${PANEL}/highlight`, value: true }],
    ]);
    expect(trace(held, target).stages.map((stage) => stage.stage)).toEqual([
      "highlight",
      "range",
    ]);
    expect(trace(held, target).stages[0]?.cells).toEqual({
      color: { gives: [1, 1, 1, 1], result: [1, 1, 1, 1] },
    });

    const wheel = apply(emptyDocument("Club"), [
      [
        "fixture.create",
        {
          id: "beam",
          typeKey: "generic/beam-moving-head",
          modeKey: "12ch",
          fixtureType: beamJson,
          name: "Beam",
        },
      ],
      ["scene.create", { id: "verse", name: "Verse" }],
      ["layer.create", { id: "l", sceneId: "verse", targets: ["beam/root"] }],
      [
        "layer.row.set",
        {
          layerId: "l",
          targets: ["beam/root"],
          attribute: "color",
          value: [1, 0.1, 0, 1],
        },
      ],
    ]);
    const [swatch] = trace(wheel, {
      element: "beam/root",
      attributes: ["color"],
    }).stages;
    expect(swatch?.stage).toBe("swatch");
    expect(swatch?.cells.color?.label).toEqual(expect.any(String));
    expect(swatch?.cells.color?.gives).toHaveLength(4);
  });

  it("with no Scene playing shows the Defaults alone, and null for a missing Element", () => {
    const document = apply(emptyDocument("Club"), [
      [
        "fixture.create",
        {
          id: "s1",
          typeKey: "generic/atomic-like-panel",
          modeKey: "32ch",
          fixtureType: strobeJson,
          name: "Wash 4",
        },
      ],
    ]);
    const result = trace(document, { element: PANEL, attributes: ["dimmer"] });
    expect(result).toMatchObject({
      scene: null,
      layers: [],
      stages: [],
      value: { dimmer: 0 },
      defaults: { dimmer: 0 },
    });
    const missing = { element: "nope/root", attributes: ["dimmer"] };
    const recorder = new TraceRecorder([missing]);
    resolveDocument(document, undefined, undefined, recorder);
    expect(recorder.trace(missing)).toBeNull();
    expect(recorder.trace({ element: PANEL, attributes: [] })).toBeUndefined();
  });
});
