import { describe, expect, it } from "vitest";

import { startingColumns, toggleColumn } from "./trace-columns";

describe("startingColumns", () => {
  const wash = ["dimmer", "color", "strobe"];
  const spot = ["pan", "tilt", "dimmer", "gobo1"];

  it("opens color with dimmer and pan with tilt, either way round, in the Element's order", () => {
    expect(startingColumns("color", wash)).toEqual(["dimmer", "color"]);
    expect(startingColumns("dimmer", wash)).toEqual(["dimmer", "color"]);
    expect(startingColumns("tilt", spot)).toEqual(["pan", "tilt"]);
    expect(startingColumns("pan", spot)).toEqual(["pan", "tilt"]);
  });

  it("opens anything else alone, and a Parameter alone when its partner is missing", () => {
    expect(startingColumns("strobe", wash)).toEqual(["strobe"]);
    expect(startingColumns("dimmer", spot)).toEqual(["dimmer"]);
    expect(startingColumns("color", ["color"])).toEqual(["color"]);
  });
});

describe("toggleColumn", () => {
  it("turns a column on in the Element's order, or off", () => {
    const wash = ["dimmer", "color", "strobe"];
    expect(toggleColumn(["color"], "dimmer", wash)).toEqual([
      "dimmer",
      "color",
    ]);
    expect(toggleColumn(["dimmer", "color"], "dimmer", wash)).toEqual([
      "color",
    ]);
  });
});
