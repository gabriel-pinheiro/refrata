import { z, type ZodType } from "zod";

import {
  generateId,
  type Id,
  type ControllerId,
  type InstallationId,
  type MacroId,
} from "../ids.ts";
import { ColorSchema } from "../parameters.ts";
import { settings } from "../settings.ts";
import { DEFAULT_ORDER_KEY } from "./order.ts";
import { RepeatSchema, type Repeat } from "./repeats.ts";
import { DEFAULT_TEMPO, TempoSchema } from "./tempo.ts";
import {
  FixtureSchema,
  OutputSchema,
  StoredFixtureTypeSchema,
  UniverseSchema,
  type Fixture,
  type Output,
  type StoredFixtureType,
  type Universe,
} from "./rig.ts";
import {
  FixtureSetSchema,
  LayerSchema,
  SceneSchema,
  type FixtureSet,
  type Layer,
  type Scene,
} from "./composition.ts";
import { LinkSchema, type Link } from "./links.ts";
import { PresetSchema, type Preset } from "./preset.ts";

export {
  LinkSchema,
  isControllerLink,
  isPresetLink,
  type ControllerLink,
  type Link,
  type LinkAnchors,
  type PresetLink,
} from "./links.ts";

/**
 * A Document is one Installation as normalized entity tables. Every table is
 * keyed by entity id; order, where it matters, is an explicit field on the
 * entity. Patches address any value by path (`["controllers", id, "name"]`),
 * so deltas on the wire are per property, never per Installation.
 *
 * `operational` holds live state (Blackout) that is replicated like everything
 * else but never written to the file.
 */

const EntityName = z.string().trim().min(1).max(120);

/**
 * The TypeScript type of an entity: its Zod schema's output with the `id`
 * narrowed to the entity's branded id. Schemas keep `id` as a plain string
 * because ids arrive from files and the wire as text.
 */
export type Entity<TSchema extends ZodType, TId extends Id<string>> = Branded<
  z.infer<TSchema>,
  TId
>;
/** Distributes over unions, so a discriminated entity keeps its variants. */
type Branded<TValue, TId> = TValue extends unknown
  ? Omit<TValue, "id"> & { readonly id: TId }
  : never;

export const InstallationSchema = z
  .object({
    id: z.string().min(1),
    name: EntityName,
    /** The Scene the Outputs render, or null for Defaults (dark). Saved, so a reopened file is still playing. */
    activeScene: z.string().min(1).nullable().default(null),
    /** The grand master: scales every `dimmer` after Resolve, 0 to 1. */
    master: z.number().min(0).max(1).default(1),
    /** The Output Delay: how long every DMX Frame is held before the Outputs send it, in milliseconds. */
    outputDelayMs: z.number().min(0).max(settings.output.maxDelayMs).default(0),
    tempo: TempoSchema.default(DEFAULT_TEMPO),
  })
  .strict();
export type Installation = Entity<typeof InstallationSchema, InstallationId>;

/** Fields every Controller has, whatever its kind. */
const ControllerBase = {
  id: z.string().min(1),
  name: EntityName,
  /** The Group containing the Controller, or null at the section's root. */
  parentId: z.string().min(1).nullable(),
  /** Position among the Controllers of the same parent. */
  order: z.string().min(1).default(DEFAULT_ORDER_KEY),
};

export const CONTROLLER_KINDS = ["number", "color", "group"] as const;
export type ControllerKind = (typeof CONTROLLER_KINDS)[number];

/**
 * A Controller is one Installation-wide value that Parameter Links spread
 * over many Addresses: a Number Controller holds 0 to 1, a Color Controller
 * a color. Its value is part of the file, so a Color Controller doubles as a
 * saved palette entry. A Group only arranges Controllers in the navigator.
 */
export const ControllerSchema = z.discriminatedUnion("kind", [
  z
    .object({
      ...ControllerBase,
      kind: z.literal("number"),
      value: z.number().min(0).max(1),
    })
    .strict(),
  z
    .object({ ...ControllerBase, kind: z.literal("color"), value: ColorSchema })
    .strict(),
  z.object({ ...ControllerBase, kind: z.literal("group") }).strict(),
]);
export type Controller = Entity<typeof ControllerSchema, ControllerId>;
export type NumberController = Extract<Controller, { kind: "number" }>;
export type ColorController = Extract<Controller, { kind: "color" }>;

/** Fields every Macro has, whatever its kind. */
const MacroBase = {
  id: z.string().min(1),
  name: EntityName,
  /** The Group containing the Macro, or null at the section's root. */
  parentId: z.string().min(1).nullable(),
  /** Position among the Macros of the same parent. */
  order: z.string().min(1).default(DEFAULT_ORDER_KEY),
};

export const MACRO_KINDS = ["macro", "group"] as const;
export type MacroKind = (typeof MACRO_KINDS)[number];

/** What an Address can hold: a number, a switch, a choice's value or a color. */
export const AddressValueSchema = z.union([
  z.number(),
  z.boolean(),
  z.string(),
  ColorSchema,
]);

/**
 * An action's Chance: the probability, 0 to 1, that it fires once its
 * Macro's Run Mode picked it. Absent means always.
 */
export const ChanceSchema = z.number().min(0).max(1);

/** Fields every action has, whatever its kind. */
const ActionBase = {
  id: z.string().min(1),
  address: z.string().min(1),
  chance: ChanceSchema.optional(),
};

/**
 * One step of a Macro, on one Address: `set` writes a value, `toggle` flips
 * a boolean, `trigger` fires a trigger Address such as another Macro's run.
 */
export const MacroActionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      ...ActionBase,
      kind: z.literal("set"),
      value: AddressValueSchema,
    })
    .strict(),
  z.object({ ...ActionBase, kind: z.literal("toggle") }).strict(),
  z.object({ ...ActionBase, kind: z.literal("trigger") }).strict(),
]);
/** Action ids are plain strings: unique within their Macro, never a table key. */
export type MacroAction = z.infer<typeof MacroActionSchema>;
export type MacroActionKind = MacroAction["kind"];

/**
 * How a Macro's run chooses among its actions: `all` runs every one, `one`
 * picks one at random, `some` picks `count` at random, `sequence` runs the
 * next one in order each time and wraps.
 */
export const RUN_MODES = ["all", "one", "some", "sequence"] as const;
export type RunMode = (typeof RUN_MODES)[number];

/**
 * A Macro is a named, ordered list of actions run as one performance step
 * from its trigger Address `macro/<id>/run`: a look, a hit, a state. Its
 * Run Mode says which actions a run picks; `count` is how many when the
 * mode is `some`, kept while another mode is on. A Group only arranges
 * Macros in the navigator.
 */
export const MacroSchema = z.discriminatedUnion("kind", [
  z
    .object({
      ...MacroBase,
      kind: z.literal("macro"),
      actions: z.array(MacroActionSchema),
      mode: z.enum(RUN_MODES).default("all"),
      count: z.number().int().min(1).default(1),
    })
    .strict(),
  z.object({ ...MacroBase, kind: z.literal("group") }).strict(),
]);
export type Macro = Entity<typeof MacroSchema, MacroId>;
export type RunnableMacro = Extract<Macro, { kind: "macro" }>;

/**
 * The DMX Tester: raw bytes held over one range of one Universe, written
 * onto the encoded frame after everything, to learn what a
 * device's channels do before its Fixture Type exists. `values` has one
 * entry per channel from `address` up; null means that channel is released
 * and shows the frame underneath. Held by a client and dropped by the
 * runtime when nobody touches it for `settings.tester.timeoutMs`.
 */
export const TesterSchema = z
  .object({
    universeId: z.string().min(1),
    /** First channel of the range, 1 to 512. */
    address: z.number().int().min(1).max(512),
    values: z.array(z.number().int().min(0).max(255).nullable()).min(1),
  })
  .strict();
export type Tester = z.infer<typeof TesterSchema>;

export const OperationalSchema = z
  .object({
    blackout: z.boolean(),
    /** Held highlights by Element reference (`<fixtureId>/<key>`); true while held. */
    highlight: z.record(z.string(), z.boolean()),
    /** Running Actions by `<fixtureId>/<actionKey>`; true while the Runtime holds the byte. */
    actions: z.record(z.string(), z.boolean()),
    tester: TesterSchema.nullable(),
    /**
     * Where each Sequence Macro is, by Macro id: the index of the action
     * its next run fires. Show state, so every Macro starts at the top
     * when the document opens; read modulo the action count, so editing
     * the list never breaks it.
     */
    sequence: z.record(z.string(), z.number().int().nonnegative()),
    repeats: z.record(z.string(), z.literal(true)),
  })
  .strict();
export type Operational = z.infer<typeof OperationalSchema>;

export type Table<TEntity extends { readonly id: string }> = Readonly<
  Record<string, TEntity>
>;

export const DocumentSchema = z
  .object({
    installation: InstallationSchema,
    universes: z.record(z.string(), UniverseSchema),
    outputs: z.record(z.string(), OutputSchema),
    fixtureTypes: z.record(z.string(), StoredFixtureTypeSchema),
    fixtures: z.record(z.string(), FixtureSchema),
    fixtureSets: z.record(z.string(), FixtureSetSchema),
    scenes: z.record(z.string(), SceneSchema),
    layers: z.record(z.string(), LayerSchema),
    controllers: z.record(z.string(), ControllerSchema),
    presets: z.record(z.string(), PresetSchema),
    links: z.record(z.string(), LinkSchema),
    macros: z.record(z.string(), MacroSchema),
    repeats: z.record(z.string(), RepeatSchema),
    operational: OperationalSchema,
  })
  .strict();

export interface Document {
  readonly installation: Installation;
  readonly universes: Table<Universe>;
  readonly outputs: Table<Output>;
  readonly fixtureTypes: Table<StoredFixtureType>;
  readonly fixtures: Table<Fixture>;
  readonly fixtureSets: Table<FixtureSet>;
  readonly scenes: Table<Scene>;
  readonly layers: Table<Layer>;
  readonly controllers: Table<Controller>;
  readonly presets: Table<Preset>;
  readonly links: Table<Link>;
  readonly macros: Table<Macro>;
  readonly repeats: Table<Repeat>;
  readonly operational: Operational;
}

/** Entity table schemas, keyed by the table's name in the Document. */
export const TABLE_SCHEMAS = {
  universes: UniverseSchema,
  outputs: OutputSchema,
  fixtureTypes: StoredFixtureTypeSchema,
  fixtures: FixtureSchema,
  fixtureSets: FixtureSetSchema,
  scenes: SceneSchema,
  layers: LayerSchema,
  controllers: ControllerSchema,
  presets: PresetSchema,
  links: LinkSchema,
  macros: MacroSchema,
  repeats: RepeatSchema,
} as const;
export type TableName = keyof typeof TABLE_SCHEMAS;

/** Tables whose entities carry an `order` key and can be rearranged. */
export const ORDERED_TABLES = [
  "universes",
  "fixtures",
  "fixtureSets",
  "scenes",
  "layers",
  "controllers",
  "presets",
  "macros",
  "repeats",
] as const satisfies readonly TableName[];
export type OrderedTableName = (typeof ORDERED_TABLES)[number];

/**
 * Ordered tables whose entities are children: siblings share the values of
 * these fields, and order keys and names are unique only among siblings.
 */
export const PARENT_FIELDS: Partial<
  Record<OrderedTableName, readonly string[]>
> = {
  fixtures: ["parentId"],
  fixtureSets: ["parentId"],
  layers: ["sceneId", "parentId"],
  controllers: ["parentId"],
  presets: ["parentId"],
  macros: ["parentId"],
  repeats: ["macroId"],
};

/** The entities of `table` that share `entity`'s parent, `entity` included. */
export function siblingsOf<TEntity extends { readonly id: string }>(
  tableName: OrderedTableName,
  table: Table<TEntity>,
  entity: TEntity,
): Table<TEntity> {
  const fields = PARENT_FIELDS[tableName];
  if (fields === undefined) return table;
  const record = entity as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(table).filter(([, candidate]) =>
      fields.every(
        (field) =>
          (candidate as Record<string, unknown>)[field] === record[field],
      ),
    ),
  );
}

export const defaultOperational: Operational = {
  blackout: false,
  highlight: {},
  actions: {},
  tester: null,
  sequence: {},
  repeats: {},
};

/** The name of the Universe every new Installation starts with. */
export const FIRST_UNIVERSE_NAME = "Universe 1";

/** A new Installation has one Universe, so adding a Fixture needs no setup step. */
export function emptyDocument(name: string): Document {
  const universeId = generateId("universe");
  return {
    installation: {
      id: generateId("installation"),
      name,
      activeScene: null,
      master: 1,
      outputDelayMs: 0,
      tempo: { ...DEFAULT_TEMPO },
    },
    universes: {
      [universeId]: {
        id: universeId,
        name: FIRST_UNIVERSE_NAME,
        order: DEFAULT_ORDER_KEY,
      },
    },
    outputs: {},
    fixtureTypes: {},
    fixtures: {},
    fixtureSets: {},
    scenes: {},
    layers: {},
    controllers: {},
    presets: {},
    links: {},
    macros: {},
    repeats: {},
    operational: defaultOperational,
  };
}

export function tableEntries<TEntity extends { readonly id: string }>(
  table: Table<TEntity>,
): readonly TEntity[] {
  return Object.values(table);
}
