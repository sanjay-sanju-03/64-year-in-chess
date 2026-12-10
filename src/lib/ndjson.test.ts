import { describe, expect, it } from "vitest";
import { readCollectStream, StreamError } from "./ndjson";
import type { CollectEvent } from "./types";

/** A stream that delivers the given text split into arbitrary chunks (including mid-line and mid-character). */
function streamOf(text: string, chunk = 7) {
  const bytes = new TextEncoder().encode(text);
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i >= bytes.length) return c.close();
      c.enqueue(bytes.slice(i, i + chunk));
      i += chunk;
    },
  });
}
const done = '{"type":"done","data":{"username":"me","year":2026,"games":[],"coverage":{}}}';

async function read(text: string, chunk?: number) {
  const evs: CollectEvent[] = [];
  await readCollectStream(streamOf(text, chunk), (e) => evs.push(e));
  return evs;
}

describe("M3: readCollectStream", () => {
  it("reads events split across arbitrary chunks, including multi-byte characters", async () => {
    const text = `{"type":"stage","stage":"profile","detail":"Ünïcødé ♞"}\n{"type":"month","month":"2026-01","index":1,"total":1,"games":3}\n${done}\n`;
    for (const chunk of [1, 3, 7, 64, 10000]) {
      const evs = await read(text, chunk);
      expect(evs.map((e) => e.type)).toEqual(["stage", "month", "done"]);
      expect((evs[0] as { detail: string }).detail).toBe("Ünïcødé ♞");
    }
  });
  it("accepts a final line without a trailing newline", async () => {
    expect((await read(`{"type":"stage","stage":"profile"}\n${done}`)).at(-1)!.type).toBe("done");
  });
  it("an error event also counts as a proper ending", async () => {
    await expect(read('{"type":"error","code":"no_archives","message":"x"}\n')).resolves.toHaveLength(1);
  });
  it("throws 'incomplete' when the stream ends without done or error", async () => {
    const p = read('{"type":"stage","stage":"profile"}\n{"type":"month","month":"2026-01","index":1,"total":2,"games":3}\n');
    await expect(p).rejects.toBeInstanceOf(StreamError);
    await expect(p).rejects.toMatchObject({ code: "incomplete" });
  });
  it("throws 'malformed' on a broken line instead of a generic network error", async () => {
    await expect(read('{"type":"stage","stage":"pro\n' + done + "\n")).rejects.toMatchObject({ code: "malformed" });
  });
  it("propagates a mid-stream network drop", async () => {
    let n = 0;
    const s = new ReadableStream<Uint8Array>({
      pull(c) {
        if (n++ === 0) c.enqueue(new TextEncoder().encode('{"type":"stage","stage":"profile"}\n'));
        else c.error(new TypeError("network error"));
      },
    });
    await expect(readCollectStream(s, () => {})).rejects.toBeInstanceOf(TypeError);
  });
  it("handles a large final line quickly", async () => {
    const big = JSON.stringify({ type: "done", data: { games: Array.from({ length: 40000 }, (_, i) => ({ id: String(i), pgn: "x".repeat(300) })) } });
    const t = performance.now();
    await read(big + "\n", 65536);
    expect(performance.now() - t).toBeLessThan(3000);
  });
});
