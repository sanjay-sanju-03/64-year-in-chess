import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { buildReplay } from "./replay";

const sq = (frame: { square: string; type: string; color: string }[]) =>
  Object.fromEntries(frame.map((p) => [p.square, p.color + p.type]));

/** Every tracked frame must match chess.js's own position for that ply. */
function expectFramesMatchEngine(pgn: string) {
  const r = buildReplay(pgn)!;
  expect(r).not.toBeNull();
  r.moves.forEach((m, i) => {
    const engine: Record<string, string> = {};
    new Chess(m.after).board().forEach((row, ri) => row.forEach((p, ci) => { if (p) engine["abcdefgh"[ci] + (8 - ri)] = p.color + p.type; }));
    expect(sq(r.frames[i + 1])).toEqual(engine);
  });
  return r;
}

describe("buildReplay", () => {
  it("tracks castling on both sides", () => {
    const r = expectFramesMatchEngine("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O d6 5. d3 Be6 6. Nc3 Qd7 7. Be3 O-O-O *");
    const rook = r.frames[7].find((p) => p.square === "f1" && p.type === "r");
    expect(rook?.id).toBe("wr-h1");
  });
  it("tracks en passant and records the captured pawn", () => {
    const r = expectFramesMatchEngine("1. e4 a6 2. e5 d5 3. exd6 *");
    expect(r.captured[5]).toEqual([{ type: "p", color: "b" }]);
  });
  it("tracks promotion while keeping the pawn's identity", () => {
    const r = expectFramesMatchEngine("1. h4 g5 2. hxg5 Nf6 3. gxf6 Rg8 4. fxe7 Rh8 5. exf8=Q+ *");
    const q = r.frames.at(-1)!.find((p) => p.square === "f8");
    expect(q).toMatchObject({ type: "q", color: "w", id: "wp-h2" });
    expect(r.checks.at(-1)).toBe("e8");
  });
  it("returns null for unusable PGN", () => {
    expect(buildReplay(undefined)).toBeNull();
    expect(buildReplay("not a game")).toBeNull();
  });
});
