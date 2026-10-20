import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useCenterTab } from "@/workspace/center-tab";

import { startingColumns } from "./trace-columns";

/** What the Parameter Trace is pinned to: an Element reference and the columns shown. */
export interface TracePin {
  readonly element: string;
  readonly attributes: readonly string[];
}

interface TracePinState {
  readonly pin: TracePin | undefined;
  /** A Trace press: pins the Element with the pressed Parameter's columns and opens the tab. */
  readonly trace: (
    element: string,
    attribute: string,
    available: readonly string[],
  ) => void;
  readonly setAttributes: (attributes: readonly string[]) => void;
}

const Context = createContext<TracePinState | undefined>(undefined);

/**
 * The Parameter Trace's pin, Studio-local and never saved. Held above the
 * columns, so the inspector's Trace button can set it, and kept while the
 * Selection or the tab changes; the next Trace press replaces it.
 */
export function TracePinProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { show } = useCenterTab();
  const [pin, setPin] = useState<TracePin | undefined>(undefined);
  const trace = useCallback(
    (element: string, attribute: string, available: readonly string[]) => {
      setPin({ element, attributes: startingColumns(attribute, available) });
      show("trace");
    },
    [show],
  );
  const setAttributes = useCallback(
    (attributes: readonly string[]) =>
      setPin((previous) =>
        previous === undefined ? undefined : { ...previous, attributes },
      ),
    [],
  );
  const state = useMemo(
    () => ({ pin, trace, setAttributes }),
    [pin, trace, setAttributes],
  );
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useTracePin(): TracePinState {
  const state = useContext(Context);
  if (state === undefined)
    throw new Error("useTracePin needs a TracePinProvider.");
  return state;
}
