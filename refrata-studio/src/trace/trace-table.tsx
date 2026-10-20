import {
  BLEND_MODE_LABELS,
  TRACE_STAGE_LABELS,
  type Element,
  type ParameterDefinition,
} from "@refrata/core";
import type { ParameterTraceValues } from "@refrata/protocol";
import { Fragment, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { layerIcons } from "@/entities/layer/layer-icons";
import { cn } from "@/lib/utils";

import { TraceValue, TraceWeight } from "./trace-value";

type Cells = readonly (readonly [ReactNode, ReactNode, ReactNode])[];

/**
 * The Parameter Trace as a table, topmost first: the final Parameter
 * Value, the stages after the Layers that changed it, the playing Scene's
 * Layers that gave it a value, and the Default, with Weight, Gives and
 * Result per Parameter. Clicking a Layer row selects that Layer.
 */
export function TraceTable({
  trace,
  element,
  onSelectLayer,
}: {
  readonly trace: ParameterTraceValues;
  readonly element: Element;
  readonly onSelectLayer: (layerId: string) => void;
}) {
  const columns = trace.attributes.flatMap((attribute) => {
    const definition =
      element.parameters[attribute as keyof Element["parameters"]]?.definition;
    return definition === undefined ? [] : [{ attribute, definition }];
  });
  const cells = (
    cell: (
      attribute: string,
      definition: ParameterDefinition,
    ) => readonly [ReactNode, ReactNode, ReactNode],
  ): Cells =>
    columns.map(({ attribute, definition }) => cell(attribute, definition));
  const result = (
    definition: ParameterDefinition,
    value: ParameterTraceValues["value"][string] | undefined,
  ): ReactNode =>
    value === undefined ? null : (
      <TraceValue definition={definition} value={value} bar />
    );
  const span = 1 + columns.length * 4;
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr>
          <th />
          {columns.map(({ attribute, definition }) => (
            <Fragment key={attribute}>
              <th className="w-3" />
              <th
                colSpan={3}
                className="border-b px-2 pb-0.5 text-left font-medium"
              >
                {definition.label}
              </th>
            </Fragment>
          ))}
        </tr>
        <tr className="text-[0.6875rem] text-muted-foreground">
          <th />
          {columns.map(({ attribute }) => (
            <Fragment key={attribute}>
              <th className="w-3" />
              <th className="px-2 py-1 text-left font-medium">Weight</th>
              <th className="px-2 py-1 text-left font-medium">Gives</th>
              <th className="px-2 py-1 text-left font-medium">Result</th>
            </Fragment>
          ))}
        </tr>
      </thead>
      <tbody>
        <Row
          label="Parameter Value"
          final
          cells={cells((attribute, definition) => [
            null,
            null,
            result(definition, trace.value[attribute]),
          ])}
        />
        {trace.stages.length > 0 && <Group span={span}>After the Layers</Group>}
        {trace.stages.map(({ stage, cells: stageCells }) => (
          <Row
            key={stage}
            label={TRACE_STAGE_LABELS[stage]}
            cells={cells((attribute, definition) => {
              const cell = stageCells[attribute];
              if (cell === undefined) return [null, null, null];
              return [
                null,
                cell.gives === undefined ? null : (
                  <TraceValue
                    definition={definition}
                    value={cell.gives}
                    label={cell.label}
                    muted
                  />
                ),
                result(definition, cell.result),
              ];
            })}
          />
        ))}
        {trace.scene !== null && (
          <Group span={span}>
            {trace.scene.name}
            <span className="ml-1.5 tracking-normal normal-case opacity-60">
              playing
            </span>
          </Group>
        )}
        {trace.layers.map((layer) => {
          const Icon = layerIcons[layer.kind];
          return (
            <Row
              key={layer.layerId}
              onClick={() => onSelectLayer(layer.layerId)}
              label={
                <span className="flex items-center gap-1.5">
                  <Icon className="size-3.5 flex-none text-muted-foreground" />
                  <span className="truncate">{layer.name}</span>
                  <Badge
                    variant="outline"
                    className="h-4 px-1.5 text-[0.625rem] text-muted-foreground"
                  >
                    {BLEND_MODE_LABELS[layer.blendMode]}
                  </Badge>
                </span>
              }
              cells={cells((attribute, definition) => {
                const cell = layer.cells[attribute];
                if (cell === undefined)
                  return [
                    null,
                    <span key="none" className="text-muted-foreground/50">
                      none
                    </span>,
                    null,
                  ];
                return [
                  <TraceWeight key="weight" weight={cell.weight} />,
                  <TraceValue
                    key="gives"
                    definition={definition}
                    value={cell.gives}
                    muted
                  />,
                  result(definition, cell.result),
                ];
              })}
            />
          );
        })}
        <Row
          label={<span className="text-muted-foreground">Default</span>}
          cells={cells((attribute, definition) => [
            null,
            null,
            result(definition, trace.defaults[attribute]),
          ])}
        />
      </tbody>
    </table>
  );
}

function Row({
  label,
  cells,
  final = false,
  onClick,
}: {
  readonly label: ReactNode;
  readonly cells: Cells;
  readonly final?: boolean;
  readonly onClick?: (() => void) | undefined;
}) {
  const cell = cn(
    "px-2 py-1.5 whitespace-nowrap",
    final ? "bg-card font-semibold" : "border-t border-foreground/5",
  );
  return (
    <tr
      className={cn(
        onClick !== undefined && "cursor-pointer hover:bg-muted/50",
      )}
      onClick={onClick}
    >
      <td className={cn(cell, "max-w-56", final && "rounded-l-md")}>{label}</td>
      {cells.map(([weight, gives, result], index) => (
        <Fragment key={index}>
          <td className={cell} />
          <td className={cell}>{weight}</td>
          <td className={cell}>{gives}</td>
          <td
            className={cn(
              cell,
              final && index === cells.length - 1 && "rounded-r-md",
            )}
          >
            {result}
          </td>
        </Fragment>
      ))}
    </tr>
  );
}

function Group({
  span,
  children,
}: {
  readonly span: number;
  readonly children: ReactNode;
}) {
  return (
    <tr>
      <td
        colSpan={span}
        className="px-2 pt-3.5 pb-1 text-[0.625rem] tracking-wider text-muted-foreground uppercase"
      >
        {children}
      </td>
    </tr>
  );
}
