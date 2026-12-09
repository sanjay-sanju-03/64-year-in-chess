"use client";
import { useEffect, useMemo, useState } from "react";
import { buildReplay } from "@/lib/replay";
import type { NormalizedGame } from "@/lib/types";
import { Board } from "./board";
import { Piece } from "./piece";

const ENDING: Record<string, string> = {
  checkmate: "by checkmate", resignation: "by resignation", timeout: "on time", abandonment: "by abandonment", agreement: "by agreement",
  repetition: "by repetition", stalemate: "by stalemate", insufficient: "insufficient material", fiftyMove: "50-move rule", variantWin: "variant rule", other: "",
};

export function Replay({ game }: { game: NormalizedGame }) {
  const data = useMemo(() => buildReplay(game.pgn), [game.pgn]);
  const total = data?.moves.length ?? 0;
  const [ply, setPly] = useState(total);
  const [flip, setFlip] = useState(game.userColor === "black");
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (ply >= total) { const t = setTimeout(() => setPlaying(false), 0); return () => clearTimeout(t); }
    const t = setTimeout(() => setPly((p) => p + 1), 600);
    return () => clearTimeout(t);
  }, [playing, ply, total]);

  const go = (n: number) => { setPlaying(false); setPly(Math.max(0, Math.min(total, n))); };
  const date = new Date(game.endTime * 1000).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  const head = (
    <header className="rp-head">
      <div>
        <p className="eyebrow">{date} · {game.timeClass ?? "unknown format"} · {game.timeControl ?? "?"}</p>
        <h3>vs {game.opponentUsername}</h3>
        <p>You played {game.userColor} · {game.userRating ?? "—"} vs {game.opponentRating ?? "—"}</p>
      </div>
      <span className={`rp-result ${game.result}`}>{game.result} {ENDING[game.ending]}</span>
    </header>
  );

  if (!data) {
    return (
      <div className="rp">
        {head}
        <div className="empty" style={{ gridColumn: "1 / -1" }}>
          This game&apos;s move record couldn&apos;t be read, so it can&apos;t be replayed here.{" "}
          <a className="text-link" href={game.url} target="_blank" rel="noreferrer">Open it on Chess.com</a>
        </div>
      </div>
    );
  }

  const last = ply > 0 ? data.moves[ply - 1] : null;
  const takenByUser = data.captured[ply].filter((c) => c.color !== game.userColor[0]);
  const takenFromUser = data.captured[ply].filter((c) => c.color === game.userColor[0]);
  const rows: { n: number; w?: number; b?: number }[] = [];
  data.moves.forEach((m, i) => {
    if (m.color === "w" || rows.length === 0) rows.push({ n: rows.length + 1 });
    rows[rows.length - 1][m.color] = i + 1;
  });

  return (
    <div className="rp" onKeyDown={(e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go(ply + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(ply - 1); }
    }}>
      {head}
      <div>
        <Board pieces={data.frames[ply]} flip={flip} last={last} check={data.checks[ply]}
          label={`Position after ${ply} of ${total} half-moves${last ? `, last move ${last.san}` : ""}`} />
        <div className="rp-controls" role="toolbar" aria-label="Replay controls">
          <button onClick={() => go(0)} aria-label="Go to start">⏮</button>
          <button onClick={() => go(ply - 1)} aria-label="Previous move">◀</button>
          <button className="play" onClick={() => { if (ply >= total) setPly(0); setPlaying((p) => !p || ply >= total); }} aria-pressed={playing}>
            {playing ? "Pause" : ply >= total ? "Replay" : "Play"}
          </button>
          <button onClick={() => go(ply + 1)} aria-label="Next move">▶</button>
          <button onClick={() => go(total)} aria-label="Go to end">⏭</button>
          <button onClick={() => setFlip((f) => !f)} aria-label="Flip board">⇅</button>
          <span className="count num">{ply} / {total}</span>
        </div>
        <input className="rp-scrub" type="range" min={0} max={total} value={ply} onChange={(e) => go(Number(e.target.value))} aria-label="Scrub through the game" />
      </div>
      <aside className="rp-side">
        <div className="rp-panel">
          <h4>Opening</h4>
          <p><b>{game.openingName ?? "Not labelled"}</b>{game.eco ? ` · ${game.eco}` : ""}</p>
        </div>
        <div className="rp-panel">
          <h4>Captured</h4>
          <p style={{ fontSize: 13, marginBottom: 4 }}>By you</p>
          <div className="rp-captured">{takenByUser.length ? takenByUser.map((c, i) => <Piece tight key={i} type={c.type} fill={c.color === "w" ? "var(--paper)" : "var(--ink)"} />) : <span style={{ fontSize: 13, color: "var(--muted)" }}>Nothing yet</span>}</div>
          <p style={{ fontSize: 13, margin: "8px 0 4px" }}>From you</p>
          <div className="rp-captured">{takenFromUser.length ? takenFromUser.map((c, i) => <Piece tight key={i} type={c.type} fill={c.color === "w" ? "var(--paper)" : "var(--ink)"} />) : <span style={{ fontSize: 13, color: "var(--muted)" }}>Nothing yet</span>}</div>
        </div>
        <div className="rp-panel">
          <h4>Moves</h4>
          <ol className="moves" aria-label="Move list">
            {rows.map((r) => [
              <li key={`n${r.n}`} className="mn">{r.n}.</li>,
              ...(["w", "b"] as const).map((c) => {
                const idx = r[c];
                return <li key={`${c}${r.n}`}>{idx ? <button className={ply === idx ? "on" : ""} aria-current={ply === idx ? "step" : undefined} onClick={() => go(idx)}>{data.moves[idx - 1].san}</button> : null}</li>;
              }),
            ])}
          </ol>
        </div>
        <a className="btn btn-cream btn-sm" href={game.url} target="_blank" rel="noreferrer">Open on Chess.com</a>
      </aside>
    </div>
  );
}
