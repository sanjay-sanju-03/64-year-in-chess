import { Chess, type Move } from "chess.js";
import type { PieceType } from "./pieces";

export interface TrackedPiece { id: string; type: PieceType; color: "w" | "b"; square: string }
export interface ReplayData {
  moves: Move[];
  /** frames[0] is the start position; frames[n] is after move n. */
  frames: TrackedPiece[][];
  /** Square of the king in check after each frame, if any. */
  checks: (string | null)[];
  /** Pieces captured up to each frame, newest last. */
  captured: { type: PieceType; color: "w" | "b" }[][];
}

const FILES = "abcdefgh";

export function framesFromFen(fen: string): TrackedPiece[] {
  const out: TrackedPiece[] = [];
  new Chess(fen).board().forEach((row, r) =>
    row.forEach((p, c) => {
      if (!p) return;
      const square = FILES[c] + (8 - r);
      out.push({ id: `${p.color}${p.type}-${square}`, type: p.type as PieceType, color: p.color, square });
    }),
  );
  return out;
}

/** Parse a PGN and track every piece's identity across moves. Returns null if the PGN is unusable. */
export function buildReplay(pgn: string | undefined): ReplayData | null {
  if (!pgn) return null;
  let moves: Move[];
  try {
    const c = new Chess();
    c.loadPgn(pgn);
    moves = c.history({ verbose: true });
    if (moves.length === 0) return null;
  } catch {
    return null;
  }

  let frame = framesFromFen(moves[0].before);
  const frames = [frame];
  const checks: (string | null)[] = [null];
  let taken: { type: PieceType; color: "w" | "b" }[] = [];
  const captured = [taken];

  for (const m of moves) {
    const step = applyMove(frame, m);
    if (step.captured) taken = [...taken, step.captured];
    frame = step.frame;
    frames.push(frame);
    captured.push(taken);
    const inCheck = /[+#]$/.test(m.san);
    const king = inCheck ? frame.find((p) => p.type === "k" && p.color !== m.color) : undefined;
    checks.push(king?.square ?? null);
  }
  return { moves, frames, checks, captured };
}

/** Apply one legal move to a tracked position, keeping every piece's identity (so it can animate). */
export function applyMove(frame: TrackedPiece[], m: Move): { frame: TrackedPiece[]; captured?: { type: PieceType; color: "w" | "b" } } {
  let next = frame.map((p) => ({ ...p }));
  let captured: { type: PieceType; color: "w" | "b" } | undefined;
  const capSq = m.isEnPassant() ? m.to[0] + m.from[1] : m.captured ? m.to : null;
  if (capSq) {
    const victim = next.find((p) => p.square === capSq);
    if (victim) captured = { type: victim.type, color: victim.color };
    next = next.filter((p) => p.square !== capSq);
  }
  const mover = next.find((p) => p.square === m.from);
  if (!mover) return { frame: framesFromFen(m.after), captured }; // identity lost: resync from the engine
  mover.square = m.to;
  if (m.promotion) mover.type = m.promotion as PieceType;
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const rank = m.color === "w" ? "1" : "8";
    const [rf, rt] = m.isKingsideCastle() ? ["h", "f"] : ["a", "d"];
    const rook = next.find((p) => p.square === rf + rank);
    if (rook) rook.square = rt + rank;
  }
  return { frame: next, captured };
}
