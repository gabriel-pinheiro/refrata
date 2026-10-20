import { locateElement, targetLabel, type ParameterTrace } from "@refrata/core";
import type { Command } from "commander";

import type { Cli } from "../cli.ts";
import { resolveId } from "../names.ts";
import { formatTrace } from "../trace-lines.ts";

/** The Parameter Trace from the shell: Studio's tab, once, as a snapshot. */
export function registerTrace(program: Command, cli: Cli): void {
  program
    .command("trace <element> [attribute...]")
    .description(
      "Show why Parameters of a Fixture or one Element (<fixture>/<key>) have their value: the final Parameter Value, then Settle, Swatch, Highlight, Master and Range when they changed it, then every Layer of the playing Scene that gave it a value topmost first, with the Weight it was blended at, what it gave and the result, then the Default. Attributes are keys (color dimmer). A snapshot of the next output frame; Studio's Parameter Trace tab is the live view.",
    )
    .action((element: string, attributes: string[]) =>
      cli.withDocument(async (client, summary) => {
        const { document } = await cli.replica(client, summary.id);
        const slash = element.indexOf("/");
        const fixture = slash === -1 ? element : element.slice(0, slash);
        const key = slash === -1 ? "root" : element.slice(slash + 1);
        const ref = `${resolveId(document, "fixtures", fixture)}/${key}`;
        const located = locateElement(document, ref);
        if (located === undefined)
          throw new Error(`Fixture “${fixture}” has no Element “${key}”.`);
        const name = targetLabel(document, ref);
        const keys = Object.keys(located.element.parameters);
        if (attributes.length === 0)
          throw new Error(
            `Name the Parameters to trace; ${name} has ${keys.join(", ")}.`,
          );
        const unknown = attributes.find(
          (attribute) => !keys.includes(attribute),
        );
        if (unknown !== undefined)
          throw new Error(
            `${name} has no Parameter “${unknown}”; it has ${keys.join(", ")}.`,
          );
        const { trace } = await client.request<{
          trace: ParameterTrace | null;
        }>("parameter.trace", {
          documentId: summary.id,
          element: ref,
          attributes,
        });
        if (trace === null)
          throw new Error(`${name} is gone from the Installation.`);
        cli.print(trace, () => formatTrace(name, trace));
      }),
    );
}
