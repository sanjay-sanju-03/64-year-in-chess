"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { buildAnalytics } from "@/lib/analytics";
import type { CollectEvent, CollectedYear } from "@/lib/types";
import { readCollectStream, StreamError } from "@/lib/ndjson";
import { Story } from "./story";
import { Lab } from "./lab";
import { forgetYear, readRecapUrl, recallYear, recapSearch, rememberYear, type LabTab, type RecapView } from "@/lib/recap-state";
import { ArrowIcon, Brand, Chip, StatusScreen } from "./ui";
import { Piece } from "./piece";
import { FloatingPieces } from "./floating-pieces";

type MonthState = { month: string; games: number; failed?: boolean };
type Phase =
  | { k: "collecting"; stage: "profile" | "archives" | "games"; months: MonthState[]; total?: number }
  | { k: "error"; code: string; message: string }
  | { k: "ready"; data: CollectedYear };
export type LabTarget = { tab: LabTab; gameId?: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TILE = ["var(--lime)", "var(--coral)", "var(--sun)", "var(--pink)", "var(--mint)", "var(--orange)"];
const STAGES = [
  { key: "profile", label: "Finding your chess identity" },
  { key: "archives", label: "Setting up the pieces" },
  { key: "games", label: "Collecting every game you played" },
] as const;

const noop = () => () => {};
function useTimezone() { return useSyncExternalStore(noop, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "UTC"); }

function Loading({ phase, username, year }: { phase: Extract<Phase, { k: "collecting" }>; username: string; year: number }) {
  const activeIdx = STAGES.findIndex((s) => s.key === phase.stage);
  const got = phase.months.reduce((n, m) => n + m.games, 0);
  return (
    <main className="load" aria-busy="true">
      <FloatingPieces className="fp-dim" />
      <section>
        <Chip dot>{username} · {year}</Chip>
        <h1 className="display">Rebuilding<br /><span className="hl">your year.</span></h1>
        <p className="load-lead">Counting your wins. Forgiving your blunders. One month at a time.</p>
        <ol className="load-stages" aria-live="polite">
          {STAGES.map((s, i) => {
            const st = i < activeIdx ? "done" : i === activeIdx ? "active" : "";
            return (
              <li key={s.key} className={st}>
                <span className="n" aria-hidden="true">{st === "done" ? "✓" : i + 1}</span>{s.label}
                <span className="s">{st === "done" ? "Done" : st === "active" ? "Now" : "Next"}</span>
              </li>
            );
          })}
        </ol>
      </section>
      <section aria-label="Archive progress">
        <div className="load-board-head">
          <div className="load-total display num">{got.toLocaleString()}<small>games collected</small></div>
          <span className="mono" style={{ fontWeight: 700 }}>{phase.months.length} / {phase.total ?? "…"} months</span>
        </div>
        <div className="load-board">
          {MONTHS.map((m, i) => {
            const found = phase.months.find((x) => Number(x.month.slice(-2)) === i + 1);
            return (
              <motion.div key={m} className={`month ${found?.failed ? "fail" : found ? "done" : ""}`}
                style={found && !found.failed ? { background: TILE[i % TILE.length], ["--r" as string]: `${((i * 7) % 5) - 2}deg` } : undefined}
                initial={false} animate={found ? { scale: [0.9, 1] } : undefined}>
                <b>{m.slice(0, 3)}</b>
                <small>{found ? (found.failed ? "Couldn't load" : `${found.games.toLocaleString()} games`) : "Waiting"}</small>
              </motion.div>
            );
          })}
        </div>
        <p className="load-note">Each month lights up as it arrives. Quiet months stay dark. Even grandmasters take holidays.</p>
      </section>
    </main>
  );
}

function Ready({ data, onStory, onLab, onRetry }: { data: CollectedYear; onStory: () => void; onLab: () => void; onRetry?: () => void }) {
  return (
    <main className="ready on-dark">
      <Piece type="k" fill="var(--coral)" className="ready-piece a" />
      <Piece type="p" fill="var(--lime)" className="ready-piece b" />
      <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 160, damping: 18 }} style={{ position: "relative" }}>
        <Chip dot>{data.coverage.gamesKept.toLocaleString()} games found</Chip>
        <h1 className="display">Your {data.year}<br />is ready.</h1>
        <p>{data.coverage.complete ? "Pieces set. Clocks started. Your move."
          : data.coverage.capped ? `What a year! This recap uses your first ${data.coverage.gamesKept.toLocaleString()} games.`
          : `Some months didn't load (${data.coverage.failedMonths.join(", ")}). Your recap will use what arrived, or you can try again.`}</p>
        <div className="ready-actions">
          <button className="btn btn-lime" onClick={onStory} autoFocus>Play my story <ArrowIcon /></button>
          <button className="btn btn-cream" onClick={onLab}>Skip to the analytics</button>
          {!data.coverage.complete && !data.coverage.capped && onRetry && <button className="btn btn-ghost" style={{ color: "var(--cream)", borderColor: "var(--cream)" }} onClick={onRetry}>Try loading again</button>}
        </div>
      </motion.div>
    </main>
  );
}

/** View and lab tab from the address bar. The first render always shows the loading screen, so this can't cause a hydration mismatch. */
function urlState() {
  return readRecapUrl(typeof window === "undefined" ? "" : window.location.search);
}
function writeUrl(view: RecapView, tab: LabTab, mode: "push" | "replace") {
  const search = recapSearch(view, tab);
  if (search === window.location.search) return;
  const url = window.location.pathname + search + window.location.hash;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}
export function Recap({ username, year }: { username: string; year: number }) {
  const [phase, setPhase] = useState<Phase>(() => {
    const cached = typeof window === "undefined" ? undefined : recallYear(username, year);
    return cached ? { k: "ready", data: cached } : { k: "collecting", stage: "profile", months: [] };
  });
  const [view, setView] = useState<RecapView>(() => urlState().view);
  const [labTarget, setLabTarget] = useState<LabTarget>(() => ({ tab: urlState().tab }));
  const [avatar, setAvatar] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const tz = useTimezone();
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    fetch(`/api/profile/${encodeURIComponent(username)}?archives=0`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null)).then((j) => j?.profile?.avatar && setAvatar(j.profile.avatar)).catch(() => {});
    return () => ctl.abort();
  }, [username]);

  // Back/Forward between the intro, story and lab entries this page pushed.
  useEffect(() => {
    const onPop = () => {
      const s = readRecapUrl(window.location.search);
      setView(s.view);
      if (s.view === "lab") setLabTarget((t) => (t.tab === s.tab ? t : { tab: s.tab }));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const run = useCallback(async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const res = await fetch(`/api/collect/${encodeURIComponent(username)}/${year}`, { signal: ctl.signal });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        return setPhase({ k: "error", code: j.code ?? "unavailable", message: j.message ?? "The request failed." });
      }
      await readCollectStream(res.body, (ev: CollectEvent) => {
        if (ev.type === "done") rememberYear(username, year, ev.data);
        setPhase((p) => {
          if (ev.type === "error") return { k: "error", code: ev.code, message: ev.message };
          if (ev.type === "done") return { k: "ready", data: ev.data };
          if (p.k !== "collecting") return p;
          if (ev.type === "stage") return { ...p, stage: ev.stage as "profile" | "archives" | "games" };
          if (ev.type === "month") return { ...p, stage: "games", total: ev.total, months: [...p.months, { month: ev.month, games: ev.games }] };
          return { ...p, months: [...p.months, { month: ev.month, games: 0, failed: true }] };
        });
      });
    } catch (e) {
      if (ctl.signal.aborted || (e as Error).name === "AbortError") return;
      if (e instanceof StreamError) setPhase({ k: "error", code: e.code, message: e.message });
      else setPhase({ k: "error", code: "network", message: "The connection dropped while we were collecting your games." });
    }
  }, [username, year]);

  useEffect(() => {
    // Coming back to a year collected earlier in this tab: nothing to download.
    if (attempt === 0 && recallYear(username, year)) return;
    const t = setTimeout(() => void run(), 0);
    return () => { clearTimeout(t); abort.current?.abort(); };
  }, [run, attempt, username, year]);

  const retry = () => { forgetYear(username, year); setPhase({ k: "collecting", stage: "profile", months: [] }); setAttempt((n) => n + 1); };
  const analytics = useMemo(() => (phase.k === "ready" ? buildAnalytics(phase.data.games, year, tz) : null), [phase, year, tz]);
  const showStory = () => { setView("story"); writeUrl("story", labTarget.tab, "push"); };
  const openLab = useCallback((t: LabTarget = { tab: "Overview" }) => {
    setLabTarget(t);
    setView("lab");
    writeUrl("lab", t.tab, "push");
    window.scrollTo({ top: 0 });
  }, []);
  // Tab changes inside the lab update the address without adding history entries.
  const onLabTab = useCallback((t: LabTab) => writeUrl("lab", t, "replace"), []);

  if (phase.k === "error") {
    const closed = phase.code === "gone" || phase.code === "not_found";
    const none = closed || phase.code === "no_archives" || phase.code === "invalid";
    return (
      <StatusScreen icon={none ? "0" : "!"} tone={none ? "calm" : "alert"} kicker={none ? "Nothing to show" : "Collection stopped"}
        title={closed ? "This account is closed or unavailable." : none ? `No public games in ${year}.` : phase.code === "rate_limited" ? "Chess.com asked us to slow down."
          : phase.code === "too_many_requests" ? "Easy there, speed-runner." : "We couldn't finish."}
        body={closed ? "Chess.com has no public games for this player. The account may have been closed or renamed."
          : phase.code === "invalid" ? "That year isn't available. Pick one of the years listed on the profile page." : phase.message}>
        {!none && <button className="btn" onClick={retry}>Try again</button>}
        <Link className="btn btn-cream" href={`/recap/${encodeURIComponent(username)}`}>Pick another year</Link>
      </StatusScreen>
    );
  }
  if (phase.k === "collecting") return <Loading phase={phase} username={username} year={year} />;
  if (!analytics || analytics.totalGames === 0) {
    return (
      <StatusScreen icon="0" tone="calm" kicker="Empty year" title="No finished games found."
        body={`The archives loaded, but none of the games ended in ${year} in your timezone (${tz}).`}>
        <Link className="btn" href={`/recap/${encodeURIComponent(username)}`}>Pick another year</Link>
      </StatusScreen>
    );
  }
  if (view === "intro")
    return <Ready data={phase.data} onStory={showStory} onLab={() => openLab()} onRetry={retry} />;

  return (
    <>
      <header className="a-head">
        <Link href="/" aria-label="64 home"><Brand /></Link>
        <nav className="a-toggle" aria-label="Choose experience">
          <button aria-pressed={view === "story"} onClick={showStory}>Story</button>
          <button aria-pressed={view === "lab"} onClick={() => openLab(labTarget)}>Analytics</button>
        </nav>
        <button className="btn btn-lime btn-sm a-share" onClick={() => openLab({ tab: "Share" })}>Share</button>
      </header>
      {view === "story"
        ? <Story a={analytics} username={username} avatar={avatar} onLab={openLab} />
        : <Lab key={`${labTarget.tab}-${labTarget.gameId ?? ""}`} a={analytics} games={phase.data.games} username={username} initial={labTarget} onTab={onLabTab} />}
    </>
  );
}
