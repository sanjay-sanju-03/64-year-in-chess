"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { buildAnalytics, downsamplePoints, filterToYear, record, scoreText, type Analytics } from "@/lib/analytics";
import type { NormalizedGame } from "@/lib/types";
import type { LabTarget } from "./recap";
import { Replay } from "./replay";
import { ShareStudio } from "./share-card";
import { Piece } from "./piece";
import { ArrowIcon, Chip } from "./ui";

import { LAB_TABS, type LabTab } from "@/lib/recap-state";
export { LAB_TABS, type LabTab };

const BLURB: Record<LabTab, string> = {
  Overview: "The whole year on one page. Every card links deeper.",
  Ratings: "Your rating game by game, one format at a time.",
  Openings: "What you played most, and how each opening went. Click a row for details.",
  Activity: "When you played, grouped by the day each game finished.",
  Opponents: "The people you met most, with full head-to-head records.",
  Endings: "How your games finished and how long they lasted.",
  Games: "Search, filter and replay any game from the year.",
  Share: "Turn your year into an image made for social feeds.",
};
const TAB_COLOR: Record<LabTab, string> = {
  Overview: "var(--violet)", Ratings: "var(--cobalt)", Openings: "var(--sun)", Activity: "var(--coral)",
  Opponents: "var(--pink)", Endings: "var(--orange)", Games: "var(--mint)", Share: "var(--lime)",
};
const TIPS: Record<LabTab, string> = {
  Overview: "Pro tip: castling early has never made anyone sad.",
  Ratings: "Ratings go up and down. Screenshots of your peak are forever.",
  Openings: "1.e4 is \u201cbest by test\u201d. Your score has its own opinion.",
  Activity: "Rest days count as preparation. That\u2019s what we tell ourselves.",
  Opponents: "Your rival is probably looking at this page too.",
  Endings: "Resigning is also a move. A brave one.",
  Games: "Every loss is a lesson. Some lessons are 94 moves long.",
  Share: "Post the peak. Keep the tilt between you and the board.",
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ENDING: Record<string, string> = {
  checkmate: "Checkmate", resignation: "Resignation", timeout: "Timeout", abandonment: "Abandoned", agreement: "Agreement",
  repetition: "Repetition", stalemate: "Stalemate", insufficient: "Insufficient material", fiftyMove: "50-move rule", variantWin: "Variant rule", other: "Other",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (n: number) => `${n.toFixed(1)}%`;
const fmtDate = (t: number, o: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => new Date(t * 1000).toLocaleDateString(undefined, o);

/* ---------- primitives ---------- */
function Card({ title, tag, span = 4, tone, note, children }: { title: string; tag?: ReactNode; span?: 4 | 6 | 8 | 12; tone?: "hero" | "lime" | "sun" | "pink"; note?: ReactNode; children: ReactNode }) {
  return (
    <motion.section className={`card box c${span} ${tone ? `${tone}-card` : ""}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0.9, 0.25, 1] }}>
      <header className="card-head"><h2>{title}</h2>{tag && <span className="card-tag">{tag}</span>}</header>
      {children}
      {note && <p className="card-note">{note}</p>}
    </motion.section>
  );
}
function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "w" | "l" | "d" }) {
  return <div className="stat"><label>{label}</label><b className={`num ${tone ? `res-${tone}` : ""}`}>{value}</b>{sub && <small>{sub}</small>}</div>;
}
function Empty({ children }: { children: ReactNode }) { return <p className="empty">{children}</p>; }
function WDL({ w, d, l }: { w: number; d: number; l: number }) {
  const t = Math.max(w + d + l, 1);
  return <span className="wdl-bar" role="img" aria-label={`${w} wins, ${d} draws, ${l} losses`}><i style={{ width: `${(w / t) * 100}%` }} /><i style={{ width: `${(d / t) * 100}%` }} /><i style={{ width: `${(l / t) * 100}%` }} /></span>;
}
function Table({ head, rows, onRow, selected }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; onRow?: (key: string) => void; selected?: string }) {
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={onRow ? "clickable" : undefined} aria-selected={onRow ? selected === r.key : undefined}
              tabIndex={onRow ? 0 : undefined} onClick={onRow ? () => onRow(r.key) : undefined}
              onKeyDown={onRow ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRow(r.key); } } : undefined}>
              {r.cells.map((c, i) => <td key={i} className="num">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MonthBars({ a }: { a: Analytics }) {
  const max = Math.max(...a.monthly.map((m) => m.games), 1);
  const top = a.busiestMonth?.month;
  return (
    <div className="month-bars" role="img" aria-label={`Games per month. Busiest: ${top ? MON[top - 1] : "none"}.`}>
      {a.monthly.map((m, i) => (
        <button key={m.month} className={m.month === top ? "top" : ""} aria-label={`${MON[i]}: ${m.games} games`}>
          <em>{m.games}</em>
          <motion.i initial={{ height: 0 }} animate={{ height: `${(m.games / max) * 100}%` }} transition={{ duration: 0.6, delay: i * 0.03 }} />
          <span>{MON[i].slice(0, 1)}</span>
        </button>
      ))}
    </div>
  );
}

function Heatmap({ a }: { a: Analytics }) {
  const [cap_, setCap] = useState<string>();
  const counts = new Map(a.daily.map((d) => [d.date, d.count]));
  const max = Math.max(...a.daily.map((d) => d.count), 1);
  const pad = (new Date(Date.UTC(a.year, 0, 1)).getUTCDay() + 6) % 7;
  const cells: ReactNode[] = Array.from({ length: pad }, (_, i) => <i key={`p${i}`} style={{ visibility: "hidden" }} />);
  for (let d = new Date(Date.UTC(a.year, 0, 1)); d.getUTCFullYear() === a.year; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10), c = counts.get(key) ?? 0;
    cells.push(<i key={key} data-l={c ? Math.max(1, Math.ceil((c / max) * 4)) : 0} data-date={key} data-c={c} title={`${key}: ${c} games`} />);
  }
  const show = (e: React.SyntheticEvent) => {
    const t = e.target as HTMLElement;
    if (t.dataset.date) setCap(`${new Date(t.dataset.date + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}: ${t.dataset.c} games`);
  };
  return (
    <>
      <div className="heat-wrap"><div className="heat" onMouseOver={show} onClick={show} role="img" aria-label={`Daily calendar: ${a.activeDays} active days out of the year.`}>{cells}</div></div>
      <p className="heat-cap" aria-live="polite">{cap_ ?? "Hover or tap a square to see that day."}</p>
      <div className="heat-legend">Fewer <i style={{ background: "rgba(20,18,22,.08)" }} /><i style={{ background: "#c9d6ff" }} /><i style={{ background: "#7d9bff" }} /><i style={{ background: "var(--cobalt)" }} /><i style={{ background: "var(--ink)" }} /> More</div>
    </>
  );
}

/* ---------- sections ---------- */
function Overview({ a, go }: { a: Analytics; go: (t: LabTab) => void }) {
  const r = a.ratings[0];
  const fav = a.openings.top[0];
  return (
    <div className="grid">
      <Card title="Your year" span={8} tone="hero" tag="Verified" note="Score counts a win as 1 and a draw as ½, divided by games with a known result.">
        <div className="stats">
          <Stat label="Games" value={a.totalGames.toLocaleString()} sub={`${a.ratedGames.toLocaleString()} rated`} />
          <Stat label="Score" value={scoreText(a.summary)} sub={a.summary.games ? `${pct(a.summary.winPct)} won outright` : "no recorded results"} />
          <Stat label="Active days" value={a.activeDays} sub={`${a.avgGamesPerActiveDay.toFixed(1)} games a day`} />
          <Stat label="Opponents" value={a.opponents.uniqueOpponents.toLocaleString()} sub="different players" />
        </div>
      </Card>
      <Card title="Results" tone="lime">
        <div className="stats s3">
          <Stat label="✓ Won" value={a.summary.wins.toLocaleString()} />
          <Stat label="= Drew" value={a.summary.draws.toLocaleString()} />
          <Stat label="✕ Lost" value={a.summary.losses.toLocaleString()} />
        </div>
        <div style={{ marginTop: 18 }}><WDL w={a.summary.wins} d={a.summary.draws} l={a.summary.losses} /></div>
      </Card>
      <Card title="Games by month" span={8} tag={a.busiestMonth ? `Peak: ${MON[a.busiestMonth.month - 1]}` : undefined} note={<>Hover a bar for the count. <button className="text-link" style={{ border: 0, background: "none", cursor: "pointer", padding: 0 }} onClick={() => go("Activity")}>Open activity →</button></>}>
        <MonthBars a={a} />
      </Card>
      <Card title="Streaks" tone="sun">
        <div className="stats s3">
          <Stat label="Wins" value={a.streaks.longestWin} />
          <Stat label="Unbeaten" value={a.streaks.longestUnbeaten} />
          <Stat label="Losses" value={a.streaks.longestLoss} />
        </div>
        <p className="card-note">Longest runs in a row, in the order games finished.</p>
      </Card>
      <Card title="Recorded peak" tag={r?.timeClass}>
        {r ? <><Stat label={`${cap(r.timeClass)} · ${r.sample} games`} value={r.peak.rating} sub={`on ${fmtDate(r.peak.t, { month: "long", day: "numeric" })}`} />
          <button className="btn btn-sm" style={{ marginTop: 18 }} onClick={() => go("Ratings")}>See the journey</button></>
          : <Empty>No rated games with a recorded rating.</Empty>}
      </Card>
      <Card title="Top opening" tag={fav ? `${fav.games} games` : undefined}>
        {fav ? <><p className="display" style={{ fontSize: 34, margin: "0 0 8px", lineHeight: 1 }}>{fav.name}</p>
          <p className="card-note" style={{ marginTop: 0 }}>{pct(fav.scorePct)} score · {fav.wins}W {fav.draws}D {fav.losses}L</p>
          <button className="btn btn-sm" style={{ marginTop: 14 }} onClick={() => go("Openings")}>All openings</button></>
          : <Empty>No opening labels in these games.</Empty>}
      </Card>
      <Card title="Formats" tone="pink">
        <Table head={["Format", "Games", "Score"]} rows={a.timeClasses.map((t) => ({ key: t.name, cells: [cap(t.name), t.games.toLocaleString(), pct(t.scorePct)] }))} />
      </Card>
      <Card title="White vs Black" span={6}>
        <Table head={["Colour", "Games", "Score", "Result split", "Avg moves"]} rows={a.colours.map((c) => ({ key: c.name, cells: [cap(c.name), c.games.toLocaleString(), pct(c.scorePct), <WDL key="w" w={c.wins} d={c.draws} l={c.losses} />, c.avgMoves?.toFixed(0) ?? "—"] }))} />
      </Card>
      <Card title="Your data suggests" span={6} note="Traits are assigned only when a measurable threshold is met.">
        {a.traits.length ? a.traits.map((t) => <p key={t.name} style={{ margin: "0 0 12px", fontSize: 16 }}><b>{t.name}.</b> {t.why}</p>)
          : <Empty>Not enough data for a trait yet. Traits need 30+ standard games and a clear pattern.</Empty>}
      </Card>
      {a.variants.length > 1 && (
        <Card title="Variants" span={6} note="Variant games are kept out of standard-chess openings, colours and endings.">
          <Table head={["Rules", "Games"]} rows={a.variants.map((v) => ({ key: v.name, cells: [v.name, v.games] }))} />
        </Card>
      )}
      {a.accuracyGames > 0 && (
        <Card title="Accuracy coverage" span={6}>
          <p style={{ margin: 0, fontSize: 16 }}>Chess.com included an accuracy figure on <b>{a.accuracyGames.toLocaleString()} of {a.totalGames.toLocaleString()}</b> games. Because that&apos;s a partial sample, we don&apos;t show a yearly average.</p>
        </Card>
      )}
    </div>
  );
}

function Ratings({ a, openGame, games }: { a: Analytics; openGame: (id: string) => void; games: NormalizedGame[] }) {
  const [tc, setTc] = useState(a.ratings[0]?.timeClass);
  const r = a.ratings.find((x) => x.timeClass === tc) ?? a.ratings[0];
  if (!r) return <Empty>No rated games here had a recorded rating.</Empty>;
  // Recharts renders every point; a few hundred keep the shape and stay fast for very active players.
  const data = downsamplePoints(r.points, 400, [r.first, r.last, r.peak, r.low]).map((p) => ({ t: p.t, d: fmtDate(p.t), rating: p.rating }));
  const peakGame = games.find((g) => g.url === r.peak.url);
  const monthly = MON.map((m, i) => {
    const pts = r.points.filter((p) => new Date(p.t * 1000).getMonth() === i);
    return { m, n: pts.length, last: pts.at(-1)?.rating, hi: pts.length ? Math.max(...pts.map((p) => p.rating)) : undefined };
  }).filter((x) => x.n);
  return (
    <div className="grid">
      <Card title="Recorded rating progression" span={12} tag={`${r.sample.toLocaleString()} games`}
        note="Each point is the rating shown on one of your games, so the first and last points are your first and last games of the year.">
        <div className="filter-chips" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
          {a.ratings.map((x) => <button key={x.timeClass} className="pill" aria-pressed={x.timeClass === r.timeClass} onClick={() => setTc(x.timeClass)}>{x.timeClass} · {x.sample}</button>)}
        </div>
        <div className="chart-box" role="img" aria-label={`${r.timeClass} recorded rating from ${r.first.rating} to ${r.last.rating}, peak ${r.peak.rating}`}>
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 20, right: 20, bottom: 0, left: -10 }}>
              <CartesianGrid stroke="rgba(20,18,22,.12)" vertical={false} />
              <XAxis dataKey="d" tick={{ fontSize: 12, fill: "#5d5864" }} minTickGap={60} stroke="#141216" />
              <YAxis tick={{ fontSize: 12, fill: "#5d5864" }} domain={["dataMin - 25", "dataMax + 25"]} stroke="#141216" />
              <Tooltip contentStyle={{ border: "2.5px solid #141216", borderRadius: 12, boxShadow: "3px 3px 0 #141216", fontWeight: 700 }} labelStyle={{ fontWeight: 500 }} />
              <Line dataKey="rating" stroke="#2456ff" strokeWidth={3.5} dot={false} activeDot={{ r: 6, fill: "#ffc93e", stroke: "#141216", strokeWidth: 3 }} animationDuration={900} />
              <ReferenceDot x={fmtDate(r.peak.t)} y={r.peak.rating} r={8} fill="#ffc93e" stroke="#141216" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="stats" style={{ marginTop: 22 }}>
          <Stat label="First recorded" value={r.first.rating} sub={fmtDate(r.first.t)} />
          <Stat label="Last recorded" value={r.last.rating} sub={fmtDate(r.last.t)} />
          <Stat label="Peak" value={r.peak.rating} sub={fmtDate(r.peak.t)} tone="w" />
          <Stat label="Low" value={r.low.rating} sub={fmtDate(r.low.t)} tone="l" />
        </div>
        {peakGame && <button className="btn btn-sm peak-btn" onClick={() => openGame(peakGame.id)}>Replay the peak game <Piece type="k" fill="var(--sun)" className="icon" /></button>}
      </Card>
      <Card title="Month by month" span={12} note="Highest and last recorded rating among games finished that month.">
        <Table head={["Month", "Rated games", "Highest", "Last recorded"]} rows={monthly.map((x) => ({ key: x.m, cells: [x.m, x.n, x.hi, x.last] }))} />
      </Card>
    </div>
  );
}

function Openings({ a, games, openGame }: { a: Analytics; games: NormalizedGame[]; openGame: (id: string) => void }) {
  const [sel, setSel] = useState<string>();
  const [q, setQ] = useState("");
  const o = a.openings;
  const rows = o.top.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()));
  const detailGames = sel ? games.filter((g) => g.openingFamily === sel && g.rules === "chess").sort((x, y) => y.endTime - x.endTime) : [];
  const byColour = (c: "white" | "black") => record(detailGames.filter((g) => g.userColor === c));
  return (
    <div className="grid">
      <Card title="Repertoire" span={8} tag={`${o.sampleSize.toLocaleString()} labelled games`}
        note="Opening families come from Chess.com's opening link on each game. Rows under 10 games are shown but never ranked as “best”.">
        <input className="filter-input" style={{ width: "100%", minHeight: 44, padding: "0 14px", border: "2.5px solid var(--ink)", borderRadius: 12, marginBottom: 14, background: "var(--paper)" }}
          placeholder="Search openings" aria-label="Search openings" value={q} onChange={(e) => setQ(e.target.value)} />
        {rows.length ? (
          <Table head={["Opening", "Games", "Score", "Split", "Sample"]} selected={sel} onRow={(k) => setSel(k === sel ? undefined : k)}
            rows={rows.map((x) => ({ key: x.name, cells: [<b key="n">{x.name}</b>, x.games, pct(x.scorePct), <WDL key="w" w={x.wins} d={x.draws} l={x.losses} />, <span key="s" className={`badge ${x.meaningful ? "ok" : "small"}`}>{x.meaningful ? "Solid" : "Small"}</span>] }))} />
        ) : <Empty>{o.top.length ? "No opening matches that search." : "These games had no opening labels."}</Empty>}
        <AnimatePresence>
          {sel && (
            <motion.div className="detail" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="detail-head">
                <div><p className="eyebrow">Opening detail</p><h3>{sel}</h3></div>
                <button className="detail-close" aria-label="Close opening detail" onClick={() => setSel(undefined)}>✕</button>
              </div>
              <div className="stats s2" style={{ marginTop: 16 }}>
                {(["white", "black"] as const).map((c) => { const r = byColour(c); return <Stat key={c} label={`As ${c}`} value={r.games ? pct(r.scorePct) : "—"} sub={`${r.games} games · ${r.wins}W ${r.draws}D ${r.losses}L`} />; })}
              </div>
              <div className="detail-games">
                {detailGames.slice(0, 8).map((g) => (
                  <button key={g.id} onClick={() => openGame(g.id)}>
                    <span>{g.result === "win" ? "✓" : g.result === "loss" ? "✕" : "="} vs {g.opponentUsername} · {g.userColor}</span>
                    <span>{fmtDate(g.endTime)} →</span>
                  </button>
                ))}
              </div>
              {detailGames.length > 8 && <p className="card-note">Showing the 8 most recent of {detailGames.length}. Filter by this opening in Games to see the rest.</p>}
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      <Card title="Shape" tone="sun">
        <div className="stats s2">
          <Stat label="Families" value={o.distinct} />
          <Stat label="Variety" value={pct(o.diversity * 100)} sub="outside your #1" />
        </div>
        <p className="card-note" style={{ color: "var(--ink)" }}>{o.bestPerforming ? <>Best result with 10+ games: <b>{o.bestPerforming.name}</b>, {pct(o.bestPerforming.scorePct)} from {o.bestPerforming.games} games.</> : "No opening reached 10 games, so none is called best."}</p>
      </Card>
      <Card title="As White" span={6}><Table head={["Opening", "Games", "Score"]} rows={o.white.map((x) => ({ key: x.name, cells: [x.name, x.games, pct(x.scorePct)] }))} /></Card>
      <Card title="As Black" span={6}><Table head={["Opening", "Games", "Score"]} rows={o.black.map((x) => ({ key: x.name, cells: [x.name, x.games, pct(x.scorePct)] }))} /></Card>
    </div>
  );
}

function Activity({ a }: { a: Analytics }) {
  const maxW = Math.max(...a.weekdays.map((w) => w.games), 1);
  return (
    <div className="grid">
      <Card title="Every day of the year" span={12} tag={`${a.activeDays} active days`} note={`Days use ${a.tz}. Chess.com records when each game finished, so this shows game days, not hours played.`}>
        <Heatmap a={a} />
      </Card>
      <Card title="By month" span={8}><MonthBars a={a} /></Card>
      <Card title="By weekday" tone="lime">
        <div style={{ display: "grid", gap: 8 }}>
          {a.weekdays.map((w) => (
            <div key={w.day} style={{ display: "grid", gridTemplateColumns: "40px 1fr 54px", alignItems: "center", gap: 10, fontWeight: 700 }}>
              <span>{w.day}</span>
              <span style={{ height: 18, border: "2.5px solid var(--ink)", borderRadius: 6, background: "var(--paper)", width: `${Math.max(4, (w.games / maxW) * 100)}%` }} />
              <span className="num" style={{ textAlign: "right" }}>{w.games}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Month table" span={12}>
        <Table head={["Month", "Games", "Won", "Drawn", "Lost", "Score"]} rows={a.monthly.map((m, i) => ({ key: MON[i], cells: [MON[i], m.games, m.wins, m.draws, m.losses, m.games ? pct(m.scorePct) : "—"] }))} />
      </Card>
    </div>
  );
}

function Opponents({ a, hide }: { a: Analytics; hide: boolean }) {
  const name = (n: string, i: number) => (hide ? `Opponent ${i + 1}` : n);
  const t = a.opponents.toughest;
  return (
    <div className="grid">
      <Card title="Your rivals" span={8} note="Sample size is shown for every matchup. Records from one or two games aren't treated as patterns.">
        <Table head={["Opponent", "Games", "Won", "Drawn", "Lost", "Score"]} rows={a.opponents.rivals.map((r, i) => ({ key: r.name, cells: [<b key="n">{name(r.display, i)}</b>, r.games, r.wins, r.draws, r.losses, pct(r.scorePct)] }))} />
      </Card>
      <Card title="Toughest regular" tone="pink">
        {t ? <><p className="display" style={{ fontSize: 40, margin: "0 0 8px", overflowWrap: "anywhere" }}>{hide ? "Hidden" : t.display}</p><p style={{ margin: 0 }}>Your lowest score against anyone you played 3+ times: <b>{pct(t.scorePct)}</b> across {t.games} games.</p></>
          : <Empty>You didn&apos;t play anyone 3 or more times.</Empty>}
        <div style={{ marginTop: 22 }}><Stat label="Different opponents" value={a.opponents.uniqueOpponents.toLocaleString()} /></div>
      </Card>
    </div>
  );
}

function Endings({ a }: { a: Analytics }) {
  const e = a.endings;
  const block = (title: string, rows: { kind: string; n: number }[], tone?: "lime" | "pink" | "sun") => (
    <Card title={title} tone={tone}>
      {rows.length ? <Table head={["How", "Games"]} rows={rows.map((r) => ({ key: r.kind, cells: [ENDING[r.kind] ?? r.kind, r.n.toLocaleString()] }))} /> : <Empty>None.</Empty>}
    </Card>
  );
  return (
    <div className="grid">
      {block("✓ How you won", e.wins, "lime")}
      {block("✕ How you lost", e.losses, "pink")}
      {block("= How you drew", e.draws, "sun")}
      <Card title="Game length" span={12} note={`From ${e.lengthSample.toLocaleString()} games whose move record could be read.`}>
        <div className="stats">
          <Stat label="Average" value={e.avgMoves?.toFixed(0) ?? "—"} sub="moves per game" />
          <Stat label="Longest" value={e.longestGame?.moveCount ?? "—"} sub={e.longestGame ? `vs ${e.longestGame.opponentUsername}` : undefined} />
          <Stat label="Fastest win" value={e.fastestWin?.moveCount ?? "—"} sub="moves" />
          <Stat label="Fastest mate" value={e.shortestCheckmate?.moveCount ?? "—"} sub="moves" />
        </div>
      </Card>
    </div>
  );
}

const PAGE = 60;
function Games({ games, a, selected, setSelected }: { games: NormalizedGame[]; a: Analytics; selected?: string; setSelected: (id?: string) => void }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState("all");
  const [colour, setColour] = useState("all");
  const [opening, setOpening] = useState("all");
  const [sort, setSort] = useState("new");
  const [limit, setLimit] = useState(PAGE);
  const list = useMemo(() => {
    const out = games.filter((g) =>
      (result === "all" || g.result === result) && (colour === "all" || g.userColor === colour) && (opening === "all" || g.openingFamily === opening) &&
      (!q || `${g.opponentUsername} ${g.openingName ?? ""}`.toLowerCase().includes(q.toLowerCase())));
    return out.sort((x, y) => sort === "new" ? y.endTime - x.endTime : sort === "old" ? x.endTime - y.endTime : (y.moveCount ?? 0) - (x.moveCount ?? 0));
  }, [games, q, result, colour, opening, sort]);
  const game = games.find((g) => g.id === selected);
  const filtered = q || result !== "all" || colour !== "all" || opening !== "all";
  // On phones/tablets the replay opens as a full-screen sheet; lock page scroll behind it.
  useEffect(() => {
    if (!game) return;
    document.body.classList.add("sheet-open");
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && window.matchMedia("(max-width: 1100px)").matches) setSelected(undefined); };
    window.addEventListener("keydown", esc);
    return () => { document.body.classList.remove("sheet-open"); window.removeEventListener("keydown", esc); };
  }, [game, setSelected]);
  return (
    <div className={`gx ${game ? "open" : ""}`}>
      <section className="gx-list box">
        <div className="gx-filters">
          <input placeholder="Search opponent or opening" aria-label="Search opponent or opening" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
          <select aria-label="Result" value={result} onChange={(e) => setResult(e.target.value)}><option value="all">All results</option><option value="win">Wins</option><option value="draw">Draws</option><option value="loss">Losses</option></select>
          <select aria-label="Colour" value={colour} onChange={(e) => setColour(e.target.value)}><option value="all">Both colours</option><option value="white">As White</option><option value="black">As Black</option></select>
          <select aria-label="Opening" value={opening} onChange={(e) => setOpening(e.target.value)}><option value="all">All openings</option>{a.openings.top.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="long">Longest first</option></select>
        </div>
        <div className="gx-count">
          <span>{list.length.toLocaleString()} games</span>
          {filtered && <button onClick={() => { setQ(""); setResult("all"); setColour("all"); setOpening("all"); }}>Clear filters</button>}
        </div>
        <div className="gx-rows">
          {list.length === 0 && <Empty>No games match these filters.</Empty>}
          {list.slice(0, limit).map((g) => (
            <button key={g.id} className="gx-row" aria-pressed={selected === g.id} onClick={() => setSelected(g.id)}>
              <span className={`gx-res ${g.result}`} aria-label={g.result}>{g.result === "win" ? "W" : g.result === "loss" ? "L" : g.result === "draw" ? "D" : "?"}</span>
              <span style={{ minWidth: 0 }}><b>vs {g.opponentUsername}</b><small>{g.openingFamily ?? "No opening label"} · {g.userColor}</small></span>
              <span className="r"><small>{fmtDate(g.endTime)}</small><small>{g.moveCount ?? "—"} moves</small></span>
            </button>
          ))}
          {list.length > limit && <button className="btn btn-cream btn-sm gx-more" onClick={() => setLimit((l) => l + PAGE)}>Show {Math.min(PAGE, list.length - limit)} more</button>}
        </div>
      </section>
      <section className="gx-replay box" aria-label="Game replay">
        {game && <button className="gx-close" onClick={() => setSelected(undefined)}><ArrowIcon direction="left" /> All games</button>}
        {game ? <Replay key={game.id} game={game} />
          : <div className="gx-empty"><div><Piece type="n" fill="var(--mint)" /><p className="display" style={{ fontSize: 32, margin: "0 0 6px" }}>Pick a game</p><p style={{ margin: 0, color: "var(--muted)" }}>Choose any game on the left to open the board.</p></div></div>}
      </section>
    </div>
  );
}

export function Lab({ a: full, games, username, initial, onTab }: { a: Analytics; games: NormalizedGame[]; username: string; initial: LabTarget; onTab?: (t: LabTab) => void }) {
  const [tab, setTab] = useState<LabTab>(initial.tab);
  useEffect(() => { onTab?.(tab); }, [tab, onTab]);
  const [format, setFormat] = useState("all");
  const [selected, setSelected] = useState<string | undefined>(initial.gameId);
  const [hideNames, setHideNames] = useState(false);

  const yearGames = useMemo(() => filterToYear(games, full.year, full.tz), [games, full.year, full.tz]);
  const scoped = useMemo(() => (format === "all" ? yearGames : yearGames.filter((g) => g.timeClass === format)), [yearGames, format]);
  const a = useMemo(() => (format === "all" ? full : buildAnalytics(scoped, full.year, full.tz)), [format, full, scoped]);
  const openGame = (id: string) => {
    const g = yearGames.find((x) => x.id === id);
    if (g && format !== "all" && g.timeClass !== format) setFormat("all");
    setSelected(id);
    setTab("Games");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const formats = full.timeClasses.map((t) => t.name);
  const tip = TIPS[tab];

  return (
    <div className="lab">
      <aside className="lab-side"><div className="lab-side-in">
        <h2>Analytics lab</h2>
        <div className="lab-nav" role="tablist" aria-label="Sections">
          {LAB_TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              <i style={{ background: TAB_COLOR[t] }} />{t === "Share" ? "Share & export" : t}
            </button>
          ))}
        </div>
        <p className="lab-side-note">{tip}</p>
      </div></aside>
      <main className="lab-main" id="lab-main">
        <header className="lab-top">
          <div><Chip>{full.year} · {username}</Chip><h1 className="display">{tab === "Share" ? "Share" : tab}</h1></div>
          <p>{BLURB[tab]}</p>
          <p className="lab-tip"><Piece type="n" fill="var(--lime)" tight />{tip}</p>
        </header>
        {tab !== "Share" && (
          <div className="lab-filter" role="group" aria-label="Filter by format">
            <span>Format</span>
            <button className="pill" aria-pressed={format === "all"} onClick={() => setFormat("all")}>All</button>
            {formats.map((f) => <button key={f} className="pill" aria-pressed={format === f} onClick={() => setFormat(f)}>{f}</button>)}
            {tab === "Opponents" && (
              <label className="toggle" style={{ margin: "0 0 0 8px" }}><input type="checkbox" checked={hideNames} onChange={(e) => setHideNames(e.target.checked)} />Hide names</label>
            )}
            <span className="note">{format === "all" ? `${full.totalGames.toLocaleString()} games` : `Showing ${a.totalGames.toLocaleString()} ${format} games of ${full.totalGames.toLocaleString()}`}</span>
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div key={`${tab}-${format}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {a.totalGames === 0 && tab !== "Share" ? <Empty>No {format} games this year.</Empty> : <>
              {tab === "Overview" && <Overview a={a} go={setTab} />}
              {tab === "Ratings" && <Ratings a={a} games={scoped} openGame={openGame} />}
              {tab === "Openings" && <Openings a={a} games={scoped} openGame={openGame} />}
              {tab === "Activity" && <Activity a={a} />}
              {tab === "Opponents" && <Opponents a={a} hide={hideNames} />}
              {tab === "Endings" && <Endings a={a} />}
              {tab === "Games" && <Games games={scoped} a={a} selected={selected} setSelected={setSelected} />}
              {tab === "Share" && <ShareStudio a={full} username={username} />}
            </>}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
