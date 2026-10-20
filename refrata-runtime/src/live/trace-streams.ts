import { settings, type TraceRecorder, type TraceTarget } from "@refrata/core";
import type { ParameterTraceValues } from "@refrata/protocol";

/**
 * One session's trace stream: the Element and Attributes it pinned, what
 * it was last told, and a timer that sends a changed trace at the stream
 * rate. A new pin is told its trace once a tick has recorded it, then
 * again only when it changed; null while the Element does not exist.
 */
export class TraceStream {
  #target: TraceTarget | undefined;
  #sent: string | undefined;
  #latest: TraceRecorder | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  readonly #send: (trace: ParameterTraceValues | null) => void;
  readonly #rateHz: number;

  constructor(
    send: (trace: ParameterTraceValues | null) => void,
    rateHz = Math.min(settings.stream.rateHz, settings.output.rateHz),
  ) {
    this.#send = send;
    this.#rateHz = rateHz;
  }

  /** What the output loop must trace for this session, if anything. */
  get target(): TraceTarget | undefined {
    return this.#target;
  }

  /** Replaces the pin; empty Attributes stop the stream. */
  setTarget(
    element: string,
    attributes: readonly string[],
    latest: TraceRecorder | undefined,
  ): void {
    this.#target =
      attributes.length === 0 ? undefined : { element, attributes };
    this.#sent = undefined;
    this.#latest = latest;
    this.flush();
  }

  /** Another session took over the document: what was sent no longer stands. */
  restart(): void {
    this.#sent = undefined;
  }

  /** The loop stepped again; a change goes out on the next flush. */
  update(latest: TraceRecorder | undefined): void {
    this.#latest = latest;
    if (this.#target === undefined || this.#timer !== undefined) return;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.flush();
    }, 1_000 / this.#rateHz);
  }

  /** Sends the trace when it differs from what the session was last told. */
  flush(): void {
    if (this.#target === undefined) return;
    const trace = this.#latest?.trace(this.#target);
    if (trace === undefined) return;
    const encoded = JSON.stringify(trace);
    if (encoded === this.#sent) return;
    this.#sent = encoded;
    this.#send(JSON.parse(encoded) as ParameterTraceValues | null);
  }

  close(): void {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#target = undefined;
    this.#sent = undefined;
  }
}
