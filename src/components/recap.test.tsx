// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { collectYear } from "@/lib/chesscom/client";
import { readRecapUrl, recapSearch } from "@/lib/recap-state";
import type { CollectEvent, CollectedYear } from "@/lib/types";
import { archiveList, jsonResponse, rawGame } from "@/test/fixtures";
import { drain, mockFetch } from "@/test/mock-chesscom";
// The real story and lab are large; these stand-ins keep the props contract the recap relies on.
vi.mock("./story", async () => {
  const { createElement: h } = await import("react");
  return { Story: ({ onLab }: { onLab: (t: { tab: string }) => void }) => h("div", null, "STORY", h("button", { onClick: () => onLab({ tab: "Ratings" }) }, "to ratings")) };
});
vi.mock("./lab", async () => {
  const { createElement: h, useEffect, useState } = await import("react");
  return {
    Lab: ({ initial, onTab }: { initial: { tab: string }; onTab?: (t: string) => void }) => {
      const [tab, setTab] = useState(initial.tab);
      useEffect(() => { onTab?.(tab); }, [tab, onTab]);
      return h("div", null, `LAB:${tab}`, h("button", { onClick: () => setTab("Openings") }, "openings tab"));
    },
  };
});
import { Recap } from "./recap";
const ndjson = (events: CollectEvent[]) => new Response(events.map((e) => JSON.stringify(e)).join("\n") + "\n", { headers: { "content-type": "application/x-ndjson" } });
let year: CollectedYear;
beforeAll(async () => {
  window.scrollTo = () => {}; // jsdom doesn't implement it
  mockFetch((u) =>
    u.endsWith("/player/me") ? jsonResponse({ username: "me" })
    : u.endsWith("/games/archives") ? archiveList("me", ["2026/01"])
    : jsonResponse({ games: Array.from({ length: 30 }, (_, i) => rawGame(i, { start: Date.UTC(2026, 0, 10) })) }));
  const evs = await drain(collectYear("me", 2026));
  year = (evs.find((e) => e.type === "done") as Extract<CollectEvent, { type: "done" }>).data;
  vi.unstubAllGlobals();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
/** Serves the app's own /api routes from memory. Returns the requested URLs. */
function serveApi(collect: () => Response) {
  return mockFetch((u) => (u.startsWith("/api/profile/") ? jsonResponse({ profile: { username: "me" } }) : collect()));
}
const collects = (calls: string[]) => calls.filter((u) => u.startsWith("/api/collect/")).length;
describe("M9: recap view lives in the URL", () => {
  it("parses and writes the view and lab tab", () => {
    expect(readRecapUrl("")).toEqual({ view: "intro", tab: "Overview" });
    expect(readRecapUrl("?view=story")).toEqual({ view: "story", tab: "Overview" });
    expect(readRecapUrl("?view=lab&tab=Ratings")).toEqual({ view: "lab", tab: "Ratings" });
    expect(readRecapUrl("?view=lab&tab=<script>")).toEqual({ view: "lab", tab: "Overview" });
    expect(readRecapUrl("?view=admin")).toEqual({ view: "intro", tab: "Overview" });
    expect(recapSearch("intro", "Ratings")).toBe("");
    expect(recapSearch("story", "Ratings")).toBe("?view=story");
    expect(recapSearch("lab", "Share")).toBe("?view=lab&tab=Share");
  });
  it("pushes views, replaces lab tabs, follows Back, and reuses the collected year", async () => {
    window.history.replaceState(null, "", "/recap/me/2026");
    const calls = serveApi(() => ndjson([{ type: "stage", stage: "profile" }, { type: "done", data: year }]));
    const first = render(<Recap username="me" year={2026} />);
    fireEvent.click(await screen.findByRole("button", { name: /Play my story/ }));
    expect(window.location.search).toBe("?view=story");
    expect(screen.getByText("STORY")).toBeTruthy();
    const depth = window.history.length;
    fireEvent.click(screen.getByRole("button", { name: "to ratings" }));
    expect(window.location.search).toBe("?view=lab&tab=Ratings");
    expect(screen.getByText("LAB:Ratings")).toBeTruthy();
    expect(window.history.length).toBe(depth + 1);
    fireEvent.click(screen.getByRole("button", { name: "openings tab" }));
    expect(window.location.search).toBe("?view=lab&tab=Openings");
    expect(window.history.length).toBe(depth + 1);
    window.history.back();
    await screen.findByText("STORY");
    expect(window.location.search).toBe("?view=story");
    window.history.forward();
    await screen.findByText("LAB:Openings");
    expect(collects(calls)).toBe(1);
    // Leaving and coming back (or a Back navigation that remounts the page) shows the year at once.
    first.unmount();
    render(<Recap username="ME" year={2026} />);
    expect(screen.getByText("LAB:Openings")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect(collects(calls)).toBe(1);
  });
  it("Try again downloads a fresh copy", async () => {
    window.history.replaceState(null, "", "/recap/patchy/2026");
    const partial = { ...year, coverage: { ...year.coverage, complete: false, failedMonths: ["2026-02"] } };
    const calls = serveApi(() => ndjson([{ type: "done", data: partial }]));
    render(<Recap username="patchy" year={2026} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try loading again" }));
    await waitFor(() => expect(collects(calls)).toBe(2));
  });
});
describe("L11: closed accounts", () => {
  it.each(["gone", "not_found"])("explains a %s account without offering a pointless retry", async (code) => {
    window.history.replaceState(null, "", `/recap/closed-${code}/2026`);
    serveApi(() => ndjson([{ type: "error", code, message: "This data is no longer available." }]));
    render(<Recap username={`closed-${code}`} year={2026} />);
    expect(await screen.findByRole("heading", { name: "This account is closed or unavailable." })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Pick another year" })).toBeTruthy();
  });
});
