import type { ParameterTrace } from "@refrata/core";
import { describe, expect, it } from "vitest";

import { formatTrace } from "./trace-lines.ts";

/** The user's example: red at 100 % that comes out pink at 20 %. */
const trace: ParameterTrace = {
  element: "s1/panel-1",
  attributes: ["color", "dimmer"],
  value: { color: [1, 0, 0.5, 1], dimmer: 0.2 },
  stages: [{ stage: "master", cells: { dimmer: { gives: 0.8, result: 0.2 } } }],
  scene: { id: "verse", name: "Verse" },
  layers: [
    {
      layerId: "breath",
      name: "Breath",
      kind: "visual",
      blendMode: "multiply",
      cells: { dimmer: { weight: 1, gives: 0.25, result: 0.25 } },
    },
    {
      layerId: "sparkle",
      name: "Blue sparkle",
      kind: "visual",
      blendMode: "add",
      cells: {
        color: { weight: 0.5, gives: [0, 0, 1, 1], result: [1, 0, 0.5, 1] },
      },
    },
    {
      layerId: "red",
      name: "Panels red",
      kind: "look",
      blendMode: "normal",
      cells: {
        color: { weight: 1, gives: [1, 0, 0, 1], result: [1, 0, 0, 1] },
        dimmer: { weight: 1, gives: 1, result: 1 },
      },
    },
  ],
  defaults: { color: [0, 0, 0, 1], dimmer: 0 },
};

describe("formatTrace", () => {
  it("prints the trace topmost first with Weight, Gives and Result per Parameter", () => {
    expect(formatTrace("Wash 4 › Panel 1", trace).split("\n")).toEqual([
      "Wash 4 › Panel 1",
      "                              Color                     Dimmer",
      "                              Weight  Gives    Result   Weight  Gives  Result",
      "Parameter Value                                #ff0080                 20%",
      "After the Layers",
      "  Master                                                        80%    20%",
      "Verse playing",
      "  Breath (Visual, Multiply)           none              100%    25%    25%",
      "  Blue sparkle (Visual, Add)  50%     #0000ff  #ff0080          none",
      "  Panels red (Look, Normal)   100%    #ff0000  #ff0000  100%    100%   100%",
      "Default                                        #000000                 0%",
    ]);
  });
});
