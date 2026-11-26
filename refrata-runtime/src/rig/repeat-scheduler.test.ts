import {
  createBuiltInRegistry,
  REPEAT_DIVISIONS,
  type RepeatDivision,
} from "@refrata/core";
import { afterEach, expect, it, vi } from "vitest";

import { DocumentStore } from "../documents/document-store.ts";
import { InstallationTempo } from "../tempo/installation-tempo.ts";
import { RepeatScheduler } from "./repeat-scheduler.ts";

afterEach(() => vi.useRealTimers());

async function setup(division: RepeatDivision, offbeat = false) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let at = 0;
  const now = () => at;
  const store = new DocumentStore({ registry: createBuiltInRegistry() });
  const tempo = new InstallationTempo(store, now);
  const warnings: string[] = [];
  const scheduler = new RepeatScheduler(
    now,
    () => tempo.repeatGrid(),
    (warning) => warnings.push(warning),
  );
  await store.create("Stage", { blank: true });
  const session = store.currentSession();
  if (session === undefined) throw new Error("No Installation");
  const run = (command: string, payload: unknown) => {
    const result = session.execute(command, payload, "test");
    if (!result.ok) throw new Error(result.error);
  };
  run("address.set", { address: "tempo/bpm", value: 120 });
  run("macro.create", { id: "hit" });
  run("repeat.create", { id: "r", macroId: "hit", division, offbeat });
  scheduler.follow(session);
  const fires: number[] = [];
  const execute = session.execute.bind(session);
  vi.spyOn(session, "execute").mockImplementation((command, payload, actor) => {
    if (actor === "repeat") fires.push(at);
    return execute(command, payload, actor);
  });
  return {
    fires,
    warnings,
    run,
    session,
    tempo,
    clock(time: number) {
      at = time;
    },
    enabled(value: boolean) {
      run("address.set", { address: "repeat/r/enabled", value });
    },
    tick(time: number) {
      at = time;
      scheduler.tick(at, 12.5);
    },
    close() {
      tempo.close();
      scheduler.follow(undefined);
    },
  };
}

it.each(Object.keys(REPEAT_DIVISIONS) as RepeatDivision[])(
  "runs both phases of the %s grid from beat index zero",
  async (division) => {
    const period = REPEAT_DIVISIONS[division].beats * 500;
    for (const offbeat of [false, true]) {
      const stage = await setup(division, offbeat);
      const point = offbeat ? period / 2 : period;
      stage.enabled(true);
      stage.tick(0);
      stage.tick(point - 13);
      expect(stage.fires).toEqual([]);
      stage.tick(point - 12);
      stage.tick(point);
      stage.tick(point + period);
      expect(stage.fires).toEqual([point - 12, point + period]);
      stage.close();
    }
  },
);

it("fires at the nearest frame with signed compensation, starts strictly Next, and drops missed points", async () => {
  const stage = await setup("1/8");
  stage.run("installation.tempo.compensation", { ms: 10 });
  stage.clock(240);
  stage.enabled(true);
  stage.tick(240);
  stage.tick(475);
  stage.tick(500);
  stage.tick(1_160);
  stage.tick(1_225);
  stage.tick(1_250);
  expect(stage.fires).toEqual([500, 1_250]);
  stage.clock(1_260);
  stage.run("installation.tempo.compensation", { ms: -10 });
  stage.tick(1_475);
  stage.tick(1_500);
  expect(stage.fires.at(-1)).toBe(1_500);
  stage.enabled(false);
  stage.tick(1_750);
  expect(stage.fires).toHaveLength(3);
  stage.close();
});

it("does not repeat a grid point already fired early after a switch cycle", async () => {
  const stage = await setup("1/4");
  stage.enabled(true);
  stage.tick(490);
  stage.clock(495);
  stage.enabled(false);
  stage.enabled(true);
  stage.tick(500);
  stage.tick(1_000);
  expect(stage.fires).toEqual([490, 1_000]);
  stage.close();
});

it("keeps a point between adjacent frame windows when a tick is slightly late", async () => {
  const stage = await setup("1/4");
  stage.enabled(true);
  stage.tick(487.4);
  stage.tick(512.6);
  expect(stage.fires).toEqual([512.6]);
  stage.close();
});

it("uses the new grid after Tap, BPM, Resync, Division and Off-beat changes", async () => {
  const stage = await setup("1/4");
  stage.enabled(true);
  stage.tick(500);
  stage.clock(670);
  stage.run("address.trigger", { address: "tempo/tap" });
  stage.tick(675);
  stage.tick(1_000);
  stage.tick(1_175);
  stage.clock(1_200);
  stage.run("address.set", { address: "tempo/bpm", value: 150 });
  stage.tick(1_575);
  stage.clock(1_590);
  stage.run("repeat.update", { id: "r", division: "1/8", offbeat: true });
  stage.tick(1_675);
  stage.clock(1_700);
  stage.run("address.trigger", { address: "tempo/resync" });
  stage.tick(1_700);
  stage.tick(1_800);
  expect(stage.fires).toEqual([500, 1_175, 1_575, 1_675, 1_800]);
  stage.close();
});

it("logs skipped actions once for each enable period and stops after removal", async () => {
  const stage = await setup("1/4");
  stage.run("macro.actions.add", {
    macroId: "hit",
    actions: [{ kind: "set", address: "installation/master", value: 0.5 }],
  });
  // A linked Address is skipped when the Macro runs.
  stage.run("controller.create", { id: "fader", kind: "number" });
  stage.run("link.create", {
    controllerId: "fader",
    addresses: ["installation/master"],
  });
  stage.enabled(true);
  stage.tick(500);
  stage.tick(1_000);
  expect(stage.warnings).toHaveLength(1);
  stage.enabled(false);
  stage.enabled(true);
  stage.tick(1_500);
  expect(stage.warnings).toHaveLength(2);
  stage.run("macro.remove", { macroId: "hit" });
  stage.tick(2_000);
  expect(stage.fires).toEqual([500, 1_000, 1_500]);
  stage.close();
});
