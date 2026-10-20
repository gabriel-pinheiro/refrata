import {
  ATTRIBUTES,
  BLEND_MODE_LABELS,
  isAttributeKey,
  TRACE_STAGE_LABELS,
  type ParameterTrace,
  type ParameterValue,
} from "@refrata/core";

import { formatTable } from "./commands/read.ts";
import { formatRowValue, percent } from "./value-lines.ts";

type Cell = readonly [weight: string, gives: string, result: string];

const label = (attribute: string): string =>
  isAttributeKey(attribute) ? ATTRIBUTES[attribute].label : attribute;

/**
 * A Parameter Trace as the CLI prints it: the Element's name, then a table
 * topmost first with Weight, Gives and Result per Parameter: the final
 * Parameter Value, the stages after the Layers that changed it, the
 * playing Scene's Layers that gave it a value, and the Default.
 */
export function formatTrace(name: string, trace: ParameterTrace): string {
  const { attributes } = trace;
  const value = (attribute: string, of: ParameterValue | undefined): string =>
    of === undefined ? "" : formatRowValue(attribute, of);
  const rows: (readonly [string, readonly Cell[]])[] = [
    [
      "Parameter Value",
      attributes.map((a) => ["", "", value(a, trace.value[a])]),
    ],
  ];
  if (trace.stages.length > 0) rows.push(["After the Layers", []]);
  for (const { stage, cells } of trace.stages)
    rows.push([
      `  ${TRACE_STAGE_LABELS[stage]}`,
      attributes.map((a) => {
        const cell = cells[a];
        if (cell === undefined) return ["", "", ""];
        const gives = cell.label ?? value(a, cell.gives);
        return ["", gives, value(a, cell.result)];
      }),
    ]);
  if (trace.scene !== null) rows.push([`${trace.scene.name} playing`, []]);
  for (const layer of trace.layers)
    rows.push([
      `  ${layer.name} (${layer.kind === "look" ? "Look" : "Visual"}, ${BLEND_MODE_LABELS[layer.blendMode]})`,
      attributes.map((a) => {
        const cell = layer.cells[a];
        if (cell === undefined) return ["", "none", ""];
        return [
          percent(cell.weight),
          value(a, cell.gives),
          value(a, cell.result),
        ];
      }),
    ]);
  rows.push([
    "Default",
    attributes.map((a) => ["", "", value(a, trace.defaults[a])]),
  ]);

  const table: (readonly string[])[] = [
    ["", ...attributes.flatMap((a) => [label(a), "", ""])],
    ["", ...attributes.flatMap(() => ["Weight", "Gives", "Result"])],
    ...rows.map(([title, cells]) => [title, ...cells.flat()]),
  ];
  return `${name}\n${formatTable(table)}`;
}
