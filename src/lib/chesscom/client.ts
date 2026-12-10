import "server-only";
import { archivesSchema, monthSchema, profileSchema, type Profile } from "./schemas";
import { normalizeGame } from "./normalize";
import { parseArchiveUrl, safeAvatarUrl } from "./urls";
import type { CollectEvent, NormalizedGame } from "../types";

// Fixed official host. Callers pass usernames only, never URLs (SSRF guard).
const BASE = "https://api.chess.com/pub";
const UA =
  process.env.CHESSCOM_USER_AGENT ??
  "64-year-in-chess/0.1 (independent recap tool; set CHESSCOM_USER_AGENT with contact email)";

/** Longest we honour a Retry-After header. */
export const RETRY_AFTER_CAP_MS = 10_000;
/** Time budget for one collection, safely under the route's maxDuration of 300 s. */
export const COLLECT_BUDGET_MS = 240_000;
/** Most games kept for one year. Bounds memory and the size of the final event. */
export const MAX_GAMES_PER_YEAR = 25_000;
const REQUEST_TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  constructor(
    public code: "not_found" | "gone" | "rate_limited" | "unavailable" | "invalid" | "aborted" | "timeout",
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  attempts?: number;
  store?: boolean;
  /** Abort everything (client went away). */
  signal?: AbortSignal;
  /** Absolute time (ms since epoch) after which no new request or wait may start. */
  deadline?: number;
}

/** setTimeout-based wait that ends early (with an ApiError) if the signal aborts. */
function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new ApiError("aborted", "Request cancelled."));
    const onAbort = () => { clearTimeout(t); reject(new ApiError("aborted", "Request cancelled.")); };
    const t = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Sequential-friendly GET with backoff on 429/5xx and network/timeout errors.
 * Small endpoints (profile, archive list) use the Next data cache. Monthly archives
 * can be several MB, beyond the 2 MB cache limit, and contain raw PGNs we don't
 * want to persist, so they are fetched with `no-store`.
 */
async function getJson(path: string, { attempts = 4, store = true, signal, deadline = Infinity }: RequestOptions = {}): Promise<unknown> {
  let delay = 1000;
  for (let i = 0; i < attempts; i++) {
    if (signal?.aborted) throw new ApiError("aborted", "Request cancelled.");
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ApiError("timeout", "Ran out of time.");
    const timeout = AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, remaining));
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        ...(store ? { next: { revalidate: 3600 } } : { cache: "no-store" as const }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (res.ok) return await res.json();
    } catch (e) {
      if (signal?.aborted) throw new ApiError("aborted", "Request cancelled.");
      // A complete body that isn't JSON won't parse on a second try either.
      if (e instanceof SyntaxError) throw new ApiError("unavailable", "Chess.com sent a response we couldn't read.");
      // Network failure, timeout, or a body that was cut off mid-download.
      if (i === attempts - 1) throw new ApiError("unavailable", "Chess.com could not be reached.");
      await sleep(Math.min(delay, Math.max(0, deadline - Date.now())), signal);
      delay *= 2;
      continue;
    }
    if (res.status === 404) throw new ApiError("not_found", "Not found.");
    if (res.status === 410) throw new ApiError("gone", "This data is no longer available.");
    if (res.status === 429 || res.status >= 500) {
      if (i === attempts - 1)
        throw new ApiError(
          res.status === 429 ? "rate_limited" : "unavailable",
          res.status === 429 ? "Chess.com is rate-limiting requests." : "Chess.com is unavailable.",
        );
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait = Math.min(retryAfter > 0 ? retryAfter * 1000 : delay, RETRY_AFTER_CAP_MS);
      if (Date.now() + wait >= deadline) throw new ApiError("timeout", "Ran out of time.");
      await sleep(wait, signal);
      delay *= 2;
      continue;
    }
    throw new ApiError("unavailable", `Unexpected response (${res.status}).`);
  }
  throw new ApiError("unavailable", "Request failed.");
}

export async function fetchProfile(username: string, opts: RequestOptions = {}): Promise<Profile> {
  try {
    const p = profileSchema.parse(await getJson(`/player/${encodeURIComponent(username.toLowerCase())}`, opts));
    return { ...p, avatar: safeAvatarUrl(p.avatar) };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.code === "not_found") throw new ApiError("not_found", `No public Chess.com player named “${username}”.`);
      throw e;
    }
    throw new ApiError("unavailable", "Unexpected profile response.");
  }
}

export async function fetchArchiveUrls(username: string, opts: RequestOptions = {}): Promise<string[]> {
  const data = archivesSchema.parse(await getJson(`/player/${encodeURIComponent(username.toLowerCase())}/games/archives`, opts));
  return data.archives;
}

/** Years with at least one monthly archive. */
export function yearsFromArchives(urls: string[]): number[] {
  const set = new Set<number>();
  for (const u of urls) {
    const a = parseArchiveUrl(u);
    if (a) set.add(a.year);
  }
  return [...set].sort((a, b) => b - a);
}

export interface CollectOptions {
  /** Stop all work when aborted (e.g. the browser closed the stream). */
  signal?: AbortSignal;
  budgetMs?: number;
  maxGames?: number;
}

/** Collects a year sequentially, emitting genuine progress events. */
export async function* collectYear(username: string, year: number, opts: CollectOptions = {}): AsyncGenerator<CollectEvent> {
  const { signal, budgetMs = COLLECT_BUDGET_MS, maxGames = MAX_GAMES_PER_YEAR } = opts;
  const deadline = Date.now() + budgetMs;
  const req = { signal, deadline };
  yield { type: "stage", stage: "profile", detail: "Finding your profile" };
  try {
    await fetchProfile(username, req);
    yield { type: "stage", stage: "archives", detail: "Discovering your game archives" };
    const me = username.toLowerCase();
    // Only well-formed archive URLs for this player and this year (no other hosts, users, paths or years).
    const months = (await fetchArchiveUrls(username, req))
      .map(parseArchiveUrl)
      .filter((a): a is NonNullable<typeof a> => !!a && a.user === me && a.year === year);
    if (months.length === 0) {
      yield { type: "error", code: "no_archives", message: `No public archives for ${year}.` };
      return;
    }

    yield { type: "stage", stage: "games", detail: "Collecting available games" };
    const seen = new Set<string>();
    const games: NormalizedGame[] = [];
    const skipped = new Map<string, number>();
    const failedMonths: string[] = [];
    let received = 0;
    let duplicates = 0;
    let fetched = 0;
    let capped = false;

    for (let i = 0; i < months.length; i++) {
      if (signal?.aborted) return;
      const { month, path } = months[i];
      try {
        const data = monthSchema.parse(await getJson(path, { store: false, ...req }));
        fetched++;
        let kept = 0;
        for (const raw of data.games) {
          received++;
          let out: ReturnType<typeof normalizeGame>;
          try {
            out = normalizeGame(raw, username, month);
          } catch {
            out = { ok: false, reason: "Unreadable game record" }; // one odd game must not fail the month
          }
          if (!out.ok) {
            skipped.set(out.reason, (skipped.get(out.reason) ?? 0) + 1);
            continue;
          }
          if (seen.has(out.game.id)) {
            duplicates++;
            continue;
          }
          if (games.length >= maxGames) {
            capped = true;
            break;
          }
          seen.add(out.game.id);
          games.push(out.game);
          kept++;
        }
        yield { type: "month", month, index: i + 1, total: months.length, games: kept };
        if (capped) break;
      } catch (e) {
        if (signal?.aborted || (e instanceof ApiError && e.code === "aborted")) return;
        console.error(`[collect] ${username} ${month}:`, e instanceof Error ? e.message : e);
        if (e instanceof ApiError && e.code === "timeout") {
          // Out of time: report this and every remaining month as not loaded, then finish normally.
          for (const m of months.slice(i)) {
            failedMonths.push(m.month);
            yield { type: "month-error", month: m.month, message: "Ran out of time for this month." };
          }
          break;
        }
        failedMonths.push(month);
        const limited = e instanceof ApiError && e.code === "rate_limited";
        yield { type: "month-error", month, message: limited ? "Chess.com asked us to slow down." : "Couldn't load this month." };
        if (limited) break;
      }
    }

    yield {
      type: "done",
      data: {
        username,
        year,
        games,
        coverage: {
          archiveMonthsTotal: months.length,
          archiveMonthsFetched: fetched,
          failedMonths,
          gamesReceived: received,
          gamesKept: games.length,
          duplicatesRemoved: duplicates,
          skipped: [...skipped].map(([reason, count]) => ({ reason, count })),
          capped,
          complete: failedMonths.length === 0 && !capped,
        },
      },
    };
  } catch (e) {
    if (signal?.aborted || (e instanceof ApiError && e.code === "aborted")) return;
    if (e instanceof ApiError) yield { type: "error", code: e.code === "timeout" ? "unavailable" : e.code, message: e.code === "timeout" ? "Chess.com took too long to answer." : e.message };
    else yield { type: "error", code: "unavailable", message: "Unexpected error while collecting games." };
  }
}
