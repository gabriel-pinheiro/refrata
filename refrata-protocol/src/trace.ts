import {
  BlendModeSchema,
  ParameterValueSchema,
  TRACE_STAGES,
} from "@refrata/core";
import { z } from "zod";

const Cells = <TCell extends z.ZodType>(cell: TCell) =>
  z.record(z.string().min(1), cell);

/**
 * A Parameter Trace as the runtime sends it: the final Parameter Value,
 * the stages after the Layers that changed it, the playing Scene's Layers
 * that gave it a value topmost first, and the Defaults, for one Element and
 * the asked Attributes it has.
 */
export const ParameterTraceSchema = z
  .object({
    element: z.string().min(1),
    attributes: z.array(z.string().min(1)),
    value: Cells(ParameterValueSchema),
    stages: z.array(
      z
        .object({
          stage: z.enum(TRACE_STAGES),
          cells: Cells(
            z
              .object({
                gives: ParameterValueSchema.optional(),
                label: z.string().optional(),
                result: ParameterValueSchema,
              })
              .strict(),
          ),
        })
        .strict(),
    ),
    scene: z.object({ id: z.string(), name: z.string() }).strict().nullable(),
    layers: z.array(
      z
        .object({
          layerId: z.string().min(1),
          name: z.string(),
          kind: z.enum(["look", "visual"]),
          blendMode: BlendModeSchema,
          cells: Cells(
            z
              .object({
                weight: z.number(),
                gives: ParameterValueSchema,
                result: ParameterValueSchema,
              })
              .strict(),
          ),
        })
        .strict(),
    ),
    defaults: Cells(ParameterValueSchema),
  })
  .strict();
export type ParameterTraceValues = z.infer<typeof ParameterTraceSchema>;
