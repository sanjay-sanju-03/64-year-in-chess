"use client";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Analytics } from "@/lib/analytics";
import type { PieceType } from "@/lib/pieces";
import { buildReplay } from "@/lib/replay";
import type { LabTarget } from "./recap";
import { Board } from "./board";
import { Piece } from "./piece";
import { PieceBurst } from "./piece-burst";
import { ArrowIcon } from "./ui";

const ease = [0.2, 0.9, 0.25, 1] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ENDING_LABEL: Record<string, string> = {
  checkmate: "Checkmate", resignation: "Resignation", timeout: "On time", abandonment: "Abandoned", agreement: "Agreed",
  repetition: "Repetition", stalemate: "Stalemate", insufficient: "No material", fiftyMove: "50-move rule", variantWin: "Variant", other: "Other",
};

function CountUp({ to, decimals = 0, suffix = "" }: { to: number; decimals?: number; suffix?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = useCallback((v: number) => (decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString()) + suffix, [decimals, suffix]);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    const c = animate(0, to, { duration: 1, ease: "easeOut", onUpdate: (v) => { el.textContent = fmt(v); } });
    return () => c.stop();
  }, [to, reduce, fmt]);
  return <span ref={ref} className="num">{fmt(to)}</span>;
}

/** Staggered entrance for elements inside a chapter. */
function In({ children, d = 0, className, style }: { children: ReactNode; d?: number; className?: string; style?: React.CSSProperties }) {
  return <motion.div className={className} style={style} initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: d, ease }}>{children}</motion.div>;
}

type Chapter = { id: string; theme: string; label: string; deco?: { type: PieceType; fill: string }; node: ReactNode };

function RhythmHeat({ a }: { a: Analytics }) {
  const [hover, setHover] = useState<string>();
  const counts = new Map(a.daily.map((d) => [d.date, d.count]));
  const max = Math.max(...a.daily.map((d) => d.count), 1);
  const pad = (new Date(Date.UTC(a.year, 0, 1)).getUTCDay() + 6) % 7;
  const cells: ReactNode[] = Array.from({ length: pad }, (_, i) => <i key={`p${i}`} style={{ visibility: "hidden" }} />);
  for (let d = new Date(Date.UTC(a.year, 0, 1)); d.getUTCFullYear() === a.year; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    const c = counts.get(key) ?? 0;
    const l = c === 0 ? 0 : c === max ? 4 : Math.ceil((c / max) * 3);
    cells.push(<i key={key} data-l={l} data-date={key} data-c={c} />);
  }
  const show = (e: React.SyntheticEvent) => {
    const t = e.target as HTMLElement;
    if (t.dataset.date) setHover(`${new Date(t.dataset.date + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric" })} · ${t.dataset.c} game${t.dataset.c === "1" ? "" : "s"}`);
  };
  return (
    <>
      <motion.div className="st-heat" data-interactive role="img" aria-label={`Calendar of ${a.activeDays} active days. Busiest day ${a.busiestDay?.date}, ${a.busiestDay?.count} games.`}
        onMouseOver={show} onClick={show} initial={{ clipPath: "inset(0 100% 0 0)" }} animate={{ clipPath: "inset(0 0% 0 0)" }} transition={{ duration: 1.1, delay: 0.2, ease }}>
        {cells}
      </motion.div>
      <p className="st-heat-caption" aria-live="polite">{hover ?? "Hover or tap a day to see how many games you finished."}</p>
    </>
  );
}

function RatingLine({ r }: { r: Analytics["ratings"][number] }) {
  // Downsample for drawing, but always keep the peak so the marker sits on the line.
  const step = Math.ceil(r.points.length / 240);
  const pts = r.points.filter((p, i) => i % step === 0 || i === r.points.length - 1 || p === r.peak);
  const min = r.low.rating, max = r.peak.rating, span = Math.max(max - min, 1);
  const t0 = r.first.t, tSpan = Math.max(r.last.t - t0, 1);
  const W = 1000, H = 300, P = 24;
  const xy = (t: number, v: number) => [P + ((t - t0) / tSpan) * (W - 2 * P), P + (1 - (v - min) / span) * (H - 2 * P)];
  const d = pts.map((p, i) => { const [x, y] = xy(p.t, p.rating); return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(" ");
  const [px, py] = xy(r.peak.t, r.peak.rating);
  return (
    <svg className="st-chart" viewBox={`0 0 ${W} ${H + 30}`} role="img" aria-label={`Recorded ${r.timeClass} rating from ${r.first.rating} to ${r.last.rating}, peaking at ${r.peak.rating}`}>
      <motion.path className="area" d={`${d} L${W - P} ${H} L${P} ${H} Z`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 0.5 }} />
      <motion.path className="line" d={d} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: "easeInOut" }} />
      <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.3, type: "spring", stiffness: 260, damping: 14 }} style={{ transformOrigin: `${px}px ${py}px` }}>
        <circle className="peak" cx={px} cy={py} r={14} />
        <text x={Math.min(Math.max(px - 50, 0), W - 130)} y={Math.max(py - 26, 14)}>PEAK {r.peak.rating}</text>
      </motion.g>
      <text x={P} y={H + 26}>{new Date(r.first.t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</text>
      <text x={W - P} y={H + 26} textAnchor="end">{new Date(r.last.t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</text>
    </svg>
  );
}

function chapters(a: Analytics, username: string, avatar: string | undefined, onLab: (t?: LabTarget) => void, restart: () => void): Chapter[] {
  const s = a.summary;
  const out: Chapter[] = [];
  const known = Math.max(s.games, 1);

  out.push({ id: "cover", theme: "violet", label: "Cover", deco: { type: "k", fill: "var(--lime)" }, node: <>
    <In><span className="st-kicker">64 presents</span></In>
    {avatar && (
      <In d={0.1}>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote Chess.com avatar, not optimised */}
        <img src={avatar} alt="" width={110} height={110} className="st-avatar" />
      </In>
    )}
    <In d={0.15}><h2 className="st-title display st-mega">Your<br /><span className="acc">{a.year}.</span></h2></In>
    <In d={0.3}><p className="st-text"><b>{username}</b>, {a.totalGames.toLocaleString()} games. Every one had a story. Here&apos;s yours.</p></In>
  </> });

  out.push({ id: "numbers", theme: "lime", label: "Numbers", node: <>
    <In><span className="st-kicker">Your year in numbers</span></In>
    <In d={0.08}><h2 className="st-title display st-mega"><CountUp to={a.totalGames} /></h2></In>
    <In d={0.14}><p className="st-text" style={{ marginTop: 14 }}><b>games played.</b> You scored <b>{s.scorePct.toFixed(1)}%</b>, counting a draw as half a win.</p></In>
    <In d={0.24} className="st-wdl">
      <div><span>Wins ✓</span><b className="display"><CountUp to={s.wins} /></b></div>
      <div><span>Draws =</span><b className="display"><CountUp to={s.draws} /></b></div>
      <div><span>Losses ✕</span><b className="display"><CountUp to={s.losses} /></b></div>
    </In>
    <In d={0.34}>
      <div className="st-stack" role="img" aria-label={`${s.wins} wins, ${s.draws} draws, ${s.losses} losses`}>
        <motion.i className="w" initial={{ width: 0 }} animate={{ width: `${(s.wins / known) * 100}%` }} transition={{ duration: 0.9, delay: 0.4, ease }} />
        <motion.i className="d" initial={{ width: 0 }} animate={{ width: `${(s.draws / known) * 100}%` }} transition={{ duration: 0.9, delay: 0.55, ease }} />
      </div>
    </In>
  </> });

  if (a.busiestMonth && a.activeDays >= 5)
    out.push({ id: "rhythm", theme: "coral", label: "Rhythm", node: <>
      <In><span className="st-kicker">Your chess rhythm</span></In>
      <In d={0.08}><h2 className="st-title display">{MONTHS[a.busiestMonth.month - 1]}<span className="small">was your busiest month · {a.busiestMonth.games.toLocaleString()} games</span></h2></In>
      <In d={0.16}><RhythmHeat a={a} /></In>
      <In d={0.3} className="st-facts">
        <div className="st-fact"><b className="num">{a.activeDays}</b><span>days you played</span></div>
        <div className="st-fact"><b className="num">{a.busiestDay.count}</b><span>games on {new Date(a.busiestDay.date + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></div>
        <div className="st-fact"><b className="num">{a.streaks.longestWin}</b><span>longest win streak</span></div>
      </In>
    </> });

  const r = a.ratings.find((x) => x.sample >= 10);
  if (r)
    out.push({ id: "rating", theme: "cobalt", label: "Rating", node: <>
      <In><span className="st-kicker">The rating journey · {r.timeClass}</span></In>
      <In d={0.08}><h2 className="st-title display"><CountUp to={r.peak.rating} /><span className="small">your highest recorded {r.timeClass} rating</span></h2></In>
      <In d={0.14}><RatingLine r={r} /></In>
      <In d={0.3}><p className="st-text" style={{ fontSize: 16 }}>From {r.sample.toLocaleString()} rated games. You started at {r.first.rating} and finished at {r.last.rating}, as shown on your first and last games of the year.</p></In>
    </> });

  const o = a.openings;
  if (o.sampleSize >= 10 && o.top[0]) {
    const top5 = o.top.slice(0, 5);
    out.push({ id: "openings", theme: "sun", label: "Openings", deco: { type: "b", fill: "var(--coral)" }, node: <>
      <In><span className="st-kicker">Your opening identity</span></In>
      <In d={0.08}><h2 className="st-title display" style={{ fontSize: "clamp(48px,7vw,120px)" }}>{o.top[0].name}</h2></In>
      <div className="st-open">
        {top5.map((op, i) => (
          <In key={op.name} d={0.18 + i * 0.07} className="st-open-row">
            <span>{op.name}</span>
            <motion.span className="bar" initial={{ scaleX: 0 }} animate={{ scaleX: op.games / top5[0].games }} transition={{ duration: 0.8, delay: 0.25 + i * 0.07, ease }} />
            <span className="meta">{op.games} games · {op.scorePct.toFixed(0)}%</span>
          </In>
        ))}
      </div>
      <In d={0.6}><p className="st-text" style={{ fontSize: 16 }}>{o.bestPerforming ? `Best result with 10+ games: ${o.bestPerforming.name}, ${o.bestPerforming.scorePct.toFixed(0)}% from ${o.bestPerforming.games} games.` : "No opening reached 10 games yet, so we won't name a \u201cbest\u201d one."}</p></In>
    </> });
  }

  if (a.colours.length === 2) {
    const w = a.colours.find((c) => c.name === "white")!, b = a.colours.find((c) => c.name === "black")!;
    const better = Math.abs(w.scorePct - b.scorePct) < 1 ? null : w.scorePct > b.scorePct ? "white" : "black";
    out.push({ id: "colours", theme: "split", label: "Colours", node: <>
      <In><span className="st-kicker">White or Black?</span></In>
      <In d={0.08}><h2 className="st-title display" style={{ fontSize: "clamp(48px,7vw,110px)" }}>{better ? <>You were better with <span className="acc">{better}.</span></> : <>Even on both sides.</>}</h2></In>
      <In d={0.2} className="st-split">
        {[w, b].map((c) => (
          <div key={c.name} className={c.name === "white" ? "w" : "b"}>
            {better === c.name && <span className="best">Stronger side</span>}
            <span className="eyebrow">As {c.name}</span>
            <b className="display"><CountUp to={c.scorePct} decimals={1} suffix="%" /></b>
            <p>score · {c.games.toLocaleString()} games · {c.wins}W {c.draws}D {c.losses}L</p>
            <Piece type="k" fill={c.name === "white" ? "var(--paper)" : "var(--ink)"} stroke={c.name === "white" ? "var(--ink)" : "var(--cream)"} />
          </div>
        ))}
      </In>
    </> });
  }

  const tcs = a.timeClasses.filter((t) => t.games > 0);
  if (tcs[0])
    out.push({ id: "tempo", theme: "mint", label: "Tempo", node: <>
      <In><span className="st-kicker">Your tempo</span></In>
      <In d={0.08}><h2 className="st-title display">{cap(tcs[0].name)}<span className="small">{Math.round((tcs[0].games / a.totalGames) * 100)}% of your year was played here</span></h2></In>
      <div className="st-tempo">
        {tcs.map((t, i) => (
          <motion.div key={t.name} className={i === 0 ? "top" : ""} style={{ flexGrow: t.games, flexBasis: 0 }}
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.08, duration: 0.5, ease }}>
            <span>{t.name}</span><b className="num">{t.games.toLocaleString()}</b>
          </motion.div>
        ))}
      </div>
    </> });

  const rival = a.opponents.rivals[0];
  if (rival && rival.games >= 3)
    out.push({ id: "rival", theme: "pink", label: "Rival", node: <>
      <In><span className="st-kicker">Your biggest rival</span></In>
      <div className="st-vs">
        <motion.div className="st-vs-side" initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 16 }}>
          <Piece type="k" fill="var(--paper)" /><p>{username}</p>
        </motion.div>
        <In d={0.25}><span className="st-vs-mid display">vs</span></In>
        <motion.div className="st-vs-side" initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 16 }}>
          <Piece type="k" fill="var(--ink)" stroke="var(--ink)" /><p>{rival.display}</p>
        </motion.div>
      </div>
      <In d={0.4} className="st-score">
        <div className="st-fact"><b className="num">{rival.games}</b><span>games</span></div>
        <div className="st-fact"><b className="num">{rival.wins}</b><span>your wins</span></div>
        <div className="st-fact"><b className="num">{rival.draws}</b><span>draws</span></div>
        <div className="st-fact"><b className="num">{rival.losses}</b><span>their wins</span></div>
      </In>
    </> });

  const e = a.endings;
  if (e.wins.length) {
    const top = e.wins.slice(0, 4), maxN = top[0].n;
    out.push({ id: "finish", theme: "orange", label: "Finish", deco: { type: "q", fill: "var(--paper)" }, node: <>
      <In><span className="st-kicker">How you win</span></In>
      <In d={0.08}><h2 className="st-title display">{ENDING_LABEL[top[0].kind]}<span className="small">your most common way to win · {top[0].n.toLocaleString()} games</span></h2></In>
      <div className="st-bubbles">
        {top.map((t, i) => {
          const size = 120 + 160 * Math.sqrt(t.n / maxN);
          return (
            <motion.div key={t.kind} className="st-bubble" style={{ ["--s" as string]: size }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.2 + i * 0.1 }}>
              <div><b className="num">{t.n.toLocaleString()}</b><span>{ENDING_LABEL[t.kind]}</span></div>
            </motion.div>
          );
        })}
      </div>
      {e.shortestCheckmate && <In d={0.6}><p className="st-text" style={{ fontSize: 16 }}>Fastest checkmate: {e.shortestCheckmate.moveCount} moves.</p></In>}
    </> });
  }

  const h = a.highlights[0];
  if (h) {
    const replay = buildReplay(h.game.pgn);
    out.push({ id: "game", theme: "ink", label: "Game of the year", node: (
      <div className="st-gotY">
        <div>
          <In><span className="st-kicker">Game of the year · {h.label}</span></In>
          <In d={0.08}><h2 className="st-title display" style={{ fontSize: "clamp(48px,7vw,110px)" }}>vs <span className="acc">{h.game.opponentUsername}</span></h2></In>
          <In d={0.18} className="st-facts">
            <div className="st-fact"><b className="num">{h.game.opponentRating ?? "—"}</b><span>their rating</span></div>
            <div className="st-fact"><b className="num">{h.game.moveCount ?? "—"}</b><span>moves</span></div>
            <div className="st-fact"><b>{cap(h.game.userColor)}</b><span>you played</span></div>
          </In>
          <In d={0.28}><p className="st-text" style={{ fontSize: 16 }}>{h.game.openingName ?? "Opening not labelled"} · {new Date(h.game.endTime * 1000).toLocaleDateString(undefined, { month: "long", day: "numeric" })}. Picked by a clear rule, not by engine analysis.</p></In>
          <In d={0.36}><div className="st-final-actions"><button className="btn btn-lime" onClick={() => onLab({ tab: "Games", gameId: h.game.id })}>Replay this game <ArrowIcon /></button></div></In>
        </div>
        {replay && (
          <motion.div initial={{ rotate: -8, scale: 0.85, opacity: 0 }} animate={{ rotate: -3, scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 15, delay: 0.15 }}>
            <Board className="mini-board" pieces={replay.frames.at(-1)!} flip={h.game.userColor === "black"} last={replay.moves.at(-1)} check={replay.checks.at(-1)} coords={false} label="Final position of your game of the year" />
          </motion.div>
        )}
      </div>
    ) });
  }

  if (a.traits.length) {
    const icons: PieceType[] = ["n", "r", "b", "q"];
    out.push({ id: "traits", theme: "violet", label: "Personality", node: <>
      <In><span className="st-kicker">Your data suggests…</span></In>
      <In d={0.08}><h2 className="st-title display" style={{ fontSize: "clamp(48px,7vw,110px)" }}>{a.traits[0].name}</h2></In>
      <div className="st-traits">
        {a.traits.map((t, i) => (
          <In key={t.name} d={0.2 + i * 0.1} className="st-trait">
            <Piece type={icons[i % icons.length]} fill={["var(--lime)", "var(--sun)", "var(--pink)", "var(--mint)"][i % 4]} />
            <div><b>{t.name}</b><span>{t.why}</span></div>
          </In>
        ))}
      </div>
    </> });
  }

  const fav = o.top[0];
  out.push({ id: "final", theme: "ink", label: "Your year", node: (
    <div className="st-final">
      <div>
        <In><span className="st-kicker">That was your {a.year}</span></In>
        <In d={0.08}><h2 className="st-title display" style={{ fontSize: "clamp(56px,8vw,130px)" }}>GG, <span className="acc">{username}.</span></h2></In>
        <In d={0.2}><p className="st-text">Every number here is explorable. Open the lab to filter by format, inspect openings and replay any game.</p></In>
        <In d={0.3} className="st-final-actions">
          <button className="btn btn-lime" onClick={() => onLab({ tab: "Overview" })}>Explore the analytics <ArrowIcon /></button>
          <button className="btn btn-cream" onClick={() => onLab({ tab: "Share" })}>Make a share image</button>
          <button className="btn btn-ghost" style={{ color: "var(--cream)", borderColor: "var(--cream)" }} onClick={restart}>Watch again</button>
        </In>
      </div>
      <PieceBurst x={72} y={38} count={34} spread={1.7} />
      <motion.div className="st-final-card" initial={{ rotate: 6, y: 40, opacity: 0 }} animate={{ rotate: 2, y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 110, damping: 15, delay: 0.15 }}>
        <p className="eyebrow" style={{ color: "var(--lime)" }}>{a.year} · year in chess</p>
        <p className="display" style={{ fontSize: 46, margin: "10px 0 14px", overflowWrap: "anywhere" }}>{username}</p>
        <div className="row"><span>Games</span><b className="num">{a.totalGames.toLocaleString()}</b></div>
        <div className="row"><span>Record</span><b className="num">{s.wins}W · {s.draws}D · {s.losses}L</b></div>
        {r && <div className="row"><span>Peak {r.timeClass}</span><b className="num">{r.peak.rating}</b></div>}
        {fav && <div className="row"><span>Top opening</span><b>{fav.name}</b></div>}
        {tcs[0] && <div className="row"><span>Format</span><b>{cap(tcs[0].name)}</b></div>}
        {a.traits[0] && <div className="row"><span>Trait</span><b>{a.traits[0].name}</b></div>}
      </motion.div>
    </div>
  ) });

  return out;
}

export function Story({ a, username, avatar, onLab }: { a: Analytics; username: string; avatar?: string; onLab: (t?: LabTarget) => void }) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const restart = useCallback(() => { setDir(-1); setI(0); }, []);
  const list = useMemo(() => chapters(a, username, avatar, onLab, restart), [a, username, avatar, onLab, restart]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const wheelLock = useRef(0);
  const go = useCallback((n: number) => {
    const c = Math.max(0, Math.min(list.length - 1, n));
    if (c === i) return;
    setDir(c > i ? 1 : -1);
    setI(c);
  }, [i, list.length]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("button, a, input, select, textarea")) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); go(i + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(i - 1); }
      else if (e.key === "Escape") onLab({ tab: "Overview" });
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [go, i, onLab]);

  const ch = list[i];
  return (
    <section className="st" data-theme={ch.theme} aria-roledescription="carousel" aria-label={`Your ${a.year} story`}
      onWheel={(e) => {
        if (Math.abs(e.deltaY) < 40 || Date.now() < wheelLock.current) return;
        wheelLock.current = Date.now() + 750;
        go(i + (e.deltaY > 0 ? 1 : -1));
      }}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => {
        const t = touch.current; touch.current = null;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1));
      }}>
      <div className="st-progress" role="tablist" aria-label="Chapters">
        {list.map((c, n) => (
          <button key={c.id} role="tab" aria-selected={n === i} aria-label={`Chapter ${n + 1}: ${c.label}`} className={n <= i ? "on" : ""} onClick={() => go(n)}><i /></button>
        ))}
      </div>
      <div className="st-bar">
        <span className="chip">{String(i + 1).padStart(2, "0")} · {ch.label}</span>
        <button className="st-skip" onClick={() => onLab({ tab: "Overview" })}>Skip to analytics</button>
      </div>

      <div className="st-stage">
        <AnimatePresence initial={false}>
          <motion.div key={`deco-${ch.id}`} className="st-deco circle" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease }} />
        </AnimatePresence>
        {ch.deco && (
          <motion.div key={`p-${ch.id}`} className="st-deco piece" initial={{ y: 120, rotate: -20, opacity: 0 }} animate={{ y: 0, rotate: 8, opacity: 1 }} transition={{ type: "spring", stiffness: 90, damping: 14, delay: 0.2 }}>
            <Piece type={ch.deco.type} fill={ch.deco.fill} />
          </motion.div>
        )}
        <button className="st-tap prev" aria-label="Previous chapter" tabIndex={-1} onClick={() => go(i - 1)} />
        <button className="st-tap next" aria-label="Next chapter" tabIndex={-1} onClick={() => go(i + 1)} />
        <AnimatePresence mode="wait" custom={dir}>
          <motion.article key={ch.id} className="st-slide" aria-live="polite"
            initial={{ opacity: 0, x: 60 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 * dir }} transition={{ duration: 0.35, ease }}>
            {ch.node}
          </motion.article>
        </AnimatePresence>
      </div>

      <div className="st-foot">
        <button className="st-nav" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous chapter"><ArrowIcon direction="left" /></button>
        <span className="st-count num">{i + 1} / {list.length}</span>
        <button className="st-nav next" onClick={() => go(i + 1)} disabled={i === list.length - 1} aria-label="Next chapter"><ArrowIcon /></button>
      </div>
    </section>
  );
}
