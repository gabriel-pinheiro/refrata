import { RefrataClient } from "@refrata/client";
import {
  createBuiltInRegistry,
  defineCommand,
  type CommandDefinition,
  type FixtureType,
} from "@refrata/core";
import { PROTOCOL_VERSION } from "@refrata/protocol";

import rgbJson from "../../../refrata-library/generic/rgb-3ch.refrata-fixture";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WebSocket } from "ws";
import { z } from "zod";

import { DocumentStore } from "../documents/document-store.ts";
import { buildRuntime, type Runtime } from "../server.ts";
import { FakeSocket } from "./fake-socket.ts";
import { idleLiveServer } from "./idle-live-server.ts";

let dir: string;
let runtime: Runtime;
let url: string;
const rgbType = rgbJson as FixtureType;

function waitFor<TValue>(
  read: () => TValue | undefined,
  timeoutMs = 2_000,
): Promise<TValue> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = (): void => {
      const value = read();
      if (value !== undefined) resolve(value);
      else if (Date.now() - started > timeoutMs)
        reject(new Error("Timed out."));
      else setTimeout(tick, 10);
    };
    tick();
  });
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "refrata-live-"));
  runtime = await buildRuntime({
    host: "127.0.0.1",
    port: 0,
    documents: "free",
    openPath: undefined,
    studioDist: undefined,
    libraryDir: path.join(dir, "no-library"),
    autosaveIntervalMs: 60_000,
    oscPort: undefined,
    discovery: false,
  });
  const address = await runtime.listen();
  url = `${address.replace("http", "ws")}/live`;
});

afterEach(async () => {
  await runtime.close();
  await rm(dir, { recursive: true, force: true });
});

describe("live protocol", () => {
  it("replicates commands as deltas to every subscriber and supports undo", async () => {
    const studio = new RefrataClient({
      url,
      kind: "studio",
      reconnect: false,
      scheduleFlush: (flush) => setTimeout(flush, 0),
    });
    const cli = new RefrataClient({ url, kind: "cli", reconnect: false });
    await waitFor(() =>
      studio.phase.get() === "connected" ? true : undefined,
    );
    await waitFor(() => (cli.phase.get() === "connected" ? true : undefined));

    const created = await studio.request<{ id: string }>("documents.new", {
      name: "Living",
      blank: true,
    });
    await waitFor(() => cli.document.get() ?? undefined);

    const studioView = studio.openDocument(created.id);
    const cliView = cli.openDocument(created.id);
    await waitFor(() => cliView.get());

    const names: (string | undefined)[] = [];
    cliView.subscribePath(["controllers"], () =>
      names.push(
        Object.values(cliView.get()?.controllers ?? {})
          .map((c) => c.name)
          .join(","),
      ),
    );

    const reply = await studio.command<{ revision: number; changed: boolean }>(
      created.id,
      "controller.create",
      { id: "energy", kind: "number", name: "Energy" },
    );
    expect(reply).toMatchObject({ revision: 1, changed: true });
    // The caller's own delta precedes its reply, so the view already has it.
    expect(studioView.get()?.controllers.energy?.name).toBe("Energy");
    await waitFor(() => (cliView.revision.get() === 1 ? true : undefined));
    expect(names).toEqual(["Energy"]);

    // Performance input: no reply, replicated, not undoable.
    studio.input(created.id, "controller/energy/value", 0.5);
    await waitFor(() => {
      const energy = cliView.get()?.controllers.energy;
      return energy?.kind === "number" && energy.value === 0.5
        ? true
        : undefined;
    });
    studio.input(created.id, "installation/blackout", true);
    await waitFor(() =>
      cliView.get()?.operational.blackout === true ? true : undefined,
    );
    expect(studioView.get()?.operational.blackout).toBe(true);

    const undo = await studio.command<{ label: string }>(
      created.id,
      "history.undo",
      {},
    );
    expect(undo.label).toBe("Add Number Controller");
    await waitFor(() =>
      cliView.get()?.controllers.energy === undefined ? true : undefined,
    );
    expect(cliView.get()?.operational.blackout).toBe(true);

    await expect(
      studio.command(created.id, "controller.rename", {
        controllerId: "missing",
        name: "x",
      }),
    ).rejects.toThrow("does not exist");

    studio.close();
    cli.close();
  });

  it("sends live state only to subscribers that asked for it", async () => {
    const studio = new RefrataClient({
      url,
      kind: "studio",
      reconnect: false,
    });
    const cli = new RefrataClient({ url, kind: "cli", reconnect: false });
    await waitFor(() =>
      studio.phase.get() === "connected" && cli.phase.get() === "connected"
        ? true
        : undefined,
    );
    const created = await studio.request<{ id: string }>("documents.new", {
      name: "Living",
      blank: true,
    });
    await waitFor(() => cli.document.get() ?? undefined);
    const studioView = studio.openDocument(created.id, { live: true });
    const cliView = cli.openDocument(created.id);
    await waitFor(() => studioView.get());
    await waitFor(() => cliView.get());
    // OSC is off in this runtime, so the live state is the empty door.
    expect(studioView.liveState.get()).toEqual({
      osc: { port: null, listeners: 0 },
      outputs: {},
      dmx: { rateHz: 40, fps: 0 },
      fixtureTypes: {},
      tempo: {
        bpm: 128,
        nextBeatInMs: expect.any(Number) as number,
        nextCount: 2,
        nextBeatIndex: 1,
      },
    });
    expect(studioView.valueAt(["live", "osc", "port"])).toBeNull();
    expect(cliView.liveState.get()).toEqual({
      osc: { port: null, listeners: 0 },
      outputs: {},
      dmx: { rateHz: 0, fps: 0 },
      tempo: null,
      fixtureTypes: {},
    });
    studio.close();
    cli.close();
  });

  it("streams resolved values, answers frame and library requests", async () => {
    runtime.library.add(rgbType);
    const studio = new RefrataClient({ url, kind: "studio", reconnect: false });
    await waitFor(() =>
      studio.phase.get() === "connected" ? true : undefined,
    );
    const created = await studio.request<{ id: string }>("documents.new", {
      name: "Club",
      blank: true,
    });
    const view = studio.openDocument(created.id, { live: true });
    await waitFor(() => view.get());
    const listed = await studio.request<{ types: { key: string }[] }>(
      "library.list",
      {},
    );
    expect(listed.types.map((type) => type.key)).toEqual(["generic/rgb-3ch"]);
    const fetched = await studio.request<{ type: { key: string } }>(
      "library.get",
      { key: "generic/rgb-3ch" },
    );
    expect(fetched.type.key).toBe("generic/rgb-3ch");
    await studio.command(created.id, "fixture.create", {
      id: "par",
      typeKey: "generic/rgb-3ch",
      modeKey: "3ch",
      fixtureType: fetched.type,
    });
    const universeId = Object.keys(view.get()?.universes ?? {})[0] ?? "";
    studio.stream(created.id, ["par"]);
    await waitFor(() => view.resolvedAt("par/root"));
    expect(view.resolvedAt("par/root")).toEqual({
      dimmer: 0,
      color: [0, 0, 0, 1],
    });
    studio.input(created.id, "element/par/root/highlight", true);
    await waitFor(() =>
      view.resolvedAt("par/root")?.dimmer === 1 ? true : undefined,
    );
    const frame = await studio.request<{ bytes: number[] }>("dmx.frame", {
      documentId: created.id,
      universeId,
    });
    expect(frame.bytes.slice(0, 4)).toEqual([255, 255, 255, 0]);
    expect(frame.bytes).toHaveLength(512);
    studio.frames(created.id, [universeId]);
    await waitFor(() => view.frameOf(universeId));
    expect([...(view.frameOf(universeId) ?? []).slice(0, 4)]).toEqual([
      255, 255, 255, 0,
    ]);
    studio.input(created.id, "element/par/root/highlight", false);
    await waitFor(() =>
      view.frameOf(universeId)?.[0] === 0 ? true : undefined,
    );
    studio.frames(created.id, []);
    expect(view.frameOf(universeId)).toBeUndefined();

    // A Geometry Visual's pose streams while its Scene plays, null otherwise.
    // The first Scene plays on creation, so the Visual's Scene is the second.
    await studio.command(created.id, "scene.create", {
      id: "intro",
      name: "Intro",
    });
    await studio.command(created.id, "scene.create", {
      id: "verse",
      name: "Verse",
    });
    await studio.command(created.id, "layer.create", {
      id: "wipe",
      kind: "visual",
      visual: "wipe",
      sceneId: "verse",
      targets: ["par/root"],
    });
    studio.poses(created.id, ["wipe"]);
    await waitFor(() => (view.poseOf("wipe") === null ? true : undefined));
    await studio.command(created.id, "address.trigger", {
      address: "scene/verse/play",
    });
    await waitFor(() =>
      typeof view.poseOf("wipe")?.centre === "number" ? true : undefined,
    );
    studio.poses(created.id, []);
    expect(view.poseOf("wipe")).toBeUndefined();
    studio.close();
  });

  it("streams a Parameter Trace and answers one on request", async () => {
    const studio = new RefrataClient({ url, kind: "studio", reconnect: false });
    await waitFor(() =>
      studio.phase.get() === "connected" ? true : undefined,
    );
    const created = await studio.request<{ id: string }>("documents.new", {
      name: "Club",
      blank: true,
    });
    const view = studio.openDocument(created.id);
    await waitFor(() => view.get());
    for (const [name, payload] of [
      [
        "fixture.create",
        {
          id: "par",
          typeKey: "generic/rgb-3ch",
          modeKey: "3ch",
          fixtureType: rgbType,
        },
      ],
      ["scene.create", { id: "verse", name: "Verse" }],
      ["layer.create", { id: "base", sceneId: "verse", targets: ["par/root"] }],
      [
        "layer.row.set",
        {
          layerId: "base",
          targets: ["par/root"],
          attribute: "dimmer",
          value: 0.5,
        },
      ],
    ] as const)
      await studio.command(created.id, name, payload);

    studio.trace(created.id, "par/root", ["dimmer"]);
    const streamed = await waitFor(() => view.traceOf() ?? undefined);
    expect(streamed.value).toEqual({ dimmer: 0.5 });
    expect(streamed.layers.map((layer) => layer.layerId)).toEqual(["base"]);
    await studio.command(created.id, "layer.row.set", {
      layerId: "base",
      targets: ["par/root"],
      attribute: "dimmer",
      value: 0.25,
    });
    await waitFor(() =>
      view.traceOf()?.value.dimmer === 0.25 ? true : undefined,
    );

    const asked = await studio.request<{ trace: { value: unknown } | null }>(
      "parameter.trace",
      { documentId: created.id, element: "par/root", attributes: ["dimmer"] },
    );
    expect(asked.trace?.value).toEqual({ dimmer: 0.25 });
    const missing = await studio.request<{ trace: unknown }>(
      "parameter.trace",
      { documentId: created.id, element: "nope/root", attributes: ["dimmer"] },
    );
    expect(missing.trace).toBeNull();
    studio.trace(created.id, "par/root", []);
    expect(view.traceOf()).toBeUndefined();
    studio.close();
  });

  it("replaces the document and refuses to drop unsaved changes silently", async () => {
    const studio = new RefrataClient({
      url,
      kind: "studio",
      reconnect: false,
    });
    await waitFor(() =>
      studio.phase.get() === "connected" ? true : undefined,
    );
    const first = await studio.request<{ id: string }>("documents.new", {
      name: "First",
      blank: true,
    });
    // An untouched new Installation has nothing to lose; a changed one does.
    await studio.command(first.id, "controller.create", {
      id: "energy",
      kind: "number",
      name: "Energy",
    });
    await expect(
      studio.request("documents.new", { name: "Second", blank: true }),
    ).rejects.toThrow("unsaved changes");
    const second = await studio.request<{ id: string }>("documents.new", {
      name: "Second",
      blank: true,
      discard: true,
    });
    await waitFor(() =>
      studio.document.get()?.id === second.id ? true : undefined,
    );
    expect(second.id).not.toBe(first.id);
    studio.close();
  });

  it("announces a Macro's run to every subscriber without storing an event", async () => {
    const studio = new RefrataClient({
      url,
      kind: "studio",
      reconnect: false,
    });
    const cli = new RefrataClient({ url, kind: "cli", reconnect: false });
    await waitFor(() =>
      studio.phase.get() === "connected" && cli.phase.get() === "connected"
        ? true
        : undefined,
    );
    const created = await studio.request<{ id: string }>("documents.new", {
      name: "Living",
      blank: true,
    });
    await waitFor(() => cli.document.get() ?? undefined);
    const cliView = cli.openDocument(created.id);
    await waitFor(() => cliView.get());
    const heard: string[] = [];
    cliView.subscribeEvents((address) => heard.push(address));
    await studio.command(created.id, "macro.create", {
      id: "hit",
      name: "Hit",
    });
    await studio.command(created.id, "macro.actions.add", {
      macroId: "hit",
      actions: [{ kind: "set", address: "installation/blackout", value: true }],
    });
    const before = await studio.command<{ revision: number }>(
      created.id,
      "address.trigger",
      { address: "macro/hit/run" },
    );
    await waitFor(() =>
      cliView.get()?.operational.blackout === true ? true : undefined,
    );
    // A Macro's run is performed, not announced: its writes arrive as deltas.
    expect(heard).toEqual([]);
    expect(before.revision).toBe(cliView.revision.get());
    await expect(
      studio.command(created.id, "address.trigger", {
        address: "macro/nope/run",
      }),
    ).rejects.toThrow("Unknown address");
    studio.close();
    cli.close();
  });

  it("answers a command whose apply throws with ok:false and keeps serving", async () => {
    const registry = createBuiltInRegistry();
    registry.register(
      defineCommand({
        name: "test.explode",
        kind: "authoring",
        description: "Throws inside apply.",
        payload: z.object({}).strict(),
        apply() {
          throw new Error("boom");
        },
      }) as unknown as CommandDefinition<never>,
    );
    const store = new DocumentStore({ registry });
    const logged: string[] = [];
    const live = idleLiveServer(store, (message) => logged.push(message));
    const created = await store.create("Living", { blank: true });
    const documentId = created.ok ? created.result.id : "";
    const socket = new FakeSocket();
    live.accept(socket as unknown as WebSocket, "127.0.0.1");
    socket.receive({
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      client: { kind: "cli" },
    });

    socket.receive({
      type: "command",
      requestId: "r1",
      documentId,
      name: "test.explode",
      payload: {},
    });
    expect(socket.reply("r1").outcome).toEqual({
      ok: false,
      error: "Command “test.explode” failed inside the runtime: boom",
    });
    expect(logged).toEqual(["command “test.explode” threw: boom"]);

    socket.receive({
      type: "command",
      requestId: "r2",
      documentId,
      name: "controller.create",
      payload: { id: "energy", kind: "number", name: "Energy" },
    });
    expect(socket.reply("r2").outcome).toEqual({
      ok: true,
      result: {
        revision: 1,
        changed: true,
        label: "Add Number Controller",
        created: [{ table: "controllers", id: "energy" }],
      },
    });
    expect(socket.readyState).toBe(socket.OPEN);
    live.close();
  });

  it("replies with every payload issue, for commands and requests alike", async () => {
    const store = new DocumentStore({ registry: createBuiltInRegistry() });
    const live = idleLiveServer(store, () => undefined);
    const created = await store.create("Living", { blank: true });
    const documentId = created.ok ? created.result.id : "";
    const socket = new FakeSocket();
    live.accept(socket as unknown as WebSocket, "127.0.0.1");
    socket.receive({
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      client: { kind: "cli" },
    });
    socket.receive({
      type: "command",
      requestId: "r1",
      documentId,
      name: "controller.create",
      payload: { kind: "number", name: 3, limitPixelRatio: "yes" },
    });
    expect(socket.reply("r1").outcome).toEqual({
      ok: false,
      error:
        'Invalid payload for “controller.create”: payload.name: Invalid input: expected string, received number; payload: Unrecognized key: "limitPixelRatio"',
      issues: [
        "payload.name: Invalid input: expected string, received number",
        'payload: Unrecognized key: "limitPixelRatio"',
      ],
    });
    socket.receive({
      type: "request",
      requestId: "r2",
      name: "documents.save",
      payload: { path: 1 },
    });
    expect(socket.reply("r2").outcome).toEqual({
      ok: false,
      error:
        "Invalid payload for “documents.save”: payload.documentId: Invalid input: expected string, received undefined; payload.path: Invalid input: expected string, received number",
      issues: [
        "payload.documentId: Invalid input: expected string, received undefined",
        "payload.path: Invalid input: expected string, received number",
      ],
    });
    live.close();
  });
});
