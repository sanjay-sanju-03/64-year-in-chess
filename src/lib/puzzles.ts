import { Chess, type Move } from "chess.js";

/** Mate-in-one positions built from classic patterns. Any mating move counts as solved. */
export const MATE_IN_ONE: { fen: string; name: string }[] = [
  { name: "Back-rank mate", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1" },
  { name: "Scholar's mate", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4" },
  { name: "Fool's mate", fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2" },
  { name: "Smothered mate", fen: "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1" },
  { name: "Queen and king", fen: "7k/8/6K1/8/8/8/Q7/8 w - - 0 1" },
  { name: "Rook and king", fen: "k7/8/1K6/8/8/8/8/7R w - - 0 1" },
  { name: "The queen's kiss", fen: "k7/7Q/1K6/8/8/8/8/8 w - - 0 1" },
  { name: "Back-rank revenge", fen: "r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1" },
  { name: "Arabian mate", fen: "7k/6R1/5N2/8/8/8/8/6K1 w - - 0 1" },
  { name: "Queen in the corridor", fen: "6k1/8/8/8/8/8/4q2P/7K b - - 0 1" },
  { name: "Rook roller", fen: "6k1/1R6/8/8/8/8/8/R5K1 w - - 0 1" },
  { name: "Epaulette mate", fen: "3rkr2/8/8/8/8/1Q6/8/4K3 w - - 0 1" },
  { name: "Pawn-guarded corner", fen: "k7/1p6/1P6/1K6/8/8/8/7R w - - 0 1" },
  { name: "Black's smothered mate", fen: "6k1/8/8/8/4n3/8/6PP/6RK b - - 0 1" },
  { name: "Greek gift finish", fen: "r4rk1/ppp2pp1/8/7Q/8/3B4/PPP2PPP/R4RK1 w - - 0 1" },
];

/** First mating move in a position, or undefined if there is none. */
export function findMate(fen: string): Move | undefined {
  const c = new Chess(fen);
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    const mate = c.isCheckmate();
    c.undo();
    if (mate) return m;
  }
  return undefined;
}

/* ---------- Knight quest ---------- */
const FILES = "abcdefgh";
export const sq = (f: number, r: number) => FILES[f] + (r + 1);
export const coords = (s: string) => [FILES.indexOf(s[0]), Number(s[1]) - 1] as const;
const HOPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

export function knightMoves(from: string, blocked: Set<string>): string[] {
  const [f, r] = coords(from);
  return HOPS.map(([df, dr]) => [f + df, r + dr]).filter(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8)
    .map(([x, y]) => sq(x, y)).filter((s) => !blocked.has(s));
}

/** Fewest knight hops from start to goal avoiding blocked squares (-1 if unreachable). */
export function knightDistance(start: string, goal: string, blocked: Set<string>): number {
  const seen = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === goal) return seen.get(cur)!;
    for (const n of knightMoves(cur, blocked)) if (!seen.has(n)) { seen.set(n, seen.get(cur)! + 1); queue.push(n); }
  }
  return -1;
}

export interface Quest { start: string; goal: string; rocks: string[]; best: number }

/** Random quest whose shortest route is 3 to 5 hops, with a few pawns in the way. */
export function makeQuest(rand: () => number = Math.random): Quest {
  const pick = () => sq(Math.floor(rand() * 8), Math.floor(rand() * 8));
  for (;;) {
    const start = pick(), goal = pick();
    if (start === goal) continue;
    const rocks = new Set<string>();
    while (rocks.size < 5) { const s = pick(); if (s !== start && s !== goal) rocks.add(s); }
    const best = knightDistance(start, goal, rocks);
    if (best >= 3 && best <= 5) return { start, goal, rocks: [...rocks], best };
  }
}
