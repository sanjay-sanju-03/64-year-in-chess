/**
 * Original geometric piece set (Bauhaus-inspired, built from primitives).
 * One geometry source feeds the SVG board, story art and canvas exports,
 * so every surface draws the same pieces.
 */
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";

export type Shape =
  | { t: "rect"; x: number; y: number; w: number; h: number; rot?: number }
  | { t: "circle"; cx: number; cy: number; r: number }
  | { t: "poly"; pts: [number, number][] };

const base: Shape = { t: "rect", x: 22, y: 80, w: 56, h: 10 };

export const PIECE_SHAPES: Record<PieceType, Shape[]> = {
  p: [base, { t: "rect", x: 38, y: 54, w: 24, h: 26 }, { t: "circle", cx: 50, cy: 42, r: 15 }],
  r: [
    base,
    { t: "rect", x: 28, y: 38, w: 44, h: 42 },
    { t: "rect", x: 28, y: 20, w: 12, h: 18 },
    { t: "rect", x: 44, y: 20, w: 12, h: 18 },
    { t: "rect", x: 60, y: 20, w: 12, h: 18 },
  ],
  n: [base, { t: "rect", x: 32, y: 26, w: 24, h: 54 }, { t: "rect", x: 32, y: 14, w: 46, h: 22 }],
  b: [
    base,
    { t: "poly", pts: [[36, 80], [64, 80], [57, 50], [43, 50]] },
    { t: "rect", x: 44, y: 14, w: 12, h: 40, rot: 45 },
    { t: "rect", x: 44, y: 14, w: 12, h: 40, rot: -45 },
  ],
  q: [base, { t: "poly", pts: [[30, 80], [70, 80], [60, 44], [40, 44]] }, { t: "circle", cx: 50, cy: 30, r: 17 }],
  k: [base, { t: "rect", x: 34, y: 44, w: 32, h: 36 }, { t: "rect", x: 36, y: 12, w: 28, h: 28, rot: 45 }],
};

export const PIECE_NAMES: Record<PieceType, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/** Draw a piece on a canvas at (x, y) with the given box size. */
export function drawPiece(
  ctx: CanvasRenderingContext2D,
  type: PieceType,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke: string,
) {
  const s = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  for (const sh of PIECE_SHAPES[type]) {
    ctx.beginPath();
    if (sh.t === "rect") {
      ctx.save();
      const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2;
      ctx.translate(cx, cy);
      if (sh.rot) ctx.rotate((sh.rot * Math.PI) / 180);
      ctx.rect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
      ctx.restore();
    } else if (sh.t === "circle") {
      ctx.arc(sh.cx, sh.cy, sh.r, 0, Math.PI * 2);
    } else {
      sh.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
