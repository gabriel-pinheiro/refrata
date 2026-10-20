import type { BlendMode, TargetedLayer } from "../document/composition.ts";
import type { Document } from "../document/document.ts";
import type { ParameterValue, ParameterValues } from "../parameters.ts";
import { isAttributeKey } from "../rig/attributes.ts";

/** What a Parameter Trace is asked for: one Element reference and some of its Attributes. */
export interface TraceTarget {
  readonly element: string;
  readonly attributes: readonly string[];
}

/** The stages after the Layers, topmost first: the reverse of the order Resolve and Settle apply them. */
export const TRACE_STAGES = [
  "settle",
  "swatch",
  "highlight",
  "master",
  "range",
] as const;
export type TraceStageKind = (typeof TRACE_STAGES)[number];

/** What a stage row is called in Studio and the CLI. */
export const TRACE_STAGE_LABELS: Record<TraceStageKind, string> = {
  settle: "Settle",
  swatch: "Swatch",
  highlight: "Highlight",
  master: "Master",
  range: "Range",
};

export interface TraceStageCell {
  /** What the stage put in: the swatch, the Highlight value, Master's value. */
  readonly gives?: ParameterValue;
  /** The swatch's label, on a Swatch row. */
  readonly label?: string;
  readonly result: ParameterValue;
}

export interface TraceStage {
  readonly stage: TraceStageKind;
  /** Only the Attributes the stage changed. */
  readonly cells: Readonly<Record<string, TraceStageCell>>;
}

export interface TraceLayerCell {
  /** The weight the Contribution was blended at, a colour's own alpha included. */
  readonly weight: number;
  readonly gives: ParameterValue;
  readonly result: ParameterValue;
}

export interface TraceLayer {
  readonly layerId: string;
  readonly name: string;
  readonly kind: "look" | "visual";
  readonly blendMode: BlendMode;
  /** Only the Attributes the Layer gave a value to. */
  readonly cells: Readonly<Record<string, TraceLayerCell>>;
}

/**
 * Parameter Trace: every step that shaped some Parameters of one Element
 * this frame, topmost first. `value` is the final Parameter Value, `stages`
 * the steps after the Layers that changed something, `layers` the playing
 * Scene's Layers that gave a value, and `defaults` where it all started.
 * `attributes` are the asked ones the Element has, in its own order.
 */
export interface ParameterTrace {
  readonly element: string;
  readonly attributes: readonly string[];
  readonly value: Readonly<Record<string, ParameterValue>>;
  readonly stages: readonly TraceStage[];
  readonly scene: { readonly id: string; readonly name: string } | null;
  readonly layers: readonly TraceLayer[];
  readonly defaults: Readonly<Record<string, ParameterValue>>;
}

interface LayerRecording extends Omit<TraceLayer, "cells"> {
  readonly cells: Record<string, TraceLayerCell>;
}

interface Recording {
  readonly attributes: Set<string>;
  /** Undefined when the Element did not exist this frame. */
  defaults: Record<string, ParameterValue> | undefined;
  value: Record<string, ParameterValue>;
  /** Bottom to top, in the order Resolve blended them. */
  readonly layers: Map<string, LayerRecording>;
  readonly stages: Map<TraceStageKind, Record<string, TraceStageCell>>;
}

/**
 * Listens to one Resolve (and the Settle after it) for the Elements and
 * Attributes it was made for, several targets at once, then hands out
 * each target's Parameter Trace. Resolve tells it what it did; it computes
 * nothing of its own, so a trace never disagrees with the output.
 */
export class TraceRecorder {
  readonly #recordings = new Map<string, Recording>();
  #scene: ParameterTrace["scene"] = null;

  constructor(targets: readonly TraceTarget[]) {
    for (const target of targets) {
      let recording = this.#recordings.get(target.element);
      if (recording === undefined) {
        recording = {
          attributes: new Set(),
          defaults: undefined,
          value: {},
          layers: new Map(),
          stages: new Map(),
        };
        this.#recordings.set(target.element, recording);
      }
      for (const attribute of target.attributes)
        if (isAttributeKey(attribute)) recording.attributes.add(attribute);
    }
  }

  /** The Attributes traced on an Element, or undefined when it is not traced. */
  attributesOf(ref: string): ReadonlySet<string> | undefined {
    return this.#recordings.get(ref)?.attributes;
  }

  /** Resolve set every Element to its Defaults. */
  begin(document: Document, values: ReadonlyMap<string, ParameterValues>) {
    const sceneId = document.installation.activeScene;
    const scene = sceneId === null ? undefined : document.scenes[sceneId];
    this.#scene =
      scene === undefined ? null : { id: scene.id, name: scene.name };
    for (const [ref, recording] of this.#recordings) {
      const own = values.get(ref);
      recording.defaults =
        own === undefined ? undefined : pick(own, recording.attributes);
      recording.value = { ...recording.defaults };
    }
  }

  /** A Layer's Contribution was blended at `weight`, taking the value to `result`. */
  blend(
    ref: string,
    layer: TargetedLayer,
    attribute: string,
    weight: number,
    gives: ParameterValue,
    result: ParameterValue,
  ): void {
    const recording = this.#recordings.get(ref);
    if (recording === undefined || weight <= 0) return;
    let row = recording.layers.get(layer.id);
    if (row === undefined) {
      row = {
        layerId: layer.id,
        name: layer.name,
        kind: layer.kind,
        blendMode: layer.blendMode,
        cells: {},
      };
      recording.layers.set(layer.id, row);
    }
    row.cells[attribute] = { weight, gives, result };
  }

  /** A stage after the Layers ran; kept only when it changed the value. */
  stage(
    ref: string,
    attribute: string,
    stage: TraceStageKind,
    before: ParameterValue | undefined,
    after: ParameterValue | undefined,
    gives?: ParameterValue,
    label?: string,
  ): void {
    const recording = this.#recordings.get(ref);
    if (recording === undefined || after === undefined) return;
    if (before !== undefined && sameValue(before, after)) return;
    let cells = recording.stages.get(stage);
    if (cells === undefined) {
      cells = {};
      recording.stages.set(stage, cells);
    }
    cells[attribute] = {
      ...(gives === undefined ? {} : { gives }),
      ...(label === undefined ? {} : { label }),
      result: after,
    };
  }

  /** Resolve is done: these are the values it returns. */
  end(values: ReadonlyMap<string, ParameterValues>): void {
    for (const [ref, recording] of this.#recordings) {
      const own = values.get(ref);
      if (own !== undefined) recording.value = pick(own, recording.attributes);
    }
  }

  /** Settle ran on Resolve's values: whatever it changed is its row. */
  settle(
    before: ReadonlyMap<string, ParameterValues>,
    after: ReadonlyMap<string, ParameterValues>,
  ): void {
    if (before === after) return;
    for (const [ref, recording] of this.#recordings) {
      const own = after.get(ref);
      if (own === undefined) continue;
      for (const attribute of recording.attributes)
        this.stage(
          ref,
          attribute,
          "settle",
          before.get(ref)?.[attribute],
          own[attribute],
        );
      recording.value = pick(own, recording.attributes);
    }
  }

  /**
   * The trace of one target: undefined when this recorder was not made for
   * it, null when its Element did not exist this frame.
   */
  trace(target: TraceTarget): ParameterTrace | null | undefined {
    const recording = this.#recordings.get(target.element);
    if (recording === undefined) return undefined;
    const asked = target.attributes.filter(isAttributeKey);
    if (asked.some((attribute) => !recording.attributes.has(attribute)))
      return undefined;
    const defaults = recording.defaults;
    if (defaults === undefined) return null;
    const wanted = new Set<string>(asked);
    const attributes = Object.keys(defaults).filter((key) => wanted.has(key));
    const layers: TraceLayer[] = [];
    for (const row of [...recording.layers.values()].reverse()) {
      const cells = pick(row.cells, wanted);
      if (Object.keys(cells).length > 0) layers.push({ ...row, cells });
    }
    const stages: TraceStage[] = [];
    for (const stage of TRACE_STAGES) {
      const cells = pick(recording.stages.get(stage) ?? {}, wanted);
      if (Object.keys(cells).length > 0) stages.push({ stage, cells });
    }
    return {
      element: target.element,
      attributes,
      value: pick(recording.value, wanted),
      stages,
      scene: this.#scene,
      layers,
      defaults: pick(defaults, wanted),
    };
  }
}

function pick<TValue>(
  record: Readonly<Record<string, TValue | undefined>>,
  keys: ReadonlySet<string>,
): Record<string, TValue> {
  const result: Record<string, TValue> = {};
  for (const [key, value] of Object.entries(record))
    if (keys.has(key) && value !== undefined) result[key] = value;
  return result;
}

function sameValue(a: ParameterValue, b: ParameterValue): boolean {
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, index) => item === b[index]);
  return a === b;
}
