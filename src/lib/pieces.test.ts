import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Piece } from "@/components/piece";
import {
  detailColor, drawPiece, KING_CROSS, KNIGHT_HEAD, PIECE_HEIGHT_MM, PIECE_SHAPES, PROFILES, ROOK_BATTLEMENTS, type PieceType, type Pt,
} from "./pieces";

const TYPES: PieceType[] = ["k", "q", "b", "n", "r", "p"];
const maxY = (pts: Pt[]) => Math.max(...pts.map((p) => p[1]));
const shapePts = (t: PieceType) =>
  PIECE_SHAPES[t].flatMap((s) => (s.t === "circle" ? [[s.cx - s.r, s.cy - s.r], [s.cx + s.r, s.cy + s.r]] : s.t === "dot" ? [[s.cx, s.cy]] : s.pts) as Pt[]);

describe("Staunton proportions", () => {
  it("uses the FIDE height order and sizes (mm)", () => {
    expect(PIECE_HEIGHT_MM).toEqual({ k: 95, q: 85, b: 70, n: 60, r: 55, p: 50 });
    expect(maxY(PROFILES.k.pts.concat(KING_CROSS))).toBeCloseTo(95, 1);
    expect(maxY(PROFILES.q.pts)).toBeCloseTo(85, 1);
    expect(maxY(PROFILES.b.pts)).toBeCloseTo(70, 1);
    expect(maxY(KNIGHT_HEAD)).toBeCloseTo(60, 1);
    expect(ROOK_BATTLEMENTS.top).toBe(55);
    expect(maxY(PROFILES.p.pts)).toBeCloseTo(50, 1);
  });
  it("gives the king a base 40-50% of its height", () => {
    const base = 2 * Math.max(...PROFILES.k.pts.filter((p) => p[1] < 10).map((p) => p[0]));
    expect(base / 95).toBeGreaterThanOrEqual(0.4);
    expect(base / 95).toBeLessThanOrEqual(0.5);
  });
  it("closes every turned profile on the axis so the lathe is solid", () => {
    for (const p of Object.values(PROFILES)) {
      expect(p.pts[0]).toEqual([0, 0]);
      expect(p.pts.at(-1)![0]).toBeCloseTo(0, 6);
      expect(p.pts.every(([r]) => r >= -1e-9)).toBe(true);
    }
  });
});

describe("2D icons", () => {
  it("fit the tight board crop and stand on the same ground line", () => {
    for (const t of TYPES) {
      const pts = shapePts(t);
      expect(Math.min(...pts.map((p) => p[0])), t).toBeGreaterThan(18);
      expect(Math.max(...pts.map((p) => p[0])), t).toBeLessThan(82);
      expect(Math.min(...pts.map((p) => p[1])), t).toBeGreaterThan(5);
      expect(Math.max(...pts.map((p) => p[1])), t).toBeCloseTo(91, 1);
    }
  });
  it("keeps the real height order on screen", () => {
    const top = (t: PieceType) => Math.min(...shapePts(t).map((p) => p[1]));
    const order = TYPES.map(top);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("draws turned pieces symmetrically about the centre line", () => {
    for (const t of ["k", "q", "b", "r", "p"] as const) {
      const body = PIECE_SHAPES[t][0];
      if (body.t !== "poly") throw new Error("body should be a polygon");
      const xs = body.pts.map((p) => p[0]);
      expect(Math.min(...xs) + Math.max(...xs), t).toBeCloseTo(100, 1);
    }
  });
  it("carves detail lines in cream on dark pieces and in the outline colour otherwise", () => {
    expect(detailColor("var(--ink)", "var(--ink)")).toBe("var(--cream)");
    expect(detailColor("var(--paper)", "var(--ink)")).toBe("var(--ink)");
    const dark = renderToStaticMarkup(createElement(Piece, { type: "n", fill: "var(--ink)", stroke: "var(--ink)", tight: true }));
    expect(dark).toContain('stroke="var(--cream)"');
    expect(dark).toMatch(/<ellipse[^>]*fill="var\(--cream\)"/);
  });
  it("gives each icon its own shading gradient id", () => {
    const html = renderToStaticMarkup(createElement("div", null, createElement(Piece, { type: "k" }), createElement(Piece, { type: "q" })));
    const ids = [...html.matchAll(/linearGradient id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(html).toContain(`url(#${id})`);
  });
});

describe("canvas export", () => {
  it("paints every body part with fill, shading and outline, and every carving once", () => {
    const calls: string[] = [];
    const ctx = new Proxy({}, {
      get: (_, k) => (k === "createLinearGradient" ? () => ({ addColorStop: () => {} }) : (...a: unknown[]) => { calls.push(String(k)); return a; }),
      set: () => true,
    }) as unknown as CanvasRenderingContext2D;
    drawPiece(ctx, "q", 0, 0, 200, "#ff6a55", "#141216");
    const parts = PIECE_SHAPES.q;
    const bodies = parts.filter((s) => s.t === "poly" || s.t === "circle").length;
    const lines = parts.filter((s) => s.t === "line").length;
    expect(calls.filter((c) => c === "fill")).toHaveLength(bodies * 2);
    expect(calls.filter((c) => c === "stroke")).toHaveLength(bodies + lines);
  });
});
