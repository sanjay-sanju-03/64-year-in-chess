import "server-only";
import { archivesSchema, monthSchema, profileSchema, type Profile } from "./schemas";
import { normalizeGame } from "./normalize";
import type { CollectEvent, NormalizedGame } from "../types";

// Fixed official host. Callers pass usernames only, never URLs (SSRF guard).
const BASE = "https://api.chess.com/pub";
const UA =
  process.env.CHESSCOM_USER_AGENT ??
  "64-year-in-chess/0.1 (independent recap tool; set CHESSCOM_USER_AGENT with contact email)";

export class ApiError extends Error {
  constructor(
    public code: "not_found" | "gone" | "rate_limited" | "unavailable" | "invalid",
    message: string,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sequential-friendly GET with backoff on 429/5xx and network/timeout errors.
 * Small endpoints (profile, archive list) use the Next data cache. Monthly archives
 * can be several MB, beyond the 2 MB cache limit, and contain raw PGNs we don't
 * want to persist, so they are fetched with `no-store`.
 */
async function getJson(path: string, { attempts = 4, store = true }: { attempts?: number; store?: boolean } = {}): Promise<unknown> {
  let delay = 1000;
  for (let i = 0; i < attempts; i++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        ...(store ? { next: { revalidate: 3600 } } : { cache: "no-store" as const }),
        signal: AbortSignal.timeout(60000),
      });
      if (res.ok) return await res.json();
    } catch {
      // Network failure, timeout, or a body that was cut off mid-download.
      if (i === attempts - 1) throw new ApiError("unavailable", "Chess.com could not be reached.");
      await sleep(delay);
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
      await sleep(retryAfter > 0 ? retryAfter * 1000 : delay);
      delay *= 2;
      continue;
    }
    throw new ApiError("unavailable", `Unexpected response (${res.status}).`);
  }
  throw new ApiError("unavailable", "Request failed.");
}

export async function fetchProfile(username: string): Promise<Profile> {
  try {
    return profileSchema.parse(await getJson(`/player/${encodeURIComponent(username.toLowerCase())}`));
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.code === "not_found") throw new ApiError("not_found", `No public Chess.com player named “${username}”.`);
      throw e;
    }
    throw new ApiError("unavailable", "Unexpected profile response.");
  }
}

export async function fetchArchiveUrls(username: string): Promise<string[]> {
  const data = archivesSchema.parse(await getJson(`/player/${encodeURIComponent(username.toLowerCase())}/games/archives`));
  return data.archives;
}

/** Years with at least one monthly archive. */
export function yearsFromArchives(urls: string[]): number[] {
  const set = new Set<number>();
  for (const u of urls) {
    const m = u.match(/\/(\d{4})\/\d{2}$/);
    if (m) set.add(Number(m[1]));
  }
  return [...set].sort((a, b) => b - a);
}

/** Collects a year sequentially, emitting genuine progress events. */
export async function* collectYear(username: string, year: number): AsyncGenerator<CollectEvent> {
  yield { type: "stage", stage: "profile", detail: "Finding your profile" };
  try {
    await fetchProfile(username);
    yield { type: "stage", stage: "archives", detail: "Discovering your game archives" };
    const urls = (await fetchArchiveUrls(username)).filter((u) => u.includes(`/${year}/`));
    if (urls.length === 0) {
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

    for (let i = 0; i < urls.length; i++) {
      const month = urls[i].split("/").slice(-2).join("-");
      try {
        const path = urls[i].replace(BASE, "");
        if (!urls[i].startsWith(`${BASE}/player/`)) throw new ApiError("invalid", "Unexpected archive URL");
        const data = monthSchema.parse(await getJson(path, { store: false }));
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
          seen.add(out.game.id);
          games.push(out.game);
          kept++;
        }
        yield { type: "month", month, index: i + 1, total: urls.length, games: kept };
      } catch (e) {
        failedMonths.push(month);
        yield { type: "month-error", month, message: e instanceof Error ? e.message : "Failed" };
        if (e instanceof ApiError && e.code === "rate_limited") break;
      }
    }

    yield {
      type: "done",
      data: {
        username,
        year,
        games,
        coverage: {
          archiveMonthsTotal: urls.length,
          archiveMonthsFetched: fetched,
          failedMonths,
          gamesReceived: received,
          gamesKept: games.length,
          duplicatesRemoved: duplicates,
          skipped: [...skipped].map(([reason, count]) => ({ reason, count })),
          complete: failedMonths.length === 0,
        },
      },
    };
  } catch (e) {
    if (e instanceof ApiError) yield { type: "error", code: e.code, message: e.message };
    else yield { type: "error", code: "unavailable", message: "Unexpected error while collecting games." };
  }
}
