import { z } from "zod";

/**
 * Runtime-scoped requests: the document, the Fixture Library and the
 * DMX Tester. These are not Document commands; they manage which Document
 * the runtime has open, or read what the runtime knows and sends. Names and
 * payload schemas live here so the runtime, Studio and CLI agree.
 *
 * A connection whose `welcome` said `documents: "pinned"` is refused
 * `documents.new`, `documents.open`, `documents.close` and a
 * `documents.save` to another path.
 */
export const RuntimeRequestSchemas = {
  /**
   * Replaces the open document with a new, unsaved one: the starter
   * Installation (Universe 1, the Set All, Scene 1 and a lit Look Layer
   * Base on it), or only Universe 1 when `blank`.
   */
  "documents.new": z
    .object({
      name: z.string().trim().min(1).max(120),
      /** Drop unsaved changes of the current document instead of failing. */
      discard: z.boolean().optional(),
      /** Start with only Universe 1 instead of the starter. */
      blank: z.boolean().optional(),
    })
    .strict(),
  /** Replaces the open document with a file. */
  "documents.open": z
    .object({
      /**
       * Absolute path on the runtime's machine. When an autosave newer than
       * the file exists it is loaded instead and the document opens dirty
       * and `recovered`.
       */
      path: z.string().min(1),
      discard: z.boolean().optional(),
    })
    .strict(),
  "documents.save": z
    .object({
      documentId: z.string().min(1),
      /** Save As: a new absolute path on the runtime's machine. */
      path: z.string().min(1).optional(),
    })
    .strict(),
  /** Reload the file as last saved over the open document, dropping autosaves. */
  "documents.revert": z.object({ documentId: z.string().min(1) }).strict(),
  "documents.close": z
    .object({ documentId: z.string().min(1), discard: z.boolean().optional() })
    .strict(),
  /** The Fixture Types of the library; what the Installation holds is in the document. */
  "library.list": z.object({}).strict(),
  /**
   * One Fixture Type of the library by key, the whole file, for a
   * `fixture.create`, `type.import` or `fixture.reload` payload.
   */
  "library.get": z.object({ key: z.string().min(1) }).strict(),
  /** Keeps the DMX Tester's range held: the runtime releases it when nobody touches it for a while. */
  "tester.touch": z.object({ documentId: z.string().min(1) }).strict(),
  /** The DMX Frame a Universe is sending right now, 512 bytes. */
  "dmx.frame": z
    .object({ documentId: z.string().min(1), universeId: z.string().min(1) })
    .strict(),
  /**
   * The Parameter Trace of some Parameters of one Element, from the next
   * output frame: every Layer that gave them a value and what it did, up
   * to the final Parameter Value. Replies `{ trace }`, null when the
   * Element does not exist.
   */
  "parameter.trace": z
    .object({
      documentId: z.string().min(1),
      /** `<fixtureId>/<key>`. */
      element: z.string().min(1),
      attributes: z.array(z.string().min(1)).min(1),
    })
    .strict(),
} as const;

export type RuntimeRequestName = keyof typeof RuntimeRequestSchemas;
export type RuntimeRequestPayload<TName extends RuntimeRequestName> = z.infer<
  (typeof RuntimeRequestSchemas)[TName]
>;

/** One Mode of a Fixture Type as the library lists it. */
export const LibraryModeSchema = z
  .object({ key: z.string(), name: z.string(), footprint: z.number().int() })
  .strict();
export type LibraryMode = z.infer<typeof LibraryModeSchema>;

/** One Fixture Type as the library lists it: enough to pick one. */
export const LibraryEntrySchema = z
  .object({
    key: z.string(),
    manufacturer: z.string(),
    model: z.string(),
    modes: z.array(LibraryModeSchema),
  })
  .strict();
export type LibraryEntry = z.infer<typeof LibraryEntrySchema>;

/** What `dmx.frame` replies: the Universe's 512 bytes. */
export const DmxFrameSchema = z
  .object({ universeId: z.string(), bytes: z.array(z.number().int()) })
  .strict();
export type DmxFrame = z.infer<typeof DmxFrameSchema>;

/** Undo and redo are document commands handled by the session, not the registry. */
export const HISTORY_COMMANDS = {
  undo: "history.undo",
  redo: "history.redo",
} as const;

export const HistoryCommandPayloadSchema = z
  .object({ global: z.boolean().optional() })
  .strict();
