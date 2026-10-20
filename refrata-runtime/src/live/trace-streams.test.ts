import type { ParameterTrace, TraceRecorder } from "@refrata/core";
import { describe, expect, it, vi } from "vitest";

import { TraceStream } from "./trace-streams.ts";

const trace = (dimmer: number): ParameterTrace => ({
  element: "par/root",
  attributes: ["dimmer"],
  value: { dimmer },
  stages: [],
  scene: null,
  layers: [],
  defaults: { dimmer: 0 },
});

/** A recorder that traced `par/root` with `dimmer` at the given value. */
const recorded = (dimmer: number | null): TraceRecorder =>
  ({
    trace: ({ element }: { element: string }) =>
      element === "par/root"
        ? dimmer === null
          ? null
          : trace(dimmer)
        : undefined,
  }) as unknown as TraceRecorder;

describe("TraceStream", () => {
  it("tells a pin its trace once recorded, then only changes, and stops on empty Attributes", () => {
    vi.useFakeTimers();
    const sent: unknown[] = [];
    const stream = new TraceStream((message) => sent.push(message), 20);
    // Not recorded yet: nothing goes out until a tick traces it.
    stream.setTarget("par/root", ["dimmer"], undefined);
    expect(sent).toEqual([]);
    expect(stream.target).toEqual({
      element: "par/root",
      attributes: ["dimmer"],
    });

    stream.update(recorded(0.5));
    vi.advanceTimersByTime(50);
    expect(sent).toEqual([trace(0.5)]);
    stream.update(recorded(0.5));
    vi.advanceTimersByTime(50);
    expect(sent).toHaveLength(1);
    stream.update(recorded(null));
    vi.advanceTimersByTime(50);
    expect(sent).toEqual([trace(0.5), null]);

    stream.restart();
    stream.flush();
    expect(sent).toHaveLength(3);

    stream.setTarget("par/root", [], recorded(1));
    expect(stream.target).toBeUndefined();
    stream.update(recorded(1));
    vi.advanceTimersByTime(50);
    expect(sent).toHaveLength(3);
    stream.close();
    vi.useRealTimers();
  });
});
