import type { TrackedPiece } from "@/lib/replay";
import { Piece, pieceLabel } from "./piece";

const FILES = "abcdefgh";

/** Absolutely positioned pieces keyed by identity, so CSS transitions slide them between squares. */
export function Board({
  pieces,
  flip = false,
  last,
  check,
  coords = true,
  className = "",
  label,
}: {
  pieces: TrackedPiece[];
  flip?: boolean;
  last?: { from: string; to: string } | null;
  check?: string | null;
  coords?: boolean;
  className?: string;
  label: string;
}) {
  const pos = (square: string) => {
    const f = FILES.indexOf(square[0]);
    const r = Number(square[1]) - 1;
    return { x: flip ? 7 - f : f, y: flip ? r : 7 - r };
  };
  const squares = [];
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const file = FILES[flip ? 7 - x : x];
      const rank = flip ? y + 1 : 8 - y;
      const name = `${file}${rank}`;
      const dark = (x + y) % 2 === 1;
      const cls = check === name ? "check" : last && (last.from === name || last.to === name) ? "last" : "";
      squares.push(
        <div key={name} className={`board-sq ${dark ? "d" : "l"} ${cls}`} style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}>
          {coords && x === 0 && <span className="co rk">{rank}</span>}
          {coords && y === 7 && <span className="co fl">{file}</span>}
        </div>,
      );
    }
  return (
    <div className={`board ${className}`} role="img" aria-label={label}>
      {squares}
      {pieces.map((p) => {
        const { x, y } = pos(p.square);
        return (
          <div key={p.id} className="board-pc" style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}>
            <Piece tight type={p.type} fill={p.color === "w" ? "var(--paper)" : "var(--ink)"} stroke="var(--ink)" title={pieceLabel(p.color, p.type)} />
          </div>
        );
      })}
    </div>
  );
}
