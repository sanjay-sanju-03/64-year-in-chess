import { describe, expect, it } from "vitest";
import { normalizeGame, countPlies, openingFromUrl } from "../chesscom/normalize";
import { buildAnalytics, filterToYear, openingStats, record, scoreText, streaks } from "./index";
import type { NormalizedGame } from "../types";

const PGN = `[Event "Live Chess"]\n[ECO "B20"]\n\n1. e4 {[%clk 0:03:00]} 1... c5 {[%clk 0:03:00]} 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6 7. f4 Be7 8. Qf3 Qc7 9. O-O-O Nbd7 10. g4 b5 11. Bxf6 Nxf6 12. g5 Nd7 13. f5 Nc5 14. Qh3 Bb7 15. fxe6 fxe6 16. Rhf1 Rf8 17. Rxf8+ Bxf8 18. Nf5 exf5 19. Qxh7 1-0`;

function raw(over: Record<string, unknown> = {}) {
  return {
    url: "https://www.chess.com/game/live/100000001",
    pgn: PGN,
    time_control: "180",
    time_class: "blitz",
    rules: "chess",
    rated: true,
    end_time: Date.UTC(2026, 5, 15, 12) / 1000,
    eco: "https://www.chess.com/openings/Sicilian-Defense-Open-2...d6-3.d4",
    white: { username: "Me", rating: 1500, result: "win" },
    black: { username: "Them", rating: 1600, result: "resigned" },
    ...over,
  };
}
const norm = (o: unknown, month = "2026-06") => {
  const r = normalizeGame(o, "me", month);
  if (!r.ok) throw new Error(r.reason);
  return r.game;
};

describe("normalizeGame", () => {
  it("reads result and ending from the user's perspective as White", () => {
    const g = norm(raw());
    expect(g.userColor).toBe("white");
    expect(g.result).toBe("win");
    expect(g.ending).toBe("resignation");
    expect(g.opponentRating).toBe(1600);
  });
  it("reads result from the user's perspective as Black", () => {
    const g = norm(raw({ white: { username: "Them", rating: 1600, result: "checkmated" }, black: { username: "ME", rating: 1500, result: "win" } }));
    expect(g.userColor).toBe("black");
    expect(g.result).toBe("win");
    expect(g.ending).toBe("checkmate");
  });
  it("classifies losses and draws", () => {
    expect(norm(raw({ white: { username: "Me", result: "timeout" }, black: { username: "Them", result: "win" } })).ending).toBe("timeout");
    const d = norm(raw({ white: { username: "Me", result: "repetition" }, black: { username: "Them", result: "repetition" } }));
    expect(d.result).toBe("draw");
    expect(d.ending).toBe("repetition");
  });
  it("marks unclassifiable codes as unknown instead of guessing", () => {
    const g = norm(raw({ white: { username: "Me", result: "weird" }, black: { username: "Them", result: "weird" } }));
    expect(g.result).toBe("unknown");
  });
  it("rejects games without the player or end time", () => {
    expect(normalizeGame(raw({ end_time: undefined }), "me", "x").ok).toBe(false);
    expect(normalizeGame(raw(), "someone", "x").ok).toBe(false);
  });
  it("does not invent missing ratings", () => {
    const g = norm(raw({ white: { username: "Me", result: "win" } }));
    expect(g.userRating).toBeUndefined();
    expect(g.dataQuality.missingFields).toContain("userRating");
  });
});

describe("pgn and openings", () => {
  it("counts plies from movetext", () => {
    expect(countPlies(PGN)).toBe(37);
  });
  it("returns undefined for malformed or empty PGN", () => {
    expect(countPlies("")).toBeUndefined();
    expect(countPlies("1. e4 e5 2. Zz9 foo")).toBeUndefined();
    expect(norm(raw({ pgn: "garbage" })).dataQuality.pgnParsed).toBe(false);
  });
  it("derives opening name and family from the ECO URL", () => {
    expect(openingFromUrl("https://www.chess.com/openings/Modern-Defense-Averbakh-Variation-4...Nd7-5.Be2-e5")).toEqual({
      name: "Modern Defense Averbakh Variation",
      family: "Modern Defense",
    });
  });
});

describe("analytics", () => {
  const mk = (result: "win" | "loss" | "draw", i: number): NormalizedGame =>
    norm(
      raw({
        url: `https://www.chess.com/game/live/${200000000 + i}`,
        end_time: Date.UTC(2026, 0, 1 + i, 12) / 1000,
        white: { username: "Me", rating: 1500, result: result === "win" ? "win" : result === "loss" ? "resigned" : "agreed" },
        black: { username: "Them", rating: 1500, result: result === "win" ? "resigned" : result === "loss" ? "win" : "agreed" },
      }),
    );

  it("computes score% = (W + 0.5D) / games", () => {
    const r = record([mk("win", 1), mk("draw", 2), mk("loss", 3), mk("loss", 4)]);
    expect(r.scorePct).toBeCloseTo(37.5);
    expect(r.winPct).toBe(25);
  });
  it("computes streaks", () => {
    const s = streaks(["win", "win", "draw", "loss", "loss", "loss", "win"].map((r, i) => mk(r as "win", i)));
    expect(s).toEqual({ longestWin: 2, longestLoss: 3, longestUnbeaten: 3 });
  });
  it("applies the year boundary in the chosen timezone", () => {
    const g = norm(raw({ end_time: Date.UTC(2026, 11, 31, 23, 30) / 1000 }));
    expect(filterToYear([g], 2026, "UTC")).toHaveLength(1);
    expect(filterToYear([g], 2026, "Asia/Tokyo")).toHaveLength(0);
  });
  it("only crowns a best opening when the sample is meaningful", () => {
    const few = Array.from({ length: 3 }, (_, i) => mk("win", i));
    expect(openingStats(few).bestPerforming).toBeUndefined();
    const many = Array.from({ length: 12 }, (_, i) => mk("win", i));
    expect(openingStats(many).bestPerforming?.games).toBe(12);
  });
  it("builds an analytics payload for an empty year without NaN", () => {
    const a = buildAnalytics([], 2026, "UTC");
    expect(a.totalGames).toBe(0);
    expect(a.summary.scorePct).toBe(0);
    expect(a.ratings).toEqual([]);
    expect(a.traits).toEqual([]);
  });
  it("labels ratings as recorded-game snapshots with peak and sample", () => {
    const a = buildAnalytics([mk("win", 1), mk("loss", 2)], 2026, "UTC");
    expect(a.ratings[0].sample).toBe(2);
    expect(a.ratings[0].peak.rating).toBe(1500);
  });
});
describe("L11: score with no decided games", () => {
  it("shows a dash instead of 0% when no game has a known result", () => {
    expect(scoreText(record([]))).toBe("—");
    expect(scoreText({ games: 0, scorePct: 0 }, 0)).toBe("—");
  });
  it("formats a real score", () => {
    expect(scoreText({ games: 4, scorePct: 62.5 })).toBe("62.5%");
    expect(scoreText({ games: 4, scorePct: 62.5 }, 0)).toBe("63%");
    expect(scoreText({ games: 3, scorePct: 0 })).toBe("0.0%");
  });
});
