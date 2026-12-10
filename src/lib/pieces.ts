/**
 * Staunton piece set, drawn from real proportions.
 *
 * Heights follow the FIDE recommendation (king 95 mm, queen 85, bishop 70, knight 60, rook 55,
 * pawn 50) with base diameters at 40-50% of the height. Each round piece is a half-profile
 * (radius, height) in millimetres: the 3D hero spins it into a lathe, and the 2D icons mirror it
 * into a silhouette. Parts that aren't round (knight head, king cross, rook battlements, queen
 * coronet, bishop notch) are described once here too, so every surface draws the same set.
 */
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type Pt = [number, number];

export type Shape =
  /** Filled and outlined body part. */
  | { t: "poly"; pts: Pt[] }
  | { t: "circle"; cx: number; cy: number; r: number }
  /** Carved detail line (no fill). */
  | { t: "line"; pts: Pt[] }
  /** Small carved dot, filled with the detail colour (eyes, nostrils). */
  | { t: "dot"; cx: number; cy: number; rx: number; ry: number };

/* ---------- profile helpers (mm) ---------- */

function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 10): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}
function bez(p0: Pt, c1: Pt, c2: Pt, p3: Pt, n = 12): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}
/** Builds a path from segments; curves start from the previous point. */
class Path {
  pts: Pt[] = [];
  at(x: number, y: number) { this.pts.push([x, y]); return this; }
  arc(cx: number, cy: number, r: number, a0: number, a1: number, n?: number) { this.pts.push(...arc(cx, cy, r, a0, a1, n)); return this; }
  bez(c1: Pt, c2: Pt, end: Pt, n?: number) { this.pts.push(...bez(this.last, c1, c2, end, n)); return this; }
  get last(): Pt { return this.pts[this.pts.length - 1]; }
}

/**
 * Staunton foot: a flat plinth, a rounded torus, a cove and a small bead, ending where the
 * stem starts. `r` is the base radius; everything else scales from it.
 */
function foot(r: number): Path {
  const k = r / 20;
  return new Path()
    .at(0, 0).at(r - 0.6 * k, 0).at(r, 0.6 * k).at(r, 2.2 * k)
    .arc(r - 3.2 * k, 5.4 * k, 3.2 * k, -50, 100)
    .bez([r - 4.6 * k, 8.7 * k], [r - 5.4 * k, 9.4 * k], [r - 5.4 * k, 10.8 * k], 6)
    .arc(r - 5.4 * k, 12 * k, 1.2 * k, -90, 90, 6)
    .at(r - 6.6 * k, 13.4 * k);
}

/* ---------- the set ---------- */

export interface Profile {
  /** Half-profile from the base centre (0, 0) to the top centre (0, height), in mm. */
  pts: Pt[];
  height: number;
  /** Heights of carved rings, drawn as lines on the 2D icon. */
  rings: number[];
}

const pawn = (() => {
  const f = foot(16);
  const p = f.bez([9.6, 15.8], [6.4, 22], [5.6, 27.2])
    .at(9.2, 27.6).arc(9.2, 28.7, 1.1, -90, 90, 6).at(5.4, 30.2).at(4.6, 31)
    .arc(0, 40.8, 9.2, -60, 90, 16);
  return { pts: p.pts, height: 50, rings: [2.2 * 0.8, 10.8 * 0.8, 28.7] };
})();

/** Rook up to the top of the tower wall; the hollow top and battlements are added per surface. */
const ROOK_WALL = 15.6, ROOK_INNER = 12.2, ROOK_TOP = 50;
const rookWall = (() => {
  const f = foot(20);
  return f.bez([12.4, 22], [11.3, 31], [11.4, 37.6])
    .at(12.6, 38.4).at(12.6, 40).at(11.4, 40.8)
    .bez([12.8, 42], [15.4, 43.4], [ROOK_WALL, 46])
    .at(ROOK_WALL, ROOK_TOP - 0.4).at(ROOK_WALL - 0.4, ROOK_TOP);
})();
const rook = {
  pts: [...rookWall.pts, [ROOK_INNER + 0.4, ROOK_TOP], [ROOK_INNER, ROOK_TOP - 0.4], [ROOK_INNER, 48.4], [0, 48.4]] as Pt[],
  height: 55,
  rings: [2.2, 10.8, 39.2, 46.4],
};

const bishop = (() => {
  const f = foot(20);
  const p = f.bez([10.4, 20], [7.2, 31], [6.8, 40])
    .at(11.4, 40.6).arc(11.4, 42, 1.4, -90, 90, 6).at(7.6, 44)
    .at(8.6, 44.3).arc(8.6, 45.2, 0.9, -90, 90, 4).at(6, 46.6).at(5.6, 47.2)
    .bez([8.6, 48.2], [10.6, 51.2], [10.6, 55])
    .bez([10.6, 59.4], [5.4, 62.6], [2.2, 64.4])
    .at(1.9, 65.4).arc(0, 67.3, 2.7, -45, 90, 10);
  return { pts: p.pts, height: 70, rings: [2.2, 10.8, 42, 45.2] };
})();

const queen = (() => {
  const f = foot(22);
  const p = f.bez([11.8, 24], [7.6, 40], [7.2, 52])
    .at(12.6, 52.8).arc(12.6, 54.5, 1.7, -90, 90, 8).at(8.6, 57)
    .at(9.6, 57.4).arc(9.6, 58.2, 0.8, -90, 90, 4).at(6.4, 59.6)
    .bez([7.6, 63.4], [11, 67.4], [12.4, 71])
    .at(13, 71.6).at(12.4, 72.4).at(10, 72.2)
    .bez([9.4, 75.6], [6.6, 77.8], [3.2, 78.4])
    .at(2.4, 79.2).arc(0, 81.6, 3.4, -45, 90, 10);
  return { pts: p.pts, height: 85, rings: [2.4, 11.9, 54.5, 58.2] };
})();

const king = (() => {
  const f = foot(23.5);
  const p = f.bez([12.6, 26], [8, 44], [7.6, 57])
    .at(13.8, 57.8).arc(13.8, 59.7, 1.9, -90, 90, 8).at(9.4, 62.4)
    .at(10.4, 62.8).arc(10.4, 63.7, 0.9, -90, 90, 4).at(6.8, 65.2)
    .bez([8.2, 69.4], [11.4, 73.6], [12.4, 77])
    .at(12.8, 77.6).at(12, 78.4).at(9.2, 78.4)
    .bez([8.4, 80.6], [6, 82.2], [3.2, 82.6]).at(0, 82.8);
  return { pts: p.pts, height: 95, rings: [2.6, 12.7, 59.7, 63.7] };
})();

/** Knight foot, closed flat on top where the head sits. */
const KNIGHT_FOOT_TOP = 14;
const knightFoot = {
  pts: [...foot(20).pts, [13.4, KNIGHT_FOOT_TOP], [0, KNIGHT_FOOT_TOP]] as Pt[],
  height: KNIGHT_FOOT_TOP,
  rings: [2.2, 10.8],
};

export const PROFILES: Record<Exclude<PieceType, "n">, Profile> & { nFoot: Profile } = {
  p: pawn, r: rook, b: bishop, q: queen, k: king, nFoot: knightFoot,
};
export const PIECE_HEIGHT_MM: Record<PieceType, number> = { k: 95, q: 85, b: 70, n: 60, r: 55, p: 50 };

/** Knight head in side view (x, y) mm, facing left (−x), standing on the foot. */
export const KNIGHT_HEAD: Pt[] = new Path()
  .at(11.8, 13.4)
  .bez([14.8, 22], [15.6, 30], [13.4, 38])
  .bez([11.8, 44], [8.6, 49.5], [5.4, 53])
  .bez([5, 55.4], [3.8, 58.2], [2.6, 60], 6)
  .bez([1.6, 58.8], [0.4, 57], [-1.2, 55.4], 6)
  .bez([-5, 54.6], [-9, 51.8], [-12.6, 47.4])
  .bez([-15.4, 44], [-17.6, 41.2], [-18.8, 38.6])
  .bez([-19.6, 36.8], [-19.2, 34.4], [-17.4, 33.8], 8)
  .at(-15.6, 33.4).at(-14.4, 34.3).at(-13.2, 33.1)
  .bez([-11, 31.4], [-8.6, 30.8], [-6.4, 30.2])
  .bez([-5.2, 27.6], [-8, 25.6], [-10.4, 22])
  .bez([-12.4, 18.6], [-13, 15.6], [-12.6, 13.4]).pts;
export const KNIGHT_EYE: Pt = [-6.4, 47];
export const KNIGHT_NOSTRIL: Pt = [-16.4, 38.4];
const KNIGHT_MANE: Pt[] = new Path().at(5.6, 50.4).bez([8.8, 46.4], [11.4, 41], [12.2, 34]).bez([12.8, 28], [12.6, 22], [11, 17]).pts;
const KNIGHT_MOUTH: Pt[] = [[-18.6, 35.4], [-16.2, 35.3], [-14.4, 34.3]];
const KNIGHT_CHEEK: Pt[] = new Path().at(-6.4, 30.6).bez([-3.6, 33], [-3.2, 37], [-5.4, 40.4], 8).pts;
const KNIGHT_EAR: Pt[] = [[2.4, 58.4], [1.8, 55.6]];

/** King cross pattée (x, y) mm, centred on x = 0, standing on the crown. */
export const KING_CROSS: Pt[] = (() => {
  const right: Pt[] = [[1.9, 82], [2.3, 86.2], [6.3, 85.6], [6.8, 88.4], [6.3, 91.2], [2.3, 90.6], [2.9, 95]];
  return [...right, ...right.map(([x, y]) => [-x, y] as Pt).reverse()];
})();
/** Rook battlements: six merlons on the tower wall, one facing the viewer. */
export const ROOK_BATTLEMENTS = { count: 6, inner: ROOK_INNER, outer: ROOK_WALL, bottom: ROOK_TOP - 0.4, top: 55, spanDeg: 38 };
/** Queen coronet: eight balls around the crown rim. */
export const QUEEN_CORONET = { count: 8, radius: 11.8, y: 73.6, ball: 1.9 };
/** Bishop mitre notch, as seen from the front (x, y) mm. */
export const BISHOP_NOTCH: { from: Pt; to: Pt; width: number; depth: number } = { from: [-3.6, 62.2], to: [6.8, 53.4], width: 1.1, depth: 2.6 };

/* ---------- 2D icons (100 × 100 view box, standing on y = 91) ---------- */

const GROUND = 91;
/** Icon height per piece, keeping the real order king > queen > bishop > knight > rook > pawn. */
const ICON_HEIGHT: Record<PieceType, number> = { k: 85, q: 81, b: 77, n: 74, r: 67, p: 63 };

function radiusAt(pts: Pt[], y: number): number {
  let r = 0;
  for (let i = 1; i < pts.length; i++) {
    const [r0, y0] = pts[i - 1], [r1, y1] = pts[i];
    if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) r = Math.max(r, r0 + ((r1 - r0) * (y - y0)) / (y1 - y0));
  }
  return r;
}
const round = (n: number) => Math.round(n * 100) / 100;

function iconOf(type: PieceType): Shape[] {
  const s = ICON_HEIGHT[type] / PIECE_HEIGHT_MM[type];
  const X = (x: number) => round(50 + x * s), Y = (y: number) => round(GROUND - y * s);
  const map = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [X(x), Y(y)]);
  const mirror = (half: Pt[]): Pt[] => map([...half, ...half.map(([r, y]) => [-r, y] as Pt).reverse()]);
  const rings = (p: Profile): Shape[] =>
    p.rings.map((y) => { const r = radiusAt(p.pts, y) - 0.3; return { t: "line", pts: [[X(-r), Y(y)], [X(r), Y(y)]] }; });

  if (type === "n") {
    return [
      { t: "poly", pts: mirror(knightFoot.pts) },
      ...rings(knightFoot),
      { t: "poly", pts: map(KNIGHT_HEAD) },
      { t: "line", pts: map(KNIGHT_MANE) },
      { t: "line", pts: map(KNIGHT_MOUTH) },
      { t: "line", pts: map(KNIGHT_CHEEK) },
      { t: "line", pts: map(KNIGHT_EAR) },
      { t: "dot", cx: X(KNIGHT_EYE[0]), cy: Y(KNIGHT_EYE[1]), rx: round(1.9 * s), ry: round(1.4 * s) },
      { t: "dot", cx: X(KNIGHT_NOSTRIL[0]), cy: Y(KNIGHT_NOSTRIL[1]), rx: round(0.9 * s), ry: round(0.9 * s) },
    ];
  }
  if (type === "r") {
    // Front view of six merlons: one in the middle, one at each edge, two notches between.
    const half = ROOK_WALL * Math.sin(((ROOK_BATTLEMENTS.spanDeg / 2) * Math.PI) / 180);
    const side = ROOK_WALL * Math.sin(((60 - ROOK_BATTLEMENTS.spanDeg / 2) * Math.PI) / 180);
    const top = ROOK_BATTLEMENTS.top, notch = ROOK_TOP + 1.4;
    const crown: Pt[] = [[ROOK_WALL, top], [side, top], [side, notch], [half, notch], [half, top], [0, top]];
    return [{ t: "poly", pts: mirror([...rookWall.pts.slice(0, -1), ...crown]) }, ...rings(rook), { t: "line", pts: [[X(-ROOK_WALL + 0.3), Y(ROOK_TOP)], [X(ROOK_WALL - 0.3), Y(ROOK_TOP)]] }];
  }
  const prof = PROFILES[type];
  const out: Shape[] = [{ t: "poly", pts: mirror(prof.pts) }, ...rings(prof)];
  if (type === "b") out.push({ t: "line", pts: map([BISHOP_NOTCH.from, BISHOP_NOTCH.to]) });
  if (type === "q") {
    for (const deg of [-90, -45, 0, 45, 90]) {
      out.push({ t: "circle", cx: X(QUEEN_CORONET.radius * Math.sin((deg * Math.PI) / 180)), cy: Y(QUEEN_CORONET.y), r: round(QUEEN_CORONET.ball * 1.15 * s) });
    }
  }
  if (type === "k") out.push({ t: "poly", pts: map(KING_CROSS) });
  return out;
}

export const PIECE_SHAPES: Record<PieceType, Shape[]> = {
  p: iconOf("p"), n: iconOf("n"), b: iconOf("b"), r: iconOf("r"), q: iconOf("q"), k: iconOf("k"),
};

export const PIECE_NAMES: Record<PieceType, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/** Carved lines need to show on dark pieces too: when fill and outline match, carve in cream. */
export const detailColor = (fill: string, stroke: string, cream = "var(--cream)") => (fill === stroke ? cream : stroke);

/** Soft side light across the icon, so a flat fill reads as a turned, rounded piece. */
export const SHADE_STOPS: [number, string, number][] = [
  [0, "#ffffff", 0.08], [0.24, "#ffffff", 0.42], [0.5, "#ffffff", 0], [0.78, "#000000", 0.1], [1, "#000000", 0.3],
];
export const SHADE_X: [number, number] = [27, 75];

/** Draw a piece on a canvas at (x, y) with the given box size, matching the SVG icon. */
export function drawPiece(
  ctx: CanvasRenderingContext2D,
  type: PieceType,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke: string,
  detail = detailColor(fill, stroke, "#fff3e2"),
) {
  const s = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const shade = ctx.createLinearGradient(SHADE_X[0], 0, SHADE_X[1], 0);
  for (const [o, c, a] of SHADE_STOPS) shade.addColorStop(o, c === "#ffffff" ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`);
  const trace = (sh: Shape) => {
    ctx.beginPath();
    if (sh.t === "circle") ctx.arc(sh.cx, sh.cy, sh.r, 0, Math.PI * 2);
    else if (sh.t === "dot") ctx.ellipse(sh.cx, sh.cy, sh.rx, sh.ry, 0, 0, Math.PI * 2);
    else {
      sh.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      if (sh.t === "poly") ctx.closePath();
    }
  };
  for (const sh of PIECE_SHAPES[type]) {
    trace(sh);
    if (sh.t === "line") {
      ctx.strokeStyle = detail;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (sh.t === "dot") {
      ctx.fillStyle = detail;
      ctx.fill();
    } else {
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.restore();
}
