import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { MATE_IN_ONE, findMate, knightDistance, knightMoves, makeQuest } from "./puzzles";

describe("mate-in-one puzzles", () => {
  for (const p of MATE_IN_ONE) {
    it(`${p.name} is a legal position with a mate in one`, () => {
      const c = new Chess(p.fen);
      expect(c.isGameOver()).toBe(false);
      // The side that just moved must not be left in check (otherwise "capture the king" becomes legal).
      const parts = p.fen.split(" ");
      parts[1] = parts[1] === "w" ? "b" : "w";
      parts[3] = "-";
      expect(new Chess(parts.join(" ")).inCheck(), "side not to move is in check").toBe(false);
      expect(c.moves({ verbose: true }).some((m) => m.captured === "k"), "a king can be captured").toBe(false);
      const m = findMate(p.fen);
      expect(m, "no mating move found").toBeDefined();
      c.move(m!);
      expect(c.isCheckmate()).toBe(true);
    });
  }
});

describe("knight quest", () => {
  it("finds shortest routes and respects blocked squares", () => {
    expect(knightDistance("a1", "b3", new Set())).toBe(1);
    expect(knightDistance("a1", "h8", new Set())).toBe(6);
    expect(knightMoves("a1", new Set(["b3"]))).toEqual(["c2"]);
  });
  it("generates solvable quests of 3 to 5 hops", () => {
    let seed = 42;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 25; i++) {
      const q = makeQuest(rand);
      expect(q.best).toBeGreaterThanOrEqual(3);
      expect(q.best).toBeLessThanOrEqual(5);
      expect(knightDistance(q.start, q.goal, new Set(q.rocks))).toBe(q.best);
      expect(q.rocks).not.toContain(q.start);
      expect(q.rocks).not.toContain(q.goal);
    }
  });
});
