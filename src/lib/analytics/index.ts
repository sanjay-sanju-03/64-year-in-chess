import type { EndingKind, NormalizedGame } from "../types";

export const MIN_OPENING_SAMPLE = 10;
export const MIN_OPPONENT_SAMPLE = 3;

export interface Record3 {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  /** (wins + 0.5 * draws) / decided-or-drawn games, 0-100. */
  scorePct: number;
  winPct: number;
}

export function record(games: NormalizedGame[]): Record3 {
  const eligible = games.filter((g) => g.result !== "unknown");
  const wins = eligible.filter((g) => g.result === "win").length;
  const losses = eligible.filter((g) => g.result === "loss").length;
  const draws = eligible.filter((g) => g.result === "draw").length;
  const n = eligible.length;
  return {
    games: n,
    wins,
    losses,
    draws,
    scorePct: n ? ((wins + draws * 0.5) / n) * 100 : 0,
    winPct: n ? (wins / n) * 100 : 0,
  };
}

// ---------- time helpers ----------
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(ts: number, tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
    });
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday as string };
}
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function filterToYear(games: NormalizedGame[], year: number, tz: string) {
  return games.filter((g) => parts(g.endTime, tz).year === year).sort((a, b) => a.endTime - b.endTime);
}

// ---------- modules ----------
export function monthlyActivity(games: NormalizedGame[], tz: string) {
  const out = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, ...record([]), games: 0 }) as Record3 & { month: number });
  for (let m = 1; m <= 12; m++) {
    const r = record(games.filter((g) => parts(g.endTime, tz).month === m));
    out[m - 1] = { month: m, ...r, games: games.filter((g) => parts(g.endTime, tz).month === m).length };
  }
  return out;
}

export function dailyActivity(games: NormalizedGame[], tz: string) {
  const map = new Map<string, number>();
  for (const g of games) {
    const d = parts(g.endTime, tz).day;
    map.set(d, (map.get(d) ?? 0) + 1);
  }
  return [...map].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));
}

export function weekdayDistribution(games: NormalizedGame[], tz: string) {
  const counts = Object.fromEntries(WEEKDAYS.map((d) => [d, 0]));
  for (const g of games) counts[parts(g.endTime, tz).weekday]++;
  return WEEKDAYS.map((day) => ({ day, games: counts[day] }));
}

export function streaks(games: NormalizedGame[]) {
  let win = 0, lose = 0, unbeaten = 0, bw = 0, bl = 0, bu = 0;
  for (const g of games) {
    if (g.result === "unknown") continue;
    win = g.result === "win" ? win + 1 : 0;
    lose = g.result === "loss" ? lose + 1 : 0;
    unbeaten = g.result !== "loss" ? unbeaten + 1 : 0;
    bw = Math.max(bw, win);
    bl = Math.max(bl, lose);
    bu = Math.max(bu, unbeaten);
  }
  return { longestWin: bw, longestLoss: bl, longestUnbeaten: bu };
}

export function groupRecords<K extends string>(games: NormalizedGame[], key: (g: NormalizedGame) => K | undefined) {
  const groups = new Map<K, NormalizedGame[]>();
  for (const g of games) {
    const k = key(g);
    if (k === undefined) continue;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(g);
  }
  return [...groups].map(([name, gs]) => ({ name, ...record(gs), avgMoves: avg(gs.map((g) => g.moveCount)) }))
    .sort((a, b) => b.games - a.games);
}

function avg(xs: (number | undefined)[]): number | undefined {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
}

export function colourPerformance(games: NormalizedGame[]) {
  return groupRecords(games, (g) => g.userColor);
}

export function timeClassPerformance(games: NormalizedGame[]) {
  return groupRecords(games, (g) => (g.rules === "chess" ? g.timeClass : undefined));
}

export function variantCounts(games: NormalizedGame[]) {
  return groupRecords(games, (g) => g.rules);
}

export function openingStats(games: NormalizedGame[]) {
  const withOpening = games.filter((g) => g.openingFamily && g.rules === "chess");
  const rows = groupRecords(withOpening, (g) => g.openingFamily).map((r) => ({
    ...r,
    meaningful: r.games >= MIN_OPENING_SAMPLE,
  }));
  const byColour = (c: "white" | "black") =>
    groupRecords(withOpening.filter((g) => g.userColor === c), (g) => g.openingFamily).slice(0, 5);
  const meaningful = rows.filter((r) => r.meaningful);
  const best = [...meaningful].sort((a, b) => b.scorePct - a.scorePct)[0];
  const distinct = rows.length;
  return {
    sampleSize: withOpening.length,
    top: rows.slice(0, 10),
    white: byColour("white"),
    black: byColour("black"),
    /** Only set when an opening has >= MIN_OPENING_SAMPLE games. */
    bestPerforming: best,
    distinct,
    /** Share of games outside the single most-played opening; 0 when no data. */
    diversity: rows.length && withOpening.length ? 1 - rows[0].games / withOpening.length : 0,
  };
}

export function opponentStats(games: NormalizedGame[]) {
  const rows = groupRecords(games, (g) => g.opponentUsername.toLowerCase()).map((r) => ({
    ...r,
    display: games.find((g) => g.opponentUsername.toLowerCase() === r.name)!.opponentUsername,
    sufficient: r.games >= MIN_OPPONENT_SAMPLE,
  }));
  const rivals = rows.slice(0, 5);
  const toughest = rows.filter((r) => r.sufficient).sort((a, b) => a.scorePct - b.scorePct || b.games - a.games)[0];
  return { rivals, toughest, uniqueOpponents: rows.length };
}

export function endings(games: NormalizedGame[]) {
  const count = (result: "win" | "loss" | "draw") => {
    const m = new Map<EndingKind, number>();
    for (const g of games.filter((x) => x.result === result)) m.set(g.ending, (m.get(g.ending) ?? 0) + 1);
    return [...m].map(([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n);
  };
  const wins = count("win"), losses = count("loss"), draws = count("draw");
  const mates = games.filter((g) => g.result === "win" && g.ending === "checkmate" && g.moveCount);
  const wonWithMoves = games.filter((g) => g.result === "win" && g.moveCount);
  const withMoves = games.filter((g) => g.moveCount);
  return {
    wins, losses, draws,
    shortestCheckmate: mates.sort((a, b) => a.moveCount! - b.moveCount!)[0],
    fastestWin: [...wonWithMoves].sort((a, b) => a.moveCount! - b.moveCount!)[0],
    longestGame: [...withMoves].sort((a, b) => b.moveCount! - a.moveCount!)[0],
    avgMoves: avg(withMoves.map((g) => g.moveCount)),
    lengthSample: withMoves.length,
  };
}

/** Recorded-game ratings only. Not year-start / year-end ratings. */
export function ratingSnapshots(games: NormalizedGame[]) {
  const byClass = new Map<string, { t: number; rating: number; url: string }[]>();
  for (const g of games) {
    if (g.rules !== "chess" || !g.timeClass || g.userRating === undefined) continue;
    (byClass.get(g.timeClass) ?? byClass.set(g.timeClass, []).get(g.timeClass)!).push({ t: g.endTime, rating: g.userRating, url: g.url });
  }
  return [...byClass].map(([timeClass, pts]) => {
    const first = pts[0], last = pts[pts.length - 1];
    const peak = pts.reduce((a, b) => (b.rating > a.rating ? b : a));
    const low = pts.reduce((a, b) => (b.rating < a.rating ? b : a));
    return { timeClass, points: pts, first, last, peak, low, sample: pts.length };
  }).sort((a, b) => b.sample - a.sample);
}

export function selectHighlights(games: NormalizedGame[]) {
  const chess = games.filter((g) => g.rules === "chess");
  const upset = chess
    .filter((g) => g.result === "win" && g.opponentRating !== undefined)
    .sort((a, b) => b.opponentRating! - a.opponentRating!)[0];
  const longestWin = chess.filter((g) => g.result === "win" && g.moveCount).sort((a, b) => b.moveCount! - a.moveCount!)[0];
  return [
    upset && { label: "Highest-rated opponent defeated", game: upset },
    longestWin && { label: "Longest game won", game: longestWin },
  ].filter(Boolean) as { label: string; game: NormalizedGame }[];
}

export interface Trait { name: string; why: string }

/** Documented thresholds. Each trait cites the measured value. */
export function personality(games: NormalizedGame[], tz: string): Trait[] {
  const n = games.length;
  if (n < 30) return [];
  const traits: Trait[] = [];
  const tc = timeClassPerformance(games);
  const top = tc[0];
  if (top && top.games / n >= 0.6)
    traits.push({ name: `The ${top.name[0].toUpperCase()}${top.name.slice(1)} Specialist`, why: `Your data suggests this: ${Math.round((top.games / n) * 100)}% of your games were ${top.name}.` });
  const o = openingStats(games);
  if (o.sampleSize >= 50 && o.distinct >= 15 && o.diversity >= 0.85)
    traits.push({ name: "The Opening Explorer", why: `Your data suggests this: ${o.distinct} different opening families across ${o.sampleSize} games, none above 15%.` });
  const months = monthlyActivity(games, tz).filter((m) => m.games >= 5).length;
  if (months >= 9) traits.push({ name: "The Consistent Competitor", why: `You played at least 5 games in ${months} of 12 months.` });
  const a = avg(games.map((g) => g.moveCount));
  if (a !== undefined && a >= 40 && games.filter((g) => g.moveCount).length >= 30)
    traits.push({ name: "The Endurance Player", why: `Your average game lasted ${a.toFixed(0)} moves.` });
  return traits;
}

export function buildAnalytics(games: NormalizedGame[], year: number, tz: string) {
  const inYear = filterToYear(games, year, tz);
  const std = inYear.filter((g) => g.rules === "chess");
  const summary = record(inYear);
  const daily = dailyActivity(inYear, tz);
  const monthly = monthlyActivity(inYear, tz);
  const busiestMonth = [...monthly].sort((a, b) => b.games - a.games)[0];
  const busiestDay = [...daily].sort((a, b) => b.count - a.count)[0];
  return {
    year, tz,
    totalGames: inYear.length,
    standardGames: std.length,
    summary,
    ratedGames: inYear.filter((g) => g.rated === true).length,
    ratedKnown: inYear.filter((g) => g.rated !== undefined).length,
    activeDays: daily.length,
    avgGamesPerActiveDay: daily.length ? inYear.length / daily.length : 0,
    busiestMonth: busiestMonth?.games ? busiestMonth : undefined,
    busiestDay,
    monthly,
    daily,
    weekdays: weekdayDistribution(inYear, tz),
    streaks: streaks(inYear),
    colours: colourPerformance(std),
    timeClasses: timeClassPerformance(inYear),
    variants: variantCounts(inYear),
    openings: openingStats(std),
    opponents: opponentStats(inYear),
    endings: endings(std),
    ratings: ratingSnapshots(inYear),
    highlights: selectHighlights(inYear),
    traits: personality(std, tz),
    accuracyGames: inYear.filter((g) => g.userAccuracy !== undefined).length,
  };
}
export type Analytics = ReturnType<typeof buildAnalytics>;
