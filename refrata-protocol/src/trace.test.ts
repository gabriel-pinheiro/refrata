import type { ParameterTrace } from "@refrata/core";
import { describe, expect, it } from "vitest";

import { ClientMessageSchema, ServerMessageSchema } from "./messages.ts";
import { RuntimeRequestSchemas } from "./runtime-requests.ts";

const trace: ParameterTrace = {
  element: "s1/panel-1",
  attributes: ["dimmer", "color"],
  value: { dimmer: 0.2, color: [1, 0, 0.5, 1] },
  stages: [{ stage: "master", cells: { dimmer: { gives: 0.8, result: 0.2 } } }],
  scene: { id: "verse", name: "Verse" },
  layers: [
    {
      layerId: "sparkle",
      name: "Blue sparkle",
      kind: "visual",
      blendMode: "add",
      cells: {
        color: { weight: 0.5, gives: [0, 0, 1, 1], result: [1, 0, 0.5, 1] },
      },
    },
  ],
  defaults: { dimmer: 0, color: [0, 0, 0, 1] },
};

describe("Parameter Trace messages", () => {
  it("round-trip the trace, the stream request and the one-shot request", () => {
    const sent = { type: "trace", documentId: "d", trace };
    expect(ServerMessageSchema.parse(JSON.parse(JSON.stringify(sent)))).toEqual(
      sent,
    );
    const none = { type: "trace", documentId: "d", trace: null };
    expect(ServerMessageSchema.parse(none)).toEqual(none);
    const asked = {
      type: "trace",
      documentId: "d",
      element: "s1/panel-1",
      attributes: [],
    };
    expect(ClientMessageSchema.parse(asked)).toEqual(asked);
    expect(
      RuntimeRequestSchemas["parameter.trace"].safeParse({
        documentId: "d",
        element: "s1/panel-1",
        attributes: [],
      }).success,
    ).toBe(false);
  });
});
