import { PIECE_NAMES, PIECE_SHAPES, type PieceType } from "@/lib/pieces";

export function Piece({
  type,
  fill = "var(--cream)",
  stroke = "var(--ink)",
  className,
  title,
  tight = false,
}: {
  type: PieceType;
  fill?: string;
  stroke?: string;
  className?: string;
  title?: string;
  /** Crop the empty margin and thicken outlines, for small sizes such as board squares. */
  tight?: boolean;
}) {
  return (
    <svg viewBox={tight ? "12 3 76 90" : "0 0 100 100"} className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <g fill={fill} stroke={stroke} strokeWidth={tight ? 5.5 : 4} strokeLinejoin="round">
        {PIECE_SHAPES[type].map((s, i) =>
          s.t === "rect" ? (
            <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h}
              transform={s.rot ? `rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})` : undefined} />
          ) : s.t === "circle" ? (
            <circle key={i} cx={s.cx} cy={s.cy} r={s.r} />
          ) : (
            <polygon key={i} points={s.pts.map((p) => p.join(",")).join(" ")} />
          ),
        )}
      </g>
    </svg>
  );
}

export const pieceLabel = (color: "w" | "b", type: PieceType) => `${color === "w" ? "White" : "Black"} ${PIECE_NAMES[type]}`;
