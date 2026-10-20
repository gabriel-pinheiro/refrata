import type { DocumentView } from "@refrata/client";
import {
  locateElement,
  type Document,
  type LocatedElement,
} from "@refrata/core";

import { PanelHeader } from "@/components/panel-header";
import { Button } from "@/components/ui/button";
import { useDocumentPath } from "@/lib/client";
import { cn } from "@/lib/utils";
import { useSelection } from "@/selection/selection";

import { toggleColumn } from "./trace-columns";
import { useTracePin, type TracePin } from "./trace-pin";
import { TraceTable } from "./trace-table";
import { useTrace, useTraceStream } from "./use-trace";

/**
 * The Parameter Trace tab: the pinned Element's name, a chip per Parameter
 * to show or hide its column, and the trace, live while the tab is open.
 * Nothing pinned, or an Element that is gone, leaves one line saying how
 * to pin one.
 */
export function TraceView({ view }: { readonly view: DocumentView }) {
  const { pin } = useTracePin();
  const fixtures = useDocumentPath<Document["fixtures"]>(view, ["fixtures"]);
  const fixtureTypes = useDocumentPath<Document["fixtureTypes"]>(view, [
    "fixtureTypes",
  ]);
  const located =
    pin === undefined || fixtures === undefined || fixtureTypes === undefined
      ? undefined
      : locateElement({ fixtures, fixtureTypes }, pin.element);
  return (
    <section className="flex h-full min-h-0 flex-col">
      <PanelHeader>Parameter Trace</PanelHeader>
      {pin === undefined || located === undefined ? (
        <p className="p-3 text-xs text-muted-foreground">
          Use Trace on a Parameter in the inspector to see every Layer that
          shapes its value.
        </p>
      ) : (
        <Pinned view={view} pin={pin} located={located} />
      )}
    </section>
  );
}

function Pinned({
  view,
  pin,
  located,
}: {
  readonly view: DocumentView;
  readonly pin: TracePin;
  readonly located: LocatedElement;
}) {
  const { setAttributes } = useTracePin();
  const { select } = useSelection();
  const { fixture, element } = located;
  const available = Object.keys(element.parameters);
  const columns = pin.attributes.filter((key) => available.includes(key));
  useTraceStream(view, pin.element, columns);
  const trace = useTrace(view);
  return (
    <div className="min-h-0 flex-1 overflow-auto p-3">
      <div className="mb-2.5 flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-semibold">
          {fixture.name}
          {element.parentKey !== null && (
            <>
              <span className="px-1 font-normal text-muted-foreground">/</span>
              {element.name}
            </>
          )}
        </span>
        <div className="flex flex-wrap gap-1">
          {available.map((key) => {
            const on = columns.includes(key);
            return (
              <Button
                key={key}
                size="xs"
                variant={on ? "secondary" : "outline"}
                className={cn("rounded-full", !on && "text-muted-foreground")}
                aria-pressed={on}
                onClick={() =>
                  setAttributes(toggleColumn(columns, key, available))
                }
              >
                {element.parameters[key as keyof typeof element.parameters]
                  ?.definition.label ?? key}
              </Button>
            );
          })}
        </div>
      </div>
      {columns.length > 0 && trace?.element === pin.element && (
        <TraceTable
          trace={trace}
          element={element}
          onSelectLayer={(id) => select({ kind: "layer", id })}
        />
      )}
    </div>
  );
}
