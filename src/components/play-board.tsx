"use client";
import { useRef, useState } from "react";
import type { TrackedPiece } from "@/lib/replay";
import { Piece, pieceLabel } from "./piece";

const FILES = "abcdefgh";

export interface PlayBoardProps {
  pieces: TrackedPiece[];
  flip?: boolean;
  /** Can the piece on this square be picked up? */
  movable: (square: string) => boolean;
  /** Legal destinations for the piece on `from`. */
  targets: (from: string) => string[];
  onMove: (from: string, to: string) => void;
  last?: { from: string; to: string } | null;
  check?: string | null;
  hint?: string | null;
  goal?: string | null;
  fallen?: string | null;
  locked?: boolean;
  nope?: boolean;
  label: string;
}

/** Click-to-move and drag-to-move board. Pieces keep identity, so every move slides smoothly. */
export function PlayBoard({ pieces, flip = false, movable, targets, onMove, last, check, hint, goal, fallen, locked, nope, label }: PlayBoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: string; id: string; x0: number; y0: number; dx: number; dy: number; moved: boolean } | null>(null);
  const legal = sel && !locked ? targets(sel) : [];

  const pos = (square: string) => {
    const f = FILES.indexOf(square[0]), r = Number(square[1]) - 1;
    return { x: flip ? 7 - f : f, y: flip ? r : 7 - r };
  };
  const squareAt = (cx: number, cy: number) => {
    const rect = ref.current!.getBoundingClientRect();
    const col = Math.floor(((cx - rect.left) / rect.width) * 8), row = Math.floor(((cy - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return FILES[flip ? 7 - col : col] + (flip ? row + 1 : 8 - row);
  };
  const tryMove = (from: string, to: string) => {
    if (from !== to && targets(from).includes(to)) { onMove(from, to); setSel(null); return true; }
    return false;
  };

  const down = (e: React.PointerEvent) => {
    if (locked) return;
    const s = squareAt(e.clientX, e.clientY);
    if (!s) return;
    if (sel && tryMove(sel, s)) return;
    if (movable(s)) {
      const p = pieces.find((x) => x.square === s);
      setSel(s);
      if (p) {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        setDrag({ from: s, id: p.id, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false });
      }
    } else setSel(null);
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    setDrag({ ...drag, dx, dy, moved: drag.moved || Math.hypot(dx, dy) > 6 });
  };
  const up = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.moved) { const s = squareAt(e.clientX, e.clientY); if (s) tryMove(drag.from, s); }
    setDrag(null);
  };
  const key = (e: React.KeyboardEvent, s: string) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (sel && tryMove(sel, s)) return;
    setSel(movable(s) ? s : null);
  };

  const squares = [];
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const name = FILES[flip ? 7 - x : x] + (flip ? y + 1 : 8 - y);
      const occupied = pieces.some((p) => p.square === name);
      const cls = [
        (x + y) % 2 ? "d" : "l",
        check === name ? "check" : last && (last.from === name || last.to === name) ? "last" : "",
        sel === name ? "sel" : "",
        hint === name ? "hint" : "",
        goal === name ? "goal" : "",
        legal.includes(name) ? (occupied ? "cap" : "dot") : "",
      ].join(" ");
      const interactive = !locked && (movable(name) || legal.includes(name));
      squares.push(
        <div key={name} className={`pb-sq ${cls}`} style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}
          role={interactive ? "button" : undefined} tabIndex={interactive ? 0 : undefined} onKeyDown={interactive ? (e) => key(e, name) : undefined}
          aria-label={interactive ? `${name}${legal.includes(name) ? ", move here" : ""}` : undefined}>
          {goal === name && <svg viewBox="0 0 24 24" className="pb-star" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z" /></svg>}
        </div>,
      );
    }

  return (
    <div ref={ref} className={`pb ${nope ? "nope" : ""} ${locked ? "locked" : ""}`} role="group" aria-label={label}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
      {squares}
      {pieces.map((p) => {
        const { x, y } = pos(p.square);
        const dragging = drag?.id === p.id && drag.moved;
        const t = dragging ? `translate(calc(${x * 100}% + ${drag!.dx}px), calc(${y * 100}% + ${drag!.dy}px)) scale(1.12)` : `translate(${x * 100}%, ${y * 100}%)`;
        return (
          <div key={p.id} className={`pb-pc ${dragging ? "drag" : ""} ${fallen === p.square && p.type === "k" ? "fallen" : ""} ${movable(p.square) && !locked ? "grab" : ""}`} style={{ transform: t }}>
            <Piece tight type={p.type} fill={p.color === "w" ? "var(--paper)" : "var(--ink)"} stroke="var(--ink)" title={pieceLabel(p.color, p.type)} />
          </div>
        );
      })}
    </div>
  );
}
