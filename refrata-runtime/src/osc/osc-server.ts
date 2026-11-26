import { resolveAddress, settings, type Patch } from "@refrata/core";
import type { OscLive } from "@refrata/protocol";
import { Bonjour } from "bonjour-service";
import { createSocket, type Socket } from "node:dgram";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { hostname } from "node:os";
import { WebSocketServer, type WebSocket } from "ws";

import type { DocumentSession } from "../documents/document-session.ts";
import type { DocumentStore } from "../documents/document-store.ts";
import {
  decodePacket,
  encodeMessage,
  messagesOf,
  type OscArgument,
  type OscMessage,
} from "./osc-codec.ts";
import {
  buildTree,
  controllerArguments,
  hostInfo,
  leavesOf,
  nodeAt,
  OSC_ATTRIBUTES,
  targetOf,
  type OscLeaf,
  oscPathOf,
} from "./osc-tree.ts";

import type { InstallationTempo } from "../tempo/installation-tempo.ts";
import { colorFrom, controllerNumber, numberFrom } from "./osc-values.ts";
import { applyTempoMessage, tempoLeaves } from "./tempo-osc.ts";

export interface OscServerOptions {
  readonly store: DocumentStore;
  readonly tempo?: InstallationTempo;
  readonly port: number;
  readonly host?: string | undefined;
  readonly name?: string | undefined;
  /** Announce on the local network with Zeroconf; off in tests. */
  readonly advertise?: boolean | undefined;
  readonly log: (message: string) => void;
}

/**
 * The show-control door: OSC over UDP in, OSCQuery over HTTP for
 * discovery, and the OSCQuery WebSocket both ways, on one port. Incoming
 * messages become the same `address.set` and `address.trigger` commands
 * Studio sends, under the actor "osc". Value changes stream back to the
 * clients that asked to LISTEN, coalesced per runtime tick like the deltas,
 * and the tree's changes are announced so a browser refreshes by itself.
 */
export class OscServer {
  readonly #options: OscServerOptions;
  readonly #rejections = new RejectionLog(settings.osc.rejectionLogIntervalMs);
  readonly #clients = new Map<WebSocket, Set<string>>();
  readonly #listeners = new Set<(state: OscLive) => void>();
  readonly #unsubscribeTempo: (() => void) | undefined;
  readonly #unsubscribeStore: () => void;
  #unsubscribeDeltas: (() => void) | undefined;
  #attachedSession: DocumentSession | undefined;
  #leaves: Map<string, OscLeaf>;
  #flushScheduled = false;
  #http: Server | undefined;
  #websockets: WebSocketServer | undefined;
  #udp: Socket | undefined;
  #bonjour: Bonjour | undefined;

  constructor(options: OscServerOptions) {
    this.#options = options;
    this.#leaves = new Map(
      leavesOf(options.store.currentSession()?.document).map((leaf) => [
        leaf.path,
        leaf,
      ]),
    );
    this.#unsubscribeStore = options.store.onChange(() => {
      this.#attach();
      this.#scheduleFlush();
    });
    this.#attach();
    let previous = options.tempo?.feedback();
    this.#unsubscribeTempo = options.tempo?.onBeat((feedback) => {
      if (feedback.count !== previous?.count)
        this.#push("/tempo/count", [{ type: "int32", value: feedback.count }]);
      if (feedback.beat || feedback.beat !== previous?.beat)
        this.#push("/tempo/beat", [{ type: feedback.beat ? "true" : "false" }]);
      previous = feedback;
    });
  }

  get port(): number {
    return this.#options.port;
  }

  state(): OscLive {
    return { port: this.#options.port, listeners: this.#clients.size };
  }

  onChange(listener: (state: OscLive) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async start(): Promise<void> {
    const host = this.#options.host ?? "0.0.0.0";
    const http = createServer((request, response) => {
      this.#serve(request, response);
    });
    this.#http = http;
    this.#websockets = new WebSocketServer({ server: http });
    this.#websockets.on("connection", (socket) => {
      this.#accept(socket);
    });
    await new Promise<void>((resolve, reject) => {
      http.once("error", reject);
      http.listen(this.#options.port, host, () => {
        http.off("error", reject);
        resolve();
      });
    });
    const udp = createSocket("udp4");
    this.#udp = udp;
    udp.on("message", (packet) => {
      this.receive(packet);
    });
    await new Promise<void>((resolve, reject) => {
      udp.once("error", reject);
      udp.bind(this.#options.port, host, () => {
        udp.off("error", reject);
        resolve();
      });
    });
    if (this.#options.advertise !== false) this.#advertise();
  }

  async close(): Promise<void> {
    this.#unsubscribeStore();
    this.#unsubscribeTempo?.();
    this.#unsubscribeDeltas?.();
    for (const socket of this.#clients.keys()) socket.close();
    this.#clients.clear();
    const bonjour = this.#bonjour;
    this.#bonjour = undefined;
    if (bonjour !== undefined)
      await new Promise<void>((resolve) => {
        bonjour.unpublishAll(() => {
          bonjour.destroy(() => resolve());
        });
      });
    this.#udp?.close();
    this.#udp = undefined;
    this.#websockets?.close();
    this.#websockets = undefined;
    const http = this.#http;
    this.#http = undefined;
    if (http?.listening === true)
      await new Promise<void>((resolve) => http.close(() => resolve()));
  }

  /** One UDP or WebSocket packet: a message, or a bundle applied in order. */
  receive(packet: Uint8Array): void {
    let messages: readonly OscMessage[];
    try {
      messages = messagesOf(decodePacket(packet));
    } catch (error) {
      this.#reject("malformed-packet", String(error));
      return;
    }
    for (const message of messages) this.#apply(message);
  }

  #apply(message: OscMessage): void {
    const target = targetOf(message.address);
    if (target === undefined) {
      this.#reject("unknown-address", message.address);
      return;
    }
    const session = this.#options.store.currentSession();
    if (session === undefined) {
      this.#reject("no-installation", message.address);
      return;
    }
    if (target.kind === "tempo") {
      applyTempoMessage(session, target.id, message, (reason, detail) =>
        this.#reject(reason, detail),
      );
      return;
    }
    if (target.kind === "macro") {
      const result = session.execute(
        "address.trigger",
        { address: `macro/${target.id}/run` },
        "osc",
      );
      if (!result.ok)
        this.#reject("refused", `${message.address}: ${result.error}`);
      for (const warning of result.ok ? (result.warnings ?? []) : [])
        this.#reject("skipped", `${message.address}: ${warning}`);
      return;
    }
    if (target.kind === "repeat") {
      const value = numberFrom(message.args);
      if (value === undefined) {
        this.#reject("bad-arguments", message.address);
        return;
      }
      const result = session.execute(
        "address.set",
        { address: `repeat/${target.id}/enabled`, value: value >= 0.5 },
        "osc",
      );
      if (!result.ok)
        this.#reject("refused", `${message.address}: ${result.error}`);
      return;
    }
    const controller = session.document.controllers[target.id];
    if (controller === undefined || controller.kind === "group") {
      this.#reject("unknown-address", message.address);
      return;
    }
    const address = `controller/${target.id}/value`;
    const value =
      controller.kind === "number"
        ? controllerNumber(
            message.args,
            resolveAddress(session.document, address)?.range,
          )
        : colorFrom(message.args);
    if (value === undefined) {
      this.#reject(
        "bad-arguments",
        `${message.address}: ${message.args.map((arg) => arg.type).join(",") || "none"}`,
      );
      return;
    }
    const result = session.execute("address.set", { address, value }, "osc");
    if (!result.ok)
      this.#reject("refused", `${message.address}: ${result.error}`);
  }

  #reject(reason: string, detail: string): void {
    const line = this.#rejections.note(reason, detail);
    if (line !== undefined) this.#options.log(`OSC ${line}`);
  }

  #attach(): void {
    const session = this.#options.store.currentSession();
    // By identity: a copy of the open file is another session with the same id.
    if (session === this.#attachedSession) return;
    this.#unsubscribeDeltas?.();
    this.#unsubscribeDeltas = session?.onDelta((delta) => {
      if (
        delta.patches.some(
          (patch) =>
            patch.path[0] === "controllers" ||
            patch.path[0] === "macros" ||
            patch.path[0] === "repeats" ||
            (patch.path[0] === "operational" && patch.path[1] === "repeats") ||
            (patch.path[0] === "installation" &&
              (patch.path.length === 1 || patch.path[1] === "tempo")),
        )
      )
        this.#scheduleFlush();
    });
    this.#attachedSession = session;
  }

  #scheduleFlush(): void {
    if (this.#flushScheduled) return;
    this.#flushScheduled = true;
    setImmediate(() => {
      this.#flushScheduled = false;
      this.#flush();
    });
  }

  /** Diffs the tree against the last one sent: added and removed paths, renamed nodes, changed values. */
  #flush(): void {
    const previous = this.#leaves;
    const next = new Map(
      leavesOf(this.#options.store.currentSession()?.document).map((leaf) => [
        leaf.path,
        leaf,
      ]),
    );
    this.#leaves = next;
    if (this.#clients.size === 0) return;
    for (const path of previous.keys())
      if (!next.has(path))
        this.#notify({ COMMAND: "PATH_REMOVED", DATA: path });
    for (const [path, leaf] of next) {
      const before = previous.get(path);
      if (before === undefined) {
        this.#notify({ COMMAND: "PATH_ADDED", DATA: path });
        continue;
      }
      if (
        before.node.DESCRIPTION !== leaf.node.DESCRIPTION ||
        (leaf.target.kind !== "repeat" && before.node.TYPE !== leaf.node.TYPE)
      )
        this.#notify({ COMMAND: "PATH_CHANGED", DATA: path });
      if (JSON.stringify(before.node.VALUE) === JSON.stringify(leaf.node.VALUE))
        continue;
      const target = leaf.target;
      if (target.kind === "controller") {
        const controller =
          this.#attachedSession?.document.controllers[target.id];
        if (controller !== undefined)
          this.#push(oscPathOf(target), controllerArguments(controller));
      } else if (target.kind === "repeat") {
        this.#push(path, [
          { type: leaf.node.VALUE?.[0] === true ? "true" : "false" },
        ]);
      } else if (target.kind === "tempo" && target.id === "bpm") {
        const bpm = this.#attachedSession?.document.installation.tempo.bpm;
        if (bpm !== undefined)
          this.#push(path, [{ type: "float32", value: bpm }]);
      }
    }
  }

  #notify(command: Record<string, unknown>): void {
    const text = JSON.stringify(command);
    for (const socket of this.#clients.keys()) socket.send(text);
  }

  #push(path: string, args: readonly OscArgument[]): void {
    let bytes: Uint8Array | undefined;
    for (const [socket, listened] of this.#clients)
      if (listened.has(path)) {
        bytes ??= encodeMessage({ address: path, args });
        socket.send(bytes);
      }
  }

  #accept(socket: WebSocket): void {
    this.#clients.set(socket, new Set());
    this.#changed();
    socket.on("message", (raw, isBinary) => {
      const bytes = Array.isArray(raw)
        ? Buffer.concat(raw)
        : raw instanceof ArrayBuffer
          ? Buffer.from(raw)
          : raw;
      if (isBinary) {
        this.receive(new Uint8Array(bytes));
        return;
      }
      let command: { COMMAND?: unknown; DATA?: unknown };
      try {
        command = JSON.parse(bytes.toString()) as typeof command;
      } catch {
        this.#reject("bad-websocket-command", bytes.toString().slice(0, 80));
        return;
      }
      const listened = this.#clients.get(socket);
      if (listened === undefined || typeof command.DATA !== "string") return;
      if (command.COMMAND === "LISTEN") listened.add(command.DATA);
      else if (command.COMMAND === "IGNORE") listened.delete(command.DATA);
    });
    socket.on("close", () => {
      this.#clients.delete(socket);
      this.#changed();
    });
  }

  #changed(): void {
    const state = this.state();
    for (const listener of this.#listeners) listener(state);
  }

  /** OSCQuery over HTTP: the tree or a node, one attribute of it, or HOST_INFO. */
  #serve(request: IncomingMessage, response: ServerResponse): void {
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      response.writeHead(405).end();
      return;
    }
    const url = new URL(request.url ?? "/", "http://refrata.local");
    const attributes = [...url.searchParams.keys()];
    const json = (body: unknown): void => {
      response.writeHead(200, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      });
      response.end(JSON.stringify(body));
    };
    if (attributes.includes("HOST_INFO")) {
      json(
        hostInfo(this.#options.name ?? settings.osc.name, this.#options.port),
      );
      return;
    }
    if (
      attributes.length > 1 ||
      attributes.some((a) => !OSC_ATTRIBUTES.has(a))
    ) {
      response.writeHead(400).end();
      return;
    }
    let path: string;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const document = this.#options.store.currentSession()?.document;
    const leaves = [...this.#leaves.values()].filter(
      (leaf) => leaf.target.kind !== "tempo",
    );
    if (document !== undefined)
      leaves.push(...tempoLeaves(document, this.#options.tempo?.feedback()));
    const node = nodeAt(buildTree(document, leaves), path);
    if (node === undefined) {
      response.writeHead(404).end();
      return;
    }
    const attribute = attributes[0];
    if (attribute === undefined) {
      json(node);
      return;
    }
    if (!(attribute in node)) {
      response.writeHead(204).end();
      return;
    }
    json({
      [attribute]: (node as unknown as Record<string, unknown>)[attribute],
    });
  }

  #advertise(): void {
    const name = this.#options.name ?? settings.osc.name;
    const instance = `${name} on ${hostname().replace(/\.local$/i, "")}`;
    const bonjour = new Bonjour({}, (error: Error) => {
      this.#options.log(`Zeroconf: ${error.message}`);
    });
    this.#bonjour = bonjour;
    bonjour.publish({
      name: instance,
      type: "oscjson",
      protocol: "tcp",
      port: this.#options.port,
      disableIPv6: true,
    });
    bonjour.publish({
      name: instance,
      type: "osc",
      protocol: "udp",
      port: this.#options.port,
      disableIPv6: true,
    });
  }
}

/** Rejected input is logged once per reason per window, with a count of what was suppressed. */
class RejectionLog {
  readonly #entries = new Map<string, { at: number; suppressed: number }>();
  readonly #windowMs: number;

  constructor(windowMs: number) {
    this.#windowMs = windowMs;
  }

  note(reason: string, detail: string): string | undefined {
    const now = Date.now();
    const previous = this.#entries.get(reason);
    if (previous !== undefined && now - previous.at < this.#windowMs) {
      previous.suppressed += 1;
      return undefined;
    }
    const suffix =
      previous === undefined || previous.suppressed === 0
        ? ""
        : ` (+${String(previous.suppressed)} more)`;
    this.#entries.set(reason, { at: now, suppressed: 0 });
    return `${reason}: ${detail}${suffix}`;
  }
}

export type { Patch };
