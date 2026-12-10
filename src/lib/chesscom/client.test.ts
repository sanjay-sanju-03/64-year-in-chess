import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiError, collectYear, fetchProfile } from "./client";
import { openingFromUrl } from "./normalize";
import { GET as profileGET } from "@/app/api/profile/[username]/route";
import { archiveList, jsonResponse, rawGame } from "@/test/fixtures";
import { drain, instantSleeps, mockFetch } from "@/test/mock-chesscom";
import type { CollectEvent } from "../types";

beforeEach(() => { instantSleeps(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const profileReq = (u: string) => profileGET(new NextRequest(`http://localhost/api/profile/${u}`), { params: Promise.resolve({ username: u }) });
const done = (evs: CollectEvent[]) => evs.find((e) => e.type === "done") as Extract<CollectEvent, { type: "done" }>;

describe("M5: one malformed game never fails a month", () => {
  it("openingFromUrl tolerates a malformed %-escape", () => {
    expect(() => openingFromUrl("https://www.chess.com/openings/Foo-%E0%A4%A-Defense")).not.toThrow();
    expect(openingFromUrl("https://www.chess.com/openings/Foo-%E0%A4%A-Defense").family).toBe("Foo %E0%A4%A Defense");
  });

  it("collectYear keeps the rest of the month when one game is broken", async () => {
    mockFetch((u) =>
      u.endsWith("/player/me") ? jsonResponse({ username: "me" })
      : u.endsWith("/games/archives") ? archiveList("me", ["2026/01"])
      : jsonResponse({ games: [rawGame(1), { ...rawGame(2), eco: "https://www.chess.com/openings/Bad-%E0%A4%A" }, rawGame(3)] }));
    const d = done(await drain(collectYear("me", 2026)));
    expect(d.data.coverage.failedMonths).toEqual([]);
    expect(d.data.coverage.gamesKept).toBe(3);
  });
});

describe("M6: profile route reports archive outages instead of 'no games'", () => {
  it("returns 502 when the archive list is unavailable", async () => {
    mockFetch((u) => (u.endsWith("/player/me") ? jsonResponse({ username: "me" }) : new Response("", { status: 503 })));
    const r = await profileReq("me");
    expect(r.status).toBe(502);
    expect((await r.json()).code).toBe("unavailable");
  });
  it("returns 429 when the archive list is rate limited", async () => {
    mockFetch((u) => (u.endsWith("/player/me") ? jsonResponse({ username: "me" }) : new Response("", { status: 429 })));
    expect((await profileReq("me")).status).toBe(429);
  });
  it("still treats a missing archive list as a player with no games", async () => {
    mockFetch((u) => (u.endsWith("/player/me") ? jsonResponse({ username: "me" }) : new Response("", { status: 404 })));
    const r = await profileReq("me");
    expect(r.status).toBe(200);
    expect((await r.json()).years).toEqual([]);
  });
  it("lists years when archives load", async () => {
    mockFetch((u) => (u.endsWith("/player/me") ? jsonResponse({ username: "me" }) : archiveList("me", ["2025/03", "2026/01"])));
    expect((await (await profileReq("me")).json()).years).toEqual([2026, 2025]);
  });
});
describe("L11: unreadable JSON is not retried", () => {
  it("fails a 200 response with a non-JSON body after one request", async () => {
    const calls = mockFetch(() => new Response("<html>maintenance</html>", { status: 200 }));
    const err = await fetchProfile("me").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("unavailable");
    expect(calls).toHaveLength(1);
  });
  it("still retries a body cut off by the network", async () => {
    let n = 0;
    const calls = mockFetch(() => {
      if (n++ > 0) return jsonResponse({ username: "me" });
      const body = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"user')); c.error(new TypeError("terminated")); } });
      return new Response(body, { status: 200 });
    });
    expect((await fetchProfile("me")).username).toBe("me");
    expect(calls).toHaveLength(2);
  });
});
