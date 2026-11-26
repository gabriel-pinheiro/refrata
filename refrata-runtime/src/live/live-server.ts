import { generateId, payloadIssues, type Patch } from "@refrata/core";
import {
  ClientMessageSchema,
  EMPTY_LIVE_STATE,
  PROTOCOL_VERSION,
  RuntimeRequestSchemas,
  type ClientMessage,
  type CommandResult,
  type DocumentsMode,
  type LiveState,
  type OscLive,
  type ServerMessage,
} from "@refrata/protocol";
import type { RawData, WebSocket } from "ws";
import type { ZodType } from "zod";

import type {
  DocumentDelta,
  DocumentEvent,
  DocumentSession,
  SessionCommandResult,
} from "../documents/document-session.ts";
import type { DocumentStore } from "../documents/document-store.ts";
import type { OutputManager } from "../output/output-manager.ts";
import type { FixtureLibrary } from "../rig/library.ts";
import type { OutputLoop } from "../rig/output-loop.ts";
import type { InstallationTempo } from "../tempo/installation-tempo.ts";
import { AttachedSession } from "./attached-session.ts";
import { documentsModeFor, pinnedRefusal } from "./documents-mode.ts";
import { FrameStream } from "./frame-streams.ts";
import { PoseStream } from "./pose-streams.ts";
import { ResolvedStream } from "./resolved-streams.ts";
import { TraceStream } from "./trace-streams.ts";

function decodeRawData(data: RawData): string {
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString("utf8");
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf8");
  return data.toString("utf8");
}

interface ClientSession {
  readonly id: string;
  readonly socket: WebSocket;
  /** What this connection may do with the document, told in `welcome`. */
  readonly documents: DocumentsMode;
  identified: boolean;
  /** Owner of undo entries; the session id unless hello supplied an actor. */
  actor: string;
  /** Subscribed document ids, with whether live state was requested. */
  readonly subscriptions: Map<string, { readonly live: boolean }>;
  pendingDeltas: DocumentDelta[];
  pendingLive: Patch[];
  pendingTempo: boolean;
  pendingEvents: DocumentEvent[];
  flushScheduled: boolean;
  /** The session's Resolved Stream, idle until it names Fixtures. */
  readonly stream: ResolvedStream;
  /** The session's frame stream, idle until it names Universes. */
  readonly frames: FrameStream;
  /** The session's pose stream, idle until it names Layers. */
  readonly poses: PoseStream;
  /** The session's trace stream, idle until it pins an Element. */
  readonly traces: TraceStream;
}

type ReplyOutcome = Extract<ServerMessage, { type: "reply" }>["outcome"];

export interface LiveServerOptions {
  readonly store: DocumentStore;
  readonly runtimeName: string;
  readonly runtimeVersion: string;
  /** How the runtime was started; each connection's mode derives from it. */
  readonly documents: DocumentsMode;
  readonly log: (message: string) => void;
  /** The OSC door's state, part of the live state Studio shows. */
  readonly osc?:
    | {
        state(): OscLive;
        onChange(listener: (state: OscLive) => void): () => void;
      }
    | undefined;
  readonly tempo?: InstallationTempo;
  readonly library: FixtureLibrary;
  readonly loop: OutputLoop;
  readonly outputs: OutputManager;
  /** Told when a holder of the DMX Tester's range checks in. */
  readonly tester?: { touch(): void } | undefined;
  /** How the Installation's Fixture Types from the library stand against it. */
  readonly standings?:
    | {
        state(): LiveState["fixtureTypes"];
        onChange(
          listener: (state: LiveState["fixtureTypes"]) => void,
        ): () => void;
      }
    | undefined;
}

/**
 * The websocket hub. Each client subscribes to the document and receives one
 * snapshot then batched deltas: deltas produced within one event-loop turn
 * are merged into a single message per client, so a Macro that changes
 * twelve values costs one packet. Live-state patches travel the same way but
 * only to clients that subscribed with `live`.
 */
export class LiveServer {
  readonly #sessions = new Set<ClientSession>();
  readonly #options: LiveServerOptions;
  readonly #unsubscribeStore: () => void;
  readonly #unsubscribeTempo: (() => void) | undefined;
  readonly #unsubscribeOsc: (() => void) | undefined;
  readonly #unsubscribeOutputs: () => void;
  readonly #unsubscribeStandings: (() => void) | undefined;
  readonly #unsubscribeLoop: () => void;
  readonly #unsubscribeResolved: () => void;
  readonly #unsubscribeTraces: () => void;
  readonly #attached: AttachedSession;

  constructor(options: LiveServerOptions) {
    this.#options = options;
    this.#attached = new AttachedSession({
      onEvent: (event) => this.#fanOutEvent(event),
      onDelta: (delta) => this.#fanOut(delta),
    });
    this.#unsubscribeStore = options.store.onChange(() => {
      const followed = this.#attached.follow(options.store.currentSession());
      // A replaced document ends every stream; clients ask again for the new one.
      if (followed === "replaced")
        for (const session of this.#sessions) {
          session.stream.close();
          session.frames.close();
          session.poses.close();
          session.traces.close();
        }
      this.#broadcast({ type: "document", summary: options.store.current() });
      if (followed === "swapped") this.#resnapshot();
    });
    this.#unsubscribeTempo = options.tempo?.onLive(() => {
      const id = this.#attached.id;
      if (id === undefined) return;
      for (const session of this.#sessions) {
        if (session.subscriptions.get(id)?.live !== true) continue;
        session.pendingTempo = true;
        this.#scheduleFlush(session);
      }
    });
    this.#unsubscribeOsc = options.osc?.onChange((state) =>
      this.#fanOutLive([{ op: "set", path: ["osc"], value: state }]),
    );
    this.#unsubscribeOutputs = options.outputs.onChange(() =>
      this.#fanOutLive([
        { op: "set", path: ["outputs"], value: options.outputs.statuses() },
      ]),
    );
    this.#unsubscribeStandings = options.standings?.onChange((state) =>
      this.#fanOutLive([{ op: "set", path: ["fixtureTypes"], value: state }]),
    );
    this.#unsubscribeLoop = options.loop.onLive((dmx) =>
      this.#fanOutLive([{ op: "set", path: ["dmx"], value: dmx }]),
    );
    this.#unsubscribeResolved = options.loop.onResolved((resolved) => {
      for (const session of this.#sessions) {
        session.stream.update(resolved);
        session.frames.update(options.loop.frames());
        session.poses.update(options.loop.poses());
        session.traces.update(options.loop.traces());
      }
    });
    this.#unsubscribeTraces = options.loop.traceSource(() =>
      [...this.#sessions].flatMap((session) => session.traces.target ?? []),
    );
    this.#attached.follow(options.store.currentSession());
  }

  /** The whole live state, for a snapshot. */
  #liveState(): LiveState {
    return {
      osc: this.#options.osc?.state() ?? EMPTY_LIVE_STATE.osc,
      outputs: this.#options.outputs.statuses(),
      dmx: this.#options.loop.live(),
      fixtureTypes: this.#options.standings?.state() ?? {},
      tempo: this.#options.tempo?.live() ?? null,
    };
  }

  close(): void {
    this.#unsubscribeStore();
    this.#unsubscribeOsc?.();
    this.#unsubscribeTempo?.();
    this.#unsubscribeOutputs();
    this.#unsubscribeStandings?.();
    this.#unsubscribeLoop();
    this.#unsubscribeResolved();
    this.#unsubscribeTraces();
    this.#attached.close();
    for (const session of this.#sessions) session.socket.close();
  }

  /** `remoteAddress` is the peer's, as the accepted socket reports it. */
  accept(socket: WebSocket, remoteAddress: string | undefined): void {
    const session: ClientSession = {
      id: generateId("session"),
      socket,
      documents: documentsModeFor(this.#options.documents, remoteAddress),
      identified: false,
      actor: "",
      subscriptions: new Map(),
      pendingDeltas: [],
      pendingLive: [],
      pendingTempo: false,
      pendingEvents: [],
      flushScheduled: false,
      stream: new ResolvedStream((message) => {
        const documentId = this.#attached.id;
        if (documentId === undefined) return;
        this.#send(session, { type: "resolved", documentId, ...message });
      }),
      frames: new FrameStream((message) => {
        const documentId = this.#attached.id;
        if (documentId === undefined) return;
        this.#send(session, { type: "frame", documentId, ...message });
      }),
      poses: new PoseStream((message) => {
        const documentId = this.#attached.id;
        if (documentId === undefined) return;
        this.#send(session, { type: "pose", documentId, ...message });
      }),
      traces: new TraceStream((trace) => {
        const documentId = this.#attached.id;
        if (documentId === undefined) return;
        this.#send(session, { type: "trace", documentId, trace });
      }),
    };
    this.#sessions.add(session);
    socket.on("message", (raw) => {
      this.#receive(session, decodeRawData(raw));
    });
    socket.on("close", () => {
      session.stream.close();
      session.frames.close();
      session.poses.close();
      session.traces.close();
      this.#sessions.delete(session);
    });
  }

  /**
   * Runs a command on the document, turning an exception inside it into a
   * failed result: a reducer that throws must not take the socket, let alone
   * the show, down with it.
   */
  #execute(
    documentSession: DocumentSession,
    name: string,
    payload: unknown,
    actor: string,
  ): SessionCommandResult {
    try {
      return documentSession.execute(name, payload, actor);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.#options.log(`command “${name}” threw: ${message}`);
      return {
        ok: false,
        error: `Command “${name}” failed inside the runtime: ${message}`,
      };
    }
  }

  /**
   * Another session took over under the id clients are subscribed to: their
   * replicas hold the old one's state and revision, so each gets a snapshot.
   * Their views live on, and with them the Fixtures they stream, so a stream
   * carries on with a full message of the new session's values.
   */
  #resnapshot(): void {
    const documentId = this.#attached.id;
    if (documentId === undefined) return;
    for (const session of this.#sessions) {
      session.stream.restart();
      session.frames.restart();
      session.poses.restart();
      session.traces.restart();
      const subscription = session.subscriptions.get(documentId);
      if (subscription !== undefined)
        this.#subscribe(session, documentId, subscription.live);
    }
  }

  #fanOut(delta: DocumentDelta): void {
    for (const session of this.#sessions) {
      if (!session.subscriptions.has(delta.documentId)) continue;
      session.pendingDeltas.push(delta);
      this.#scheduleFlush(session);
    }
  }

  #fanOutEvent(event: DocumentEvent): void {
    for (const session of this.#sessions) {
      if (!session.subscriptions.has(event.documentId)) continue;
      session.pendingEvents.push(event);
      this.#scheduleFlush(session);
    }
  }

  #fanOutLive(patches: readonly Patch[]): void {
    const documentId = this.#attached.id;
    if (documentId === undefined) return;
    for (const session of this.#sessions) {
      if (session.subscriptions.get(documentId)?.live !== true) continue;
      session.pendingLive.push(...patches);
      this.#scheduleFlush(session);
    }
  }

  #scheduleFlush(session: ClientSession): void {
    if (session.flushScheduled) return;
    session.flushScheduled = true;
    setImmediate(() => this.#flush(session));
  }

  #flush(session: ClientSession): void {
    session.flushScheduled = false;
    const byDocument = new Map<string, DocumentDelta[]>();
    for (const delta of session.pendingDeltas) {
      const list = byDocument.get(delta.documentId) ?? [];
      list.push(delta);
      byDocument.set(delta.documentId, list);
    }
    session.pendingDeltas = [];
    for (const [documentId, deltas] of byDocument) {
      const first = deltas[0];
      const last = deltas.at(-1);
      if (first === undefined || last === undefined) continue;
      this.#send(session, {
        type: "delta",
        documentId,
        fromRevision: first.fromRevision,
        revision: last.revision,
        patches: deltas.flatMap((delta) =>
          delta.patches.map((patch) => ({ ...patch, path: [...patch.path] })),
        ),
        ...(deltas.length === 1 && first.originSessionId !== undefined
          ? { originSessionId: first.originSessionId }
          : {}),
      });
    }
    const live = session.pendingLive;
    session.pendingLive = [];
    const attachedId = this.#attached.id;
    if (
      session.pendingTempo &&
      attachedId !== undefined &&
      session.subscriptions.get(attachedId)?.live === true
    ) {
      live.push({
        op: "set",
        path: ["tempo"],
        value: this.#options.tempo?.live() ?? null,
      });
    }
    session.pendingTempo = false;
    if (live.length > 0 && attachedId !== undefined) {
      this.#send(session, {
        type: "live",
        documentId: attachedId,
        patches: live.map((patch) => ({ ...patch, path: [...patch.path] })),
      });
    }
    // Events follow the deltas of their tick, so a Macro's Parameter
    // changes are in place before its Cue lands.
    const events = session.pendingEvents;
    session.pendingEvents = [];
    for (const event of events) {
      this.#send(session, {
        type: "event",
        documentId: event.documentId,
        address: event.address,
        ...(event.originSessionId === undefined
          ? {}
          : { originSessionId: event.originSessionId }),
      });
    }
  }

  #receive(session: ClientSession, raw: string): void {
    let message: ClientMessage;
    try {
      message = ClientMessageSchema.parse(JSON.parse(raw));
    } catch (error) {
      this.#send(session, {
        type: "error",
        message: `Unreadable message: ${String(error)}`,
      });
      return;
    }
    if (message.type === "hello") {
      if (message.protocolVersion !== PROTOCOL_VERSION) {
        this.#send(session, {
          type: "error",
          message: `Protocol ${message.protocolVersion} is not supported; runtime speaks ${PROTOCOL_VERSION}.`,
        });
        session.socket.close();
        return;
      }
      session.identified = true;
      session.actor = message.client.actor ?? session.id;
      this.#send(session, {
        type: "welcome",
        protocolVersion: PROTOCOL_VERSION,
        sessionId: session.id,
        runtime: {
          name: this.#options.runtimeName,
          version: this.#options.runtimeVersion,
        },
        documents: session.documents,
      });
      this.#send(session, {
        type: "document",
        summary: this.#options.store.current(),
      });
      return;
    }
    if (!session.identified) {
      this.#send(session, { type: "error", message: "Send hello first." });
      return;
    }
    switch (message.type) {
      case "subscribe":
        this.#subscribe(session, message.documentId, message.live ?? false);
        break;
      case "unsubscribe":
        session.subscriptions.delete(message.documentId);
        break;
      case "command":
        this.#command(session, message);
        break;
      case "input": {
        const documentSession = this.#options.store.session(message.documentId);
        if (documentSession === undefined) break;
        const result = this.#execute(
          documentSession,
          "address.set",
          { address: message.address, value: message.value },
          session.actor,
        );
        if (!result.ok) this.#options.log(`input rejected: ${result.error}`);
        break;
      }
      case "request":
        void this.#request(session, message);
        break;
      case "stream":
        if (this.#options.store.session(message.documentId) === undefined)
          break;
        session.stream.setFixtures(
          message.fixtureIds,
          this.#options.loop.resolved(),
        );
        break;
      case "frames":
        if (this.#options.store.session(message.documentId) === undefined)
          break;
        session.frames.setUniverses(
          message.universeIds,
          this.#options.loop.frames(),
        );
        break;
      case "poses":
        if (this.#options.store.session(message.documentId) === undefined)
          break;
        session.poses.setLayers(message.layerIds, this.#options.loop.poses());
        break;
      case "trace":
        if (this.#options.store.session(message.documentId) === undefined)
          break;
        session.traces.setTarget(
          message.element,
          message.attributes,
          this.#options.loop.traces(),
        );
        break;
    }
  }

  #subscribe(session: ClientSession, documentId: string, live: boolean): void {
    const documentSession = this.#options.store.session(documentId);
    if (documentSession === undefined) {
      this.#send(session, {
        type: "error",
        message: `Document “${documentId}” is not open.`,
      });
      return;
    }
    session.subscriptions.set(documentId, { live });
    session.pendingDeltas = session.pendingDeltas.filter(
      (delta) => delta.documentId !== documentId,
    );
    session.pendingLive = [];
    session.pendingTempo = false;
    this.#send(session, {
      type: "snapshot",
      documentId,
      revision: documentSession.revision,
      document: documentSession.document,
      ...(live ? { live: this.#liveState() } : {}),
    });
  }

  #command(
    session: ClientSession,
    message: ClientMessage & { type: "command" },
  ): void {
    const documentSession = this.#options.store.session(message.documentId);
    if (documentSession === undefined) {
      this.#reply(session, message.requestId, {
        ok: false,
        error: `Document “${message.documentId}” is not open.`,
      });
      return;
    }
    const result = this.#execute(
      documentSession,
      message.name,
      message.payload,
      session.actor,
    );
    // The caller sees its own change before the reply, so code that runs on
    // the reply (select the created entity) finds it in the view.
    if (session.flushScheduled) this.#flush(session);
    this.#reply(session, message.requestId, this.#outcome(result));
  }

  /** The reply for a session result; the result keeps only the fields it has. */
  #outcome(result: SessionCommandResult): ReplyOutcome {
    if (!result.ok)
      return {
        ok: false,
        error: result.error,
        ...(result.issues === undefined ? {} : { issues: [...result.issues] }),
      };
    const reply: CommandResult = {
      revision: result.revision,
      changed: result.changed,
    };
    if (result.label !== undefined) reply.label = result.label;
    if (result.warnings !== undefined) reply.warnings = [...result.warnings];
    if (result.created !== undefined) reply.created = [...result.created];
    if (result.run !== undefined) reply.run = result.run;
    return { ok: true, result: reply };
  }

  async #request(
    session: ClientSession,
    message: ClientMessage & { type: "request" },
  ): Promise<void> {
    const reply = (outcome: ReplyOutcome): void => {
      this.#reply(session, message.requestId, outcome);
    };
    const schema = (RuntimeRequestSchemas as Record<string, ZodType>)[
      message.name
    ];
    if (schema === undefined) {
      reply({ ok: false, error: `Unknown request “${message.name}”.` });
      return;
    }
    const parsed = schema.safeParse(message.payload ?? {});
    if (!parsed.success) {
      const issues = payloadIssues(parsed.error);
      reply({
        ok: false,
        error: `Invalid payload for “${message.name}”: ${issues.join("; ")}`,
        issues,
      });
      return;
    }
    const store = this.#options.store;
    const payload = parsed.data as never;
    const refusal =
      session.documents === "pinned"
        ? pinnedRefusal(store, message.name, payload)
        : undefined;
    if (refusal !== undefined) {
      reply({ ok: false, error: refusal });
      return;
    }
    try {
      switch (message.name) {
        case "documents.new": {
          const { name, discard, blank } = payload as {
            name: string;
            discard?: boolean;
            blank?: boolean;
          };
          reply(
            await store.create(name, {
              discard: discard ?? false,
              blank: blank ?? false,
            }),
          );
          break;
        }
        case "documents.open": {
          const { path, discard } = payload as {
            path: string;
            discard?: boolean;
          };
          reply(await store.open(path, discard ?? false));
          break;
        }
        case "documents.save": {
          const { documentId, path } = payload as {
            documentId: string;
            path?: string;
          };
          reply(await store.save(documentId, path));
          break;
        }
        case "documents.revert":
          reply(
            await store.revert((payload as { documentId: string }).documentId),
          );
          break;
        case "documents.close": {
          const { documentId, discard } = payload as {
            documentId: string;
            discard?: boolean;
          };
          reply(await store.close(documentId, discard ?? false));
          break;
        }
        case "library.list":
          reply({
            ok: true,
            result: {
              types: this.#options.library.list(),
            },
          });
          break;
        case "library.get": {
          const { key } = payload as { key: string };
          const type = this.#options.library.get(key);
          reply(
            type === undefined
              ? {
                  ok: false,
                  error: `The library has no Fixture Type “${key}”.`,
                }
              : { ok: true, result: { type } },
          );
          break;
        }
        case "tester.touch": {
          const { documentId } = payload as { documentId: string };
          const documentSession = store.session(documentId);
          if (documentSession === undefined) {
            reply({
              ok: false,
              error: `Document “${documentId}” is not open.`,
            });
            break;
          }
          this.#options.tester?.touch();
          reply({
            ok: true,
            result: {
              held: documentSession.document.operational.tester !== null,
            },
          });
          break;
        }
        case "dmx.frame": {
          const { documentId, universeId } = payload as {
            documentId: string;
            universeId: string;
          };
          const documentSession = store.session(documentId);
          if (documentSession === undefined) {
            reply({
              ok: false,
              error: `Document “${documentId}” is not open.`,
            });
            break;
          }
          if (!(universeId in documentSession.document.universes)) {
            reply({
              ok: false,
              error: `Universe “${universeId}” does not exist.`,
            });
            break;
          }
          reply({
            ok: true,
            result: {
              universeId,
              bytes: [...this.#options.loop.frame(universeId)],
            },
          });
          break;
        }
        case "parameter.trace": {
          const { documentId, element, attributes } = payload as {
            documentId: string;
            element: string;
            attributes: string[];
          };
          if (store.session(documentId) === undefined) {
            reply({
              ok: false,
              error: `Document “${documentId}” is not open.`,
            });
            break;
          }
          const trace = await this.#options.loop.traceOnce({
            element,
            attributes,
          });
          reply({ ok: true, result: { trace } });
          break;
        }
        default:
          reply({ ok: false, error: `Unhandled request “${message.name}”.` });
      }
    } catch (error) {
      reply({ ok: false, error: (error as Error).message });
    }
  }

  #reply(
    session: ClientSession,
    requestId: string,
    outcome: ReplyOutcome,
  ): void {
    this.#send(session, { type: "reply", requestId, outcome });
  }

  #broadcast(message: ServerMessage): void {
    for (const session of this.#sessions) {
      if (session.identified) this.#send(session, message);
    }
  }

  #send(session: ClientSession, message: ServerMessage): void {
    if (session.socket.readyState !== session.socket.OPEN) return;
    session.socket.send(JSON.stringify(message));
  }
}
