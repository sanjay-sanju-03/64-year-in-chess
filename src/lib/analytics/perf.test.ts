import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { buildAnalytics, dailyActivity, downsamplePoints, filterToYear, localParts, monthlyActivity, opponentStats, weekdayDistribution } from "./index";
import { compactPgn, normalizeGame } from "../chesscom/normalize";
import { buildReplay } from "../replay";
import { CLOCK_MOVES, rawGame } from "@/test/fixtures";
import type { NormalizedGame } from "../types";

const norm = (raw: unknown) => { const r = normalizeGame(raw, "me", "2026-01"); if (!r.ok) throw new Error(r.reason); return r.game; };

/** Reference implementation: the original per-game Intl lookup. */
const refFmt = new Map<string, Intl.DateTimeFormat>();
function intlParts(ts: number, tz: string) {
  let f = refFmt.get(tz);
  if (!f) refFmt.set(tz, (f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })));
  const p = Object.fromEntries(f.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday };
}

describe("H2: fast local-date parts match Intl exactly", () => {
  const zones = ["UTC", "America/New_York", "Europe/London", "Australia/Lord_Howe", "Asia/Kathmandu", "Pacific/Kiritimati", "Etc/GMT+12", "Pacific/Chatham", "America/St_Johns", "Asia/Calcutta"];
  // Every 47 minutes across 2026 (hits every hour and quarter-hour over time), plus the seconds around DST changes.
  const stamps: number[] = [];
  for (let t = Date.UTC(2025, 11, 30) / 1000; t < Date.UTC(2027, 0, 2) / 1000; t += 47 * 60) stamps.push(t);
  for (const iso of ["2026-03-08T06:59:59Z", "2026-03-08T07:00:00Z", "2026-11-01T05:59:59Z", "2026-11-01T06:00:00Z", "2026-03-29T00:59:59Z", "2026-03-29T01:00:00Z", "2026-04-04T14:59:59Z", "2026-04-04T15:00:00Z", "2026-10-03T15:29:59Z", "2026-10-03T15:30:00Z"])
    stamps.push(Date.parse(iso) / 1000);
  for (const tz of zones) {
    it(tz, () => {
      const bad = stamps.filter((t) => JSON.stringify(localParts(t, tz)) !== JSON.stringify(intlParts(t, tz)));
      expect(bad.map((t) => new Date(t * 1000).toISOString()).slice(0, 5)).toEqual([]);
    }, 30000);
  }
});

describe("H2: rewritten modules give the same answers", () => {
  const games: NormalizedGame[] = Array.from({ length: 3000 }, (_, i) => norm(rawGame(i, { opponents: 97, spacing: 9000 })));
  for (const tz of ["UTC", "America/New_York", "Pacific/Kiritimati"]) {
    it(`monthly, daily, weekday and opponents (${tz})`, () => {
      const year = filterToYear(games, 2026, tz);
      const ref = year.map((g) => intlParts(g.endTime, tz));
      expect(monthlyActivity(year, tz).map((m) => m.games)).toEqual(Array.from({ length: 12 }, (_, i) => ref.filter((p) => p.month === i + 1).length));
      const days = new Map<string, number>();
      ref.forEach((p) => days.set(p.day, (days.get(p.day) ?? 0) + 1));
      expect(dailyActivity(year, tz)).toEqual([...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, count]) => ({ date, count })));
      expect(weekdayDistribution(year, tz).reduce((s, d) => s + d.games, 0)).toBe(year.length);
      expect(weekdayDistribution(year, tz).find((d) => d.day === "Mon")!.games).toBe(ref.filter((p) => p.weekday === "Mon").length);
    });
  }
  it("opponent display names keep the first casing seen", () => {
    const g = [norm({ ...rawGame(1), white: { username: "me", result: "win" }, black: { username: "RivalX", result: "resigned" } }),
      norm({ ...rawGame(2, {}), url: "https://www.chess.com/game/live/2", white: { username: "rivalx", result: "win" }, black: { username: "me", result: "resigned" } })];
    expect(opponentStats(g).rivals[0]).toMatchObject({ display: "RivalX", games: 2 });
  });
});

describe("H2: 20k-game year", () => {
  it("buildAnalytics finishes well under the old ~12-20 s", () => {
    const games = Array.from({ length: 20000 }, (_, i) => norm(rawGame(i, { opponents: 6000 })));
    for (const tz of ["UTC", "America/New_York"]) {
      const t = performance.now();
      const a = buildAnalytics(games, 2026, tz);
      const ms = performance.now() - t;
      expect(a.totalGames).toBeGreaterThan(19000);
      expect(ms, `${tz}: ${ms.toFixed(0)} ms`).toBeLessThan(2500); // target < 1 s; generous ceiling for slow CI machines
    }
  }, 60000);

  it("downsamplePoints bounds the chart while keeping first, last, peak and low", () => {
    const pts = Array.from({ length: 6667 }, (_, i) => ({ t: i, rating: 1500 + Math.round(200 * Math.sin(i / 300)), url: String(i) }));
    const peak = pts.reduce((a, b) => (b.rating > a.rating ? b : a));
    const low = pts.reduce((a, b) => (b.rating < a.rating ? b : a));
    const out = downsamplePoints(pts, 400, [peak, low]);
    expect(out.length).toBeLessThanOrEqual(404);
    for (const p of [pts[0], pts.at(-1)!, peak, low]) expect(out).toContain(p);
    expect(out.every((p, i) => i === 0 || p.t > out[i - 1].t)).toBe(true);
    expect(downsamplePoints(pts.slice(0, 10), 400)).toHaveLength(10);
  });
});

describe("M10: compact PGN", () => {
  const pgn = `[Event "Live Chess"]\n[ECO "B90"]\n\n${CLOCK_MOVES}\n`;
  it("drops clock comments and black move numbers but keeps headers and moves", () => {
    const c = compactPgn(pgn)!;
    expect(c).not.toContain("%clk");
    expect(c).not.toMatch(/\d+\.\.\./);
    expect(c).toContain('[ECO "B90"]');
    expect(c.length).toBeLessThan(pgn.length * 0.45);
    const before = new Chess(); before.loadPgn(pgn);
    const after = new Chess(); after.loadPgn(c);
    expect(after.history()).toEqual(before.history());
    expect(after.fen()).toBe(before.fen());
  });
  it("keeps SetUp/FEN so Chess960 games still replay", () => {
    const c960 = `[SetUp "1"]\n[FEN "bqnrkbnr/pppppppp/8/8/8/8/PPPPPPPP/BQNRKBNR w KQkq - 0 1"]\n\n1. g3 {[%clk 0:01:00]} 1... g6 {[%clk 0:01:00]} 2. Nf3 Nf6 3. Bg2 Bg7 4. O-O O-O *`;
    expect(buildReplay(compactPgn(c960))?.moves).toHaveLength(8);
  });
  it("normalizeGame stores the compact PGN and still counts plies", () => {
    const g = norm(rawGame(1));
    expect(g.pgn).not.toContain("%clk");
    expect(g.plyCount).toBe(20);
  });
});
