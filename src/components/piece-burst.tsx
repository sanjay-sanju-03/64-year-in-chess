"use client";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { PieceType } from "@/lib/pieces";
import { Piece } from "./piece";

const COLORS = ["var(--lime)", "var(--coral)", "var(--sun)", "var(--pink)", "var(--mint)", "var(--cobalt)", "var(--paper)"];
const TYPES: PieceType[] = ["p", "n", "b", "r", "q", "k"];

/** A celebratory burst of tiny pieces and confetti squares from a point (percent of the parent). */
export function PieceBurst({ x = 50, y = 50, count = 22, spread = 1 }: { x?: number; y?: number; count?: number; spread?: number }) {
  const reduce = useReducedMotion();
  // Random once per burst. Re-mount the component (change its key) to fire again.
  const [parts] = useState(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const dist = (90 + Math.random() * 120) * spread;
    return {
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - 40 * spread,
      rot: (Math.random() - 0.5) * 540,
      size: 12 + Math.random() * 16,
      color: COLORS[i % COLORS.length],
      piece: i % 3 === 0 ? TYPES[i % TYPES.length] : null,
      delay: Math.random() * 0.08,
    };
  }));
  if (reduce) return null;
  return (
    <div className="burst" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true">
      {parts.map((p, i) => (
        <motion.span key={i} className="burst-bit" style={{ width: p.size, height: p.size, background: p.piece ? "transparent" : p.color }}
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
          animate={{ x: p.dx, y: [0, p.dy, p.dy + 120 * spread], scale: [0.4, 1.1, 0.9], opacity: [1, 1, 0], rotate: p.rot }}
          transition={{ duration: 1.3, delay: p.delay, ease: [0.2, 0.8, 0.3, 1], times: [0, 0.45, 1] }}>
          {p.piece && <Piece type={p.piece} fill={p.color} tight />}
        </motion.span>
      ))}
    </div>
  );
}
