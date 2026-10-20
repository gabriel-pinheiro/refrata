import type { Color, ParameterDefinition, ParameterValue } from "@refrata/core";

import {
  colorToHex,
  displayUnit,
  formatNumber,
} from "@/inspector/fields/address-format";
import { ValueWithUnit } from "@/inspector/fields/editable-readout";
import { cn } from "@/lib/utils";

/**
 * One value of the Parameter Trace, formatted as the inspector formats it:
 * a number in its units, with a small bar for a 0 to 1 range when `bar`, a
 * colour as a swatch and its hex, a choice by its label.
 */
export function TraceValue({
  definition,
  value,
  bar = false,
  muted = false,
  label,
}: {
  readonly definition: ParameterDefinition;
  readonly value: ParameterValue;
  readonly bar?: boolean;
  readonly muted?: boolean;
  /** Shown after a colour, as a swatch's name. */
  readonly label?: string | undefined;
}) {
  const tone = muted ? "text-muted-foreground" : "text-foreground";
  if (definition.kind === "number" && typeof value === "number") {
    const unit = definition.min === 0 && definition.max === 1;
    return (
      <span className={cn("flex items-center gap-1.5 tabular-nums", tone)}>
        {bar && unit && (
          <span className="h-1.5 w-8 flex-none overflow-hidden rounded-full bg-input">
            <span
              className="block h-full bg-foreground/80"
              style={{
                width: `${String(Math.min(1, Math.max(0, value)) * 100)}%`,
              }}
            />
          </span>
        )}
        <span>
          <ValueWithUnit
            text={formatNumber(value, definition)}
            unit={displayUnit(definition)}
          />
        </span>
      </span>
    );
  }
  if (Array.isArray(value)) {
    const hex = colorToHex(value as Color);
    return (
      <span className={cn("flex items-center gap-1.5", tone)}>
        <span
          className="size-3.5 flex-none rounded-[3px] border border-input"
          style={{ background: hex }}
        />
        <span className="font-mono text-[0.6875rem] uppercase">{hex}</span>
        {label !== undefined && <span>{label}</span>}
      </span>
    );
  }
  if (definition.kind === "choice")
    return (
      <span className={tone}>
        {definition.options.find((option) => option.value === value)?.label ??
          String(value)}
      </span>
    );
  if (typeof value === "boolean")
    return <span className={tone}>{value ? "On" : "Off"}</span>;
  return <span className={tone}>{String(value)}</span>;
}

/** A Layer's weight in a cell, as a percent. */
export function TraceWeight({ weight }: { readonly weight: number }) {
  return (
    <span className="text-muted-foreground tabular-nums">
      <ValueWithUnit text={String(Math.round(weight * 100))} unit="%" />
    </span>
  );
}
