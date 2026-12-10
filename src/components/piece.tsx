import { useId } from "react";
import { detailColor, PIECE_NAMES, PIECE_SHAPES, SHADE_STOPS, SHADE_X, type PieceType, type Shape } from "@/lib/pieces";

const pts = (p: [number, number][]) => p.map((q) => q.join(",")).join(" ");

export function Piece({
  type,
  fill = "var(--cream)",
  stroke = "var(--ink)",
  detail,
  className,
  title,
  tight = false,
}: {
  type: PieceType;
  fill?: string;
  stroke?: string;
  /** Colour of the carved lines. Defaults to the outline, or cream when the piece is outlined in its own colour. */
  detail?: string;
  className?: string;
  title?: string;
  /** Crop the empty margin and thicken outlines, for small sizes such as board squares. */
  tight?: boolean;
}) {
  const shade = `pc-shade-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const carve = detail ?? detailColor(fill, stroke);
  const w = tight ? 3.6 : 3;
  const body = (s: Shape, key: number, paint: string, line?: string) =>
    s.t === "circle" ? <circle key={key} cx={s.cx} cy={s.cy} r={s.r} fill={paint} stroke={line} />
    : s.t === "poly" ? <polygon key={key} points={pts(s.pts)} fill={paint} stroke={line} />
    : null;
  return (
    <svg viewBox={tight ? "16 4 68 89" : "0 0 100 100"} className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={shade} gradientUnits="userSpaceOnUse" x1={SHADE_X[0]} x2={SHADE_X[1]} y1="0" y2="0">
          {SHADE_STOPS.map(([o, c, a]) => <stop key={o} offset={o} stopColor={c} stopOpacity={a} />)}
        </linearGradient>
      </defs>
      <g strokeWidth={w} strokeLinejoin="round" strokeLinecap="round">
        {PIECE_SHAPES[type].map((s, i) =>
          s.t === "line" ? <polyline key={i} points={pts(s.pts)} fill="none" stroke={carve} strokeWidth={w * 0.62} />
          : s.t === "dot" ? <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={carve} stroke="none" />
          : <g key={i}>{body(s, 0, fill)}{body(s, 1, `url(#${shade})`, stroke)}</g>,
        )}
      </g>
    </svg>
  );
}

export const pieceLabel = (color: "w" | "b", type: PieceType) => `${color === "w" ? "White" : "Black"} ${PIECE_NAMES[type]}`;
