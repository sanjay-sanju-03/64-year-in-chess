import type { CollectEvent } from "./types";

export class StreamError extends Error {
  constructor(public code: "malformed" | "incomplete", message: string) {
    super(message);
  }
}

/**
 * Reads a newline-delimited JSON stream of collect events.
 * - Only scans new chunks for line breaks (the final "done" line can be many MB).
 * - Throws StreamError("malformed") on a line that isn't valid JSON.
 * - Throws StreamError("incomplete") if the stream ends without a "done" or "error" event.
 */
export async function readCollectStream(body: ReadableStream<Uint8Array>, onEvent: (ev: CollectEvent) => void): Promise<void> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let pending: string[] = [];
  let finished = false;
  const emit = (line: string) => {
    if (!line.trim()) return;
    let ev: CollectEvent;
    try {
      ev = JSON.parse(line) as CollectEvent;
    } catch {
      throw new StreamError("malformed", "We received data we couldn't read.");
    }
    if (ev.type === "done" || ev.type === "error") finished = true;
    onEvent(ev);
  };
  for (;;) {
    const { value, done } = await reader.read();
    const text = done ? dec.decode() : dec.decode(value, { stream: true });
    let start = 0;
    for (let nl = text.indexOf("\n"); nl !== -1; nl = text.indexOf("\n", start)) {
      pending.push(text.slice(start, nl));
      emit(pending.join(""));
      pending = [];
      start = nl + 1;
    }
    if (start < text.length) pending.push(text.slice(start));
    if (done) break;
  }
  if (pending.length) emit(pending.join(""));
  if (!finished) throw new StreamError("incomplete", "The connection closed before your year finished loading.");
}
