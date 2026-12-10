import "server-only";
import type { CollectEvent } from "../types";

/**
 * In-process de-duplication of collections. Concurrent requests for the same
 * user/year share one run: every subscriber replays the events so far, then
 * follows live ones. When the last subscriber leaves, the run is aborted.
 * Per instance only: separate serverless instances do not share runs.
 */
interface Run {
  events: CollectEvent[];
  finished: boolean;
  waiters: Set<() => void>;
  ctl: AbortController;
  subscribers: number;
}

const runs = new Map<string, Run>();

const wake = (run: Run) => {
  const w = [...run.waiters];
  run.waiters.clear();
  w.forEach((f) => f());
};

export const collectKey = (username: string, year: number) => `${username.toLowerCase()}/${year}`;

export function isCollecting(key: string) {
  return runs.has(key);
}

function getRun(key: string, start: (signal: AbortSignal) => AsyncIterable<CollectEvent>): Run {
  const existing = runs.get(key);
  if (existing) return existing;
  const run: Run = { events: [], finished: false, waiters: new Set(), ctl: new AbortController(), subscribers: 0 };
  runs.set(key, run);
  void (async () => {
    try {
      for await (const ev of start(run.ctl.signal)) {
        run.events.push(ev);
        wake(run);
      }
    } catch {
      run.events.push({ type: "error", code: "unavailable", message: "Unexpected error while collecting games." });
    } finally {
      run.finished = true;
      if (runs.get(key) === run) runs.delete(key);
      wake(run);
    }
  })();
  return run;
}

/** Subscribe to the (possibly shared) collection for `key`. Ends when the run finishes or `signal` aborts. */
export async function* subscribe(
  key: string,
  start: (signal: AbortSignal) => AsyncIterable<CollectEvent>,
  signal?: AbortSignal,
): AsyncGenerator<CollectEvent> {
  const run = getRun(key, start);
  run.subscribers++;
  let left = false;
  const leave = () => {
    if (left) return;
    left = true;
    run.subscribers--;
    if (run.subscribers === 0 && !run.finished) {
      run.ctl.abort();
      if (runs.get(key) === run) runs.delete(key);
    }
  };
  const onAbort = () => { leave(); wake(run); };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    let i = 0;
    for (;;) {
      if (signal?.aborted) return;
      while (i < run.events.length) yield run.events[i++];
      if (run.finished || signal?.aborted) return;
      await new Promise<void>((resolve) => run.waiters.add(resolve));
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    leave();
  }
}
