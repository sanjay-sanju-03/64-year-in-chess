import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { collectYear, MAX_GAMES_PER_YEAR, RETRY_AFTER_CAP_MS } from "./client";
import { collectKey, isCollecting, subscribe } from "./collect-hub";
import { normalizeGame } from "./normalize";
import { yearSchema } from "./schemas";
import { parseArchiveUrl, safeAvatarUrl, safeGameUrl } from "./urls";
import { GET as collectGET } from "@/app/api/collect/[username]/[year]/route";
import { GET as profileGET } from "@/app/api/profile/[username]/route";
import { clientIp, COLLECT_START_LIMIT, isAllowedFetchSite, SlidingWindowLimiter } from "@/lib/server/guard";
import { archiveList, jsonResponse, rawGame } from "@/test/fixtures";
import { drain, instantSleeps, mockFetch } from "@/test/mock-chesscom";
import type { CollectEvent } from "../types";

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const MONTHS = Array.from({ length: 12 }, (_, i) => `2026/${String(i + 1).padStart(2, "0")}`);
const standard = (months = MONTHS, perMonth = 2) => (u: string) =>
  u.endsWith("/player/me") ? jsonResponse({ username: "me" })
  : u.endsWith("/games/archives") ? archiveList("me", months)
  : jsonResponse({ games: Array.from({ length: perMonth }, (_, k) => rawGame(Number(u.slice(-2)) * 100 + k)) });
const done = (evs: CollectEvent[]) => evs.find((e) => e.type === "done") as Extract<CollectEvent, { type: "done" }>;
const monthCalls = (calls: string[]) => calls.filter((c) => /\/games\/\d{4}\/\d{2}$/.test(c));
const collectReq = (u: string, y: string, headers: Record<string, string> = {}) =>
  collectGET(new Request(`http://localhost/api/collect/${u}/${y}`, { headers }), { params: Promise.resolve({ username: u, year: y }) });

/** fetch that resolves after `ms`, or rejects as soon as its signal aborts. Records aborted requests. */
function slowFetch(ms: number) {
  const aborted: string[] = [];
  const started: string[] = [];
  vi.stubGlobal("fetch", vi.fn((u: string, init?: RequestInit) => {
    if (u.endsWith("/player/me")) return Promise.resolve(jsonResponse({ username: "me" }));
    if (u.endsWith("/games/archives")) return Promise.resolve(archiveList("me", MONTHS));
    started.push(u);
    return new Promise<Response>((resolve, reject) => {
      let settled = false;
      const t = setTimeout(() => { settled = true; resolve(jsonResponse({ games: [rawGame(started.length)] })); }, ms);
      init?.signal?.addEventListener("abort", () => {
        if (settled) return; // only count requests that were still in flight
        settled = true;
        clearTimeout(t);
        aborted.push(u);
        reject(new DOMException("aborted", "AbortError"));
      });
    });
  }));
  return { aborted, started };
}

describe("M1: stop work when the browser goes away", () => {
  it("cancelling the response stream aborts the in-flight Chess.com fetch and stops later months", async () => {
    const f = slowFetch(120);
    const res = await collectReq("me", "2026", { "x-real-ip": "10.0.0.1" });
    const reader = res.body!.getReader();
    let text = "";
    while (!text.includes('"type":"month"')) text += new TextDecoder().decode((await reader.read()).value);
    await reader.cancel();
    const startedAtCancel = f.started.length;
    await new Promise((r) => setTimeout(r, 400));
    expect(f.aborted.length).toBe(1);
    expect(f.started.length).toBe(startedAtCancel);
    expect(isCollecting(collectKey("me", 2026))).toBe(false);
  });

  it("aborting the request signal stops collectYear without a done event", async () => {
    const f = slowFetch(80);
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 200);
    const evs = await drain(collectYear("me", 2026, { signal: ctl.signal }));
    expect(evs.some((e) => e.type === "done")).toBe(false);
    expect(f.aborted.length).toBe(1);
    expect(f.started.length).toBeLessThan(12);
  });
});

describe("M2: bounded waits", () => {
  it(`caps Retry-After at ${RETRY_AFTER_CAP_MS} ms`, async () => {
    const delays = instantSleeps();
    let n = 0;
    mockFetch((u) => (/\/games\/2026\/01$/.test(u) && ++n === 1 ? new Response("", { status: 429, headers: { "retry-after": "3600" } }) : standard()(u)));
    await drain(collectYear("me", 2026));
    expect(Math.max(...delays)).toBeLessThanOrEqual(RETRY_AFTER_CAP_MS);
  });

  it("finishes with a done event inside the time budget and marks unfetched months", async () => {
    slowFetch(150);
    const t = Date.now();
    const evs = await drain(collectYear("me", 2026, { budgetMs: 500 }));
    const d = done(evs);
    expect(Date.now() - t).toBeLessThan(2000);
    expect(d).toBeDefined();
    expect(d.data.coverage.complete).toBe(false);
    expect(d.data.coverage.failedMonths.length + d.data.coverage.archiveMonthsFetched).toBe(12);
  });
});

describe("R1.3: per-year game cap", () => {
  it("stops collecting at the cap and says so", async () => {
    const calls = mockFetch(standard(MONTHS, 3));
    const d = done(await drain(collectYear("me", 2026, { maxGames: 5 })));
    expect(d.data.games).toHaveLength(5);
    expect(d.data.coverage.capped).toBe(true);
    expect(d.data.coverage.complete).toBe(false);
    expect(monthCalls(calls)).toHaveLength(2);
    expect(MAX_GAMES_PER_YEAR).toBeGreaterThanOrEqual(20000);
  });
});

describe("L1: untrusted URLs", () => {
  it("game links only point to chess.com over https", () => {
    expect(safeGameUrl("https://www.chess.com/game/live/123", "123")).toBe("https://www.chess.com/game/live/123");
    expect(safeGameUrl("javascript:alert(1)//123", "123")).toBe("https://www.chess.com/game/live/123");
    expect(safeGameUrl("https://evil.example/game/live/123", "123")).toBe("https://www.chess.com/game/live/123");
    expect(safeGameUrl("http://www.chess.com/game/live/123", "123")).toBe("https://www.chess.com/game/live/123");
    expect(safeGameUrl("https://www.chess.com.evil.example/x", "9")).toBe("https://www.chess.com/game/live/9");
    const r = normalizeGame({ ...rawGame(1), url: "javascript:alert(document.cookie)//123456789" }, "me", "x");
    expect(r.ok && r.game.url).toBe("https://www.chess.com/game/live/123456789");
  });
  it("avatars only come from chesscomfiles.com over https", () => {
    expect(safeAvatarUrl("https://images.chesscomfiles.com/u/1.png")).toBe("https://images.chesscomfiles.com/u/1.png");
    expect(safeAvatarUrl("https://evil.example/a.png")).toBeUndefined();
    expect(safeAvatarUrl("https://chesscomfiles.com.evil.example/a.png")).toBeUndefined();
    expect(safeAvatarUrl("javascript:alert(1)")).toBeUndefined();
  });
  it("the profile route drops an off-site avatar", async () => {
    mockFetch((u) => (u.endsWith("/player/me") ? jsonResponse({ username: "me", avatar: "https://evil.example/x.png" }) : archiveList("me", [])));
    const r = await profileGET(new NextRequest("http://localhost/api/profile/me"), { params: Promise.resolve({ username: "me" }) });
    expect((await r.json()).profile.avatar).toBeUndefined();
  });
});

describe("L2: no internal details in month errors", () => {
  it("a schema failure is reported with a fixed message", async () => {
    mockFetch((u) => (/\/games\/2026\/\d{2}$/.test(u) ? jsonResponse({ nope: true }) : standard(["2026/01"])(u)));
    const ev = (await drain(collectYear("me", 2026))).find((e) => e.type === "month-error") as { message: string };
    expect(ev.message).toBe("Couldn't load this month.");
  });
});

describe("L3 + L4: archive URL filtering", () => {
  it("username '2024' requesting 2024 does not pull other years", async () => {
    const calls = mockFetch((u) => (u.endsWith("/player/2024") ? jsonResponse({ username: "2024" })
      : u.endsWith("/games/archives") ? archiveList("2024", ["2023/05", "2023/06", "2024/01"]) : jsonResponse({ games: [] })));
    await drain(collectYear("2024", 2024));
    expect(monthCalls(calls).map((c) => c.slice(-7))).toEqual(["2024/01"]);
  });
  it("ignores archive URLs with other hosts, users, dot-segments or extra paths", async () => {
    const calls = mockFetch((u) => (u.endsWith("/player/me") ? jsonResponse({ username: "me" })
      : u.endsWith("/games/archives") ? jsonResponse({ archives: [
        "https://evil.example/pub/player/me/games/2026/01",
        "https://api.chess.com/pub/player/../../internal/2026/02",
        "https://api.chess.com/pub/player/me@evil.example/games/2026/03",
        "https://api.chess.com/pub/player/someoneelse/games/2026/04",
        "https://api.chess.com/pub/player/me/games/2026/05/extra",
        "https://api.chess.com/pub/player/me/games/2026/06",
      ] }) : jsonResponse({ games: [] })));
    await drain(collectYear("me", 2026));
    expect(calls.every((c) => c.startsWith("https://api.chess.com/pub/player/me"))).toBe(true);
    expect(monthCalls(calls)).toEqual(["https://api.chess.com/pub/player/me/games/2026/06"]);
    expect(parseArchiveUrl("https://api.chess.com/pub/player/../../x/games/2026/01")).toBeNull();
  });
});

describe("L5: strict year parameter", () => {
  it("accepts only four plain digits", () => {
    expect(yearSchema.parse("2024")).toBe(2024);
    for (const y of [" 2024", "2024 ", "0x7E8", "2.024e3", "2024.0", "+2024", "0002024", "2024abc", "1999", "3000", ""])
      expect(yearSchema.safeParse(y).success, y).toBe(false);
  });
});

describe("R1.2: de-duplication and per-IP start limit", () => {
  it("two concurrent requests for the same user/year share one collection", async () => {
    const calls = mockFetch(standard(MONTHS.slice(0, 3)));
    const start = (s: AbortSignal) => collectYear("me", 2026, { signal: s });
    const [a, b] = await Promise.all([drain(subscribe(collectKey("me", 2026), start)), drain(subscribe(collectKey("ME", 2026), start))]);
    expect(done(a).data.games.length).toBe(6);
    expect(done(b).data.games.length).toBe(6);
    expect(monthCalls(calls)).toHaveLength(3);
  });

  it("one subscriber leaving does not stop the collection for the other", async () => {
    const f = slowFetch(40);
    const start = (s: AbortSignal) => collectYear("me", 2026, { signal: s });
    const leaver = new AbortController();
    setTimeout(() => leaver.abort(), 60);
    const [, stayer] = await Promise.all([drain(subscribe(collectKey("me", 2026), start, leaver.signal)), drain(subscribe(collectKey("me", 2026), start))]);
    expect(done(stayer)).toBeDefined();
    expect(f.aborted).toHaveLength(0);
  });

  it(`limits one IP to ${COLLECT_START_LIMIT.perWindow} new collections per window`, async () => {
    mockFetch(standard(["2026/01"]));
    const statuses: number[] = [];
    for (let i = 0; i < COLLECT_START_LIMIT.perWindow + 1; i++) {
      const r = await collectReq("me", "2026", { "x-real-ip": "203.0.113.9" });
      statuses.push(r.status);
      await r.text();
    }
    expect(statuses.slice(0, -1).every((s) => s === 200)).toBe(true);
    const last = await collectReq("me", "2026", { "x-real-ip": "203.0.113.9" });
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await last.json()).code).toBe("too_many_requests");
    expect((await collectReq("me", "2026", { "x-real-ip": "198.51.100.7" })).status).toBe(200);
  });

  it("limiter window slides", () => {
    let t = 0;
    const l = new SlidingWindowLimiter(2, 1000, () => t);
    expect(l.take("a").ok).toBe(true);
    expect(l.take("a").ok).toBe(true);
    expect(l.take("a")).toEqual({ ok: false, retryAfterSec: 1 });
    t = 1001;
    expect(l.take("a").ok).toBe(true);
  });

  it("reads the client IP from Vercel's headers", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("R1.4: Sec-Fetch-Site same-origin check", () => {
  it("rejects cross-site browser requests and allows same-origin, typed URLs and non-browser clients", async () => {
    expect(isAllowedFetchSite(new Headers({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isAllowedFetchSite(new Headers({ "sec-fetch-site": "same-site" }))).toBe(false);
    expect(isAllowedFetchSite(new Headers({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isAllowedFetchSite(new Headers({ "sec-fetch-site": "none" }))).toBe(true);
    expect(isAllowedFetchSite(new Headers())).toBe(true);
    const calls = mockFetch(standard());
    expect((await collectReq("me", "2026", { "sec-fetch-site": "cross-site" })).status).toBe(403);
    const p = await profileGET(new NextRequest("http://localhost/api/profile/me", { headers: { "sec-fetch-site": "cross-site" } }), { params: Promise.resolve({ username: "me" }) });
    expect(p.status).toBe(403);
    expect(calls).toHaveLength(0);
  });
});
