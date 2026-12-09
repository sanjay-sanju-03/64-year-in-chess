import type { CSSProperties } from "react";
import type { PieceType } from "@/lib/pieces";
import { Piece } from "./piece";

/**
 * Slow, drifting chess pieces. Pure CSS animation, so it runs before hydration
 * and costs nothing on the main thread. Positions are fixed (no randomness) so
 * server and client markup match.
 */
const ITEMS: { t: PieceType; c: string; x: number; y: number; s: number; d: number; delay: number; r: number; depth: 0 | 1 | 2 }[] = [
  { t: "n", c: "var(--lime)", x: 8, y: 14, s: 96, d: 13, delay: 0, r: -14, depth: 2 },
  { t: "q", c: "var(--coral)", x: 80, y: 10, s: 120, d: 15, delay: -3, r: 10, depth: 2 },
  { t: "p", c: "var(--sun)", x: 18, y: 72, s: 70, d: 11, delay: -6, r: 8, depth: 1 },
  { t: "r", c: "var(--paper)", x: 88, y: 64, s: 92, d: 14, delay: -2, r: -8, depth: 2 },
  { t: "b", c: "var(--pink)", x: 62, y: 82, s: 64, d: 12, delay: -8, r: 16, depth: 1 },
  { t: "k", c: "var(--mint)", x: 40, y: 6, s: 58, d: 16, delay: -5, r: -6, depth: 0 },
  { t: "p", c: "var(--cobalt)", x: 4, y: 44, s: 46, d: 10, delay: -4, r: 20, depth: 0 },
  { t: "n", c: "var(--orange)", x: 70, y: 36, s: 44, d: 12, delay: -9, r: -18, depth: 0 },
  { t: "p", c: "var(--lime)", x: 50, y: 92, s: 40, d: 9, delay: -1, r: 12, depth: 0 },
  { t: "b", c: "var(--sun)", x: 94, y: 30, s: 50, d: 13, delay: -7, r: 6, depth: 0 },
  { t: "r", c: "var(--pink)", x: 28, y: 30, s: 38, d: 11, delay: -10, r: -10, depth: 0 },
  { t: "q", c: "var(--lime)", x: 36, y: 86, s: 52, d: 14, delay: -11, r: 14, depth: 1 },
];

export function FloatingPieces({ className = "" }: { className?: string }) {
  return (
    <div className={`fp ${className}`} aria-hidden="true">
      {ITEMS.map((p, i) => (
        <span key={i} className={`fp-item fp-d${p.depth}`}
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, ["--dur" as string]: `${p.d}s`, ["--delay" as string]: `${p.delay}s`, ["--r" as string]: `${p.r}deg`, ["--dx" as string]: `${(p.x - 50) * 3}px`, ["--dy" as string]: `${(p.y - 50) * 3}px` } as CSSProperties}>
          <span className="fp-float"><Piece type={p.t} fill={p.c} tight /></span>
        </span>
      ))}
    </div>
  );
}

/** A knight looping through four squares in L-shaped hops. */
export function KnightLoop() {
  const dark = [1, 3, 4, 6, 9, 11, 12, 14];
  return (
    <div className="kl" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => <i key={i} className={dark.includes(i) ? "d" : ""} />)}
      <span className="kl-dot a" /><span className="kl-dot b" /><span className="kl-dot c" /><span className="kl-dot e" />
      <span className="kl-knight"><span className="kl-hop"><Piece type="n" fill="var(--paper)" tight /></span></span>
    </div>
  );
}

/** Full-screen relaxed loader scene, used for route loads and the first-visit intro. */
export function LoaderScene({ caption = "Setting up the board", leaving = false }: { caption?: string; leaving?: boolean }) {
  return (
    <div className={`loader-scene ${leaving ? "leaving" : ""}`} role="status" aria-label={caption}>
      <FloatingPieces />
      <div className="loader-center">
        <KnightLoop />
        <p className="loader-brand display">64</p>
        <p className="loader-caption">{caption}<span className="loader-dots"><i>.</i><i>.</i><i>.</i></span></p>
      </div>
    </div>
  );
}
