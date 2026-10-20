import type { DocumentView } from "@refrata/client";
import type { ParameterTraceValues } from "@refrata/protocol";
import { useEffect, useSyncExternalStore } from "react";

import { useClient } from "@/lib/client";

/**
 * Keeps the runtime streaming the Parameter Trace of these Attributes of
 * one Element while the caller is mounted, and stops it on unmount.
 * `attributes` is joined so a new array of the same keys re-sends nothing.
 */
export function useTraceStream(
  view: DocumentView,
  element: string,
  attributes: readonly string[],
): void {
  const client = useClient();
  const joined = attributes.join(" ");
  // Other Attributes re-pin without a stop between, so the old trace stays
  // up until the new one lands; another Element or unmounting stops it.
  useEffect(() => {
    client.trace(
      view.documentId,
      element,
      joined === "" ? [] : joined.split(" "),
    );
  }, [client, view, element, joined]);
  useEffect(
    () => () => client.trace(view.documentId, element, []),
    [client, view, element],
  );
}

/** The latest trace: null while its Element does not exist, undefined until the stream answers. */
export function useTrace(
  view: DocumentView,
): ParameterTraceValues | null | undefined {
  return useSyncExternalStore(
    (listener) => view.subscribeTrace(listener),
    () => view.traceOf(),
  );
}
