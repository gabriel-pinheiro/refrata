import {
  flattenTree,
  macroRepeats,
  qualifiedName,
  type Document,
  type Macro,
} from "@refrata/core";
import type { CommandResult } from "@refrata/protocol";
import type { Command } from "commander";

import type { Cli } from "../cli.ts";
import { liveStatus } from "../live-status.ts";
import { resolveAddressNames, resolveId } from "../names.ts";
import { formatCommandResult } from "../result.ts";
import {
  describeController,
  describeMacro,
  type TreeNode,
  formatTreeNodes,
  treeNodes,
} from "../tree-nodes.ts";

import { describeRepeat, repeatStatus } from "./repeat.ts";

function withRepeats(document: Document, nodes: readonly TreeNode<Macro>[]) {
  return nodes.map((node): MacroListing => ({
    ...node,
    children: withRepeats(document, node.children),
    ...(node.kind === "macro" && {
      repeats: macroRepeats(document.repeats, node.id).map((repeat) =>
        repeatStatus(document, repeat),
      ),
    }),
  }));
}

type MacroListing = TreeNode<Macro> & {
  readonly children: readonly MacroListing[];
  readonly repeats?: readonly ReturnType<typeof repeatStatus>[];
};

function macroLines(nodes: readonly MacroListing[], depth = 0): string[] {
  const indent = "  ".repeat(depth);
  return nodes.flatMap((node) => [
    indent + describeMacro(node),
    ...(node.repeats ?? []).map(
      (repeat) => indent + "  " + describeRepeat(repeat),
    ),
    ...macroLines(node.children, depth + 1),
  ]);
}

export function registerTree(program: Command, cli: Cli): void {
  program
    .command("controllers")
    .description("List the Controllers in their Groups, with their values.")
    .action(() =>
      cli.withDocument(async (client, summary) => {
        const { document } = await cli.replica(client, summary.id);
        const nodes = treeNodes(document.controllers);
        cli.print(nodes, () =>
          formatTreeNodes(nodes, describeController).join("\n"),
        );
      }),
    );

  program
    .command("osc")
    .description(
      "List the OSC tree a hub such as Chataigne binds to: one leaf per Controller (float 0–1 or RGBA colour) per Macro (impulse), and per Repeat (boolean), with their qualified names. The fixed /tempo branch carries BPM, Tap, Resync, Beat and Count.",
    )
    .action(() =>
      cli.withDocument(async (client, summary) => {
        const { document, view } = await cli.replica(client, summary.id);
        const live = liveStatus(view.liveState.get());
        const leaves = [
          ...flattenTree(document.controllers).flatMap((controller) =>
            controller.kind === "group"
              ? []
              : [
                  {
                    path: `/controller/${controller.id}`,
                    type: controller.kind === "number" ? "f" : "r",
                    description: qualifiedName(
                      document.controllers,
                      controller,
                    ),
                    value: controller.value,
                  },
                ],
          ),
          ...flattenTree(document.macros).flatMap((macro) =>
            macro.kind === "group"
              ? []
              : [
                  {
                    path: `/macro/${macro.id}`,
                    type: "I",
                    description: qualifiedName(document.macros, macro),
                  },
                  ...macroRepeats(document.repeats, macro.id).map((repeat) => {
                    const value =
                      document.operational.repeats[repeat.id] === true;
                    return {
                      path: `/repeat/${repeat.id}`,
                      type: value ? "T" : "F",
                      description: `${qualifiedName(document.macros, macro)} · ${repeat.name}`,
                      value,
                    };
                  }),
                ],
          ),
          {
            path: "/tempo/bpm",
            type: "f",
            description: "BPM",
            value: document.installation.tempo.bpm,
          },
          { path: "/tempo/tap", type: "I", description: "Tap" },
          { path: "/tempo/resync", type: "I", description: "Resync" },
          { path: "/tempo/beat", type: "T", description: "Beat" },
          { path: "/tempo/count", type: "i", description: "Count" },
        ];
        cli.print({ osc: live.osc, leaves }, () =>
          [
            live.osc.port === null
              ? "OSC is off"
              : `OSC and OSCQuery on port ${String(live.osc.port)}`,
            ...leaves.map(
              (leaf) =>
                `${leaf.path.padEnd(48)} ${leaf.type}  ${leaf.description}${"value" in leaf ? `  ${JSON.stringify(leaf.value)}` : ""}`,
            ),
          ].join("\n"),
        );
      }),
    );

  const macros = program
    .command("macros")
    .description("List the Macros in their Groups (the default), or add one.");

  macros
    .command("list", { isDefault: true })
    .description(
      "List the Macros in their Groups, with their action counts, Run Mode and Repeats.",
    )

    .action(() =>
      cli.withDocument(async (client, summary) => {
        const { document } = await cli.replica(client, summary.id);
        const nodes = withRepeats(document, treeNodes(document.macros));
        cli.print(nodes, () => macroLines(nodes).join("\n"));
      }),
    );

  macros
    .command("add <name>")
    .description(
      "Add a Macro, with a trigger action per --trigger: what a hub's button needs to play a Scene (scene/Chorus/play) or fire a Cue (layer/Chase/cue/step). Other actions go in with run macro.actions.add.",
    )
    .option(
      "--trigger <address...>",
      "a trigger Address the Macro fires, ids or names",
    )
    .option("--group <group>", "the Macro Group to add into, id or name")
    .action((name: string, options: { trigger?: string[]; group?: string }) =>
      cli.withDocument(async (client, summary) => {
        const { document } = await cli.replica(client, summary.id);
        const reply = await client.command<CommandResult>(
          summary.id,
          "macro.create",
          {
            name,
            ...(options.group === undefined
              ? {}
              : { parentId: resolveId(document, "macros", options.group) }),
            actions: (options.trigger ?? []).map((address) => ({
              kind: "trigger",
              address: resolveAddressNames(document, address),
            })),
          },
        );
        const result = await cli.named(client, summary.id, reply);
        cli.print(result, () => formatCommandResult(result, "macro.create"));
      }),
    );
}
