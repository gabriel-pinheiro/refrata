import { REPEAT_DIVISIONS, type Document, type Repeat } from "@refrata/core";

import type { DocumentSession } from "../documents/document-session.ts";

export interface RepeatGrid {
  /** Steady clock time of the most recent change to this grid. */
  readonly changedAt: number;
  next(division: number, offbeat: boolean, after: number): number;
}

interface Schedule {
  readonly division: Repeat["division"];
  readonly offbeat: boolean;
  readonly editedAt: number;
  readonly warned: Set<string>;
  grid?: RepeatGrid;
  next?: number;
}

/** One cursor per enabled Repeat. Tick uses the same steady clock as Tempo. */
export class RepeatScheduler {
  #session: DocumentSession | undefined;
  #previousTick: number | undefined;
  #unsubscribe: (() => void) | undefined;
  readonly #enabled = new Map<string, Schedule>();
  readonly #lastFired = new Map<string, number>();

  constructor(
    readonly now: () => number,
    readonly grid: () => RepeatGrid | undefined,
    readonly log: (message: string) => void,
  ) {}

  follow(session: DocumentSession | undefined): void {
    if (session === this.#session) return;
    this.#unsubscribe?.();
    this.#enabled.clear();
    this.#lastFired.clear();
    this.#previousTick = undefined;
    this.#session = session;
    if (session === undefined) return;
    this.#update(session.document);
    this.#unsubscribe = session.onDelta((delta) => {
      if (
        delta.patches.some(
          ({ path }) =>
            path[0] === "repeats" ||
            (path[0] === "operational" && path[1] === "repeats"),
        )
      )
        this.#update(session.document);
    });
  }

  #update(document: Document): void {
    const at = this.now();
    for (const id of this.#lastFired.keys())
      if (document.repeats[id] === undefined) this.#lastFired.delete(id);
    for (const id of this.#enabled.keys())
      if (
        document.operational.repeats[id] !== true ||
        document.repeats[id] === undefined
      )
        this.#enabled.delete(id);
    for (const id of Object.keys(document.operational.repeats)) {
      const repeat = document.repeats[id];
      if (repeat === undefined) continue;
      const current = this.#enabled.get(id);
      if (
        current?.division === repeat.division &&
        current.offbeat === repeat.offbeat
      )
        continue;
      this.#enabled.set(id, {
        editedAt: at,
        division: repeat.division,
        offbeat: repeat.offbeat,
        warned: current?.warned ?? new Set(),
      });
    }
  }

  tick(at: number, halfFrame: number): void {
    const session = this.#session;
    if (session === undefined) return;
    const previous = this.#previousTick;
    this.#previousTick = at;
    // Adjacent frames keep the grid covered through timer jitter. Once the
    // gap rounds to two frames, points outside this frame's window are missed.
    const lower =
      previous !== undefined && at - previous < 3 * halfFrame
        ? Math.min(at - halfFrame, previous + halfFrame)
        : at - halfFrame;
    for (const id of [...this.#enabled.keys()]) {
      const schedule = this.#enabled.get(id);
      const repeat = session.document.repeats[id];
      const grid = this.grid();
      if (
        schedule === undefined ||
        repeat === undefined ||
        grid === undefined ||
        session.document.macros[repeat.macroId]?.kind !== "macro"
      )
        continue;
      const division = REPEAT_DIVISIONS[schedule.division].beats;
      if (schedule.grid !== grid || schedule.next === undefined) {
        schedule.grid = grid;
        schedule.next = grid.next(
          division,
          schedule.offbeat,
          Math.max(
            schedule.editedAt,
            grid.changedAt,
            this.#lastFired.get(id) ?? -Infinity,
          ),
        );
      }
      if (schedule.next < lower)
        schedule.next = grid.next(division, schedule.offbeat, lower);
      if (schedule.next > at + halfFrame) continue;

      this.#lastFired.set(id, schedule.next);
      schedule.next = grid.next(division, schedule.offbeat, schedule.next);
      const result = session.execute(
        "address.trigger",
        { address: `macro/${repeat.macroId}/run` },
        "repeat",
      );
      if (!result.ok) continue;
      for (const warning of result.warnings ?? []) {
        if (schedule.warned.has(warning)) continue;
        schedule.warned.add(warning);
        this.log(`Repeat “${repeat.name}”: ${warning}`);
      }
    }
  }
}
