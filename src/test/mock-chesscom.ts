import { vi } from "vitest";

/** Replace global fetch with a handler. Returns the list of requested URLs. Never touches the network. */
export function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
    const url = typeof u === "string" ? u : u instanceof URL ? u.href : u.url;
    calls.push(url);
    return handler(url, init);
  }));
  return calls;
}

/** Make retry/back-off sleeps instant. Returns the requested delays in ms. */
export function instantSleeps() {
  const delays: number[] = [];
  const real = globalThis.setTimeout;
  vi.stubGlobal("setTimeout", ((fn: () => void, ms?: number) => { delays.push(ms ?? 0); return real(fn, 0); }) as typeof setTimeout);
  return delays;
}

export async function drain<T>(gen: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const e of gen) out.push(e);
  return out;
}
