"use client";
import { Chess, type Move, type Square } from "chess.js";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MATE_IN_ONE, findMate, knightMoves, makeQuest, type Quest } from "@/lib/puzzles";
import { applyMove, framesFromFen, type TrackedPiece } from "@/lib/replay";
import { PieceBurst } from "./piece-burst";
import { PlayBoard } from "./play-board";

type Stats = { solved: number; streak: number; best: number; quests: number };
const STORE = "64-arcade";
const loadStats = (): Stats => {
  try { return { solved: 0, streak: 0, best: 0, quests: 0, ...JSON.parse(localStorage.getItem(STORE) ?? "{}") }; } catch { return { solved: 0, streak: 0, best: 0, quests: 0 }; }
};
const FILES = "abcdefgh";
const pct = (square: string, flip: boolean) => {
  const f = FILES.indexOf(square[0]), r = Number(square[1]) - 1;
  return { x: ((flip ? 7 - f : f) + 0.5) * 12.5, y: ((flip ? r : 7 - r) + 0.5) * 12.5 };
};
const shuffle = (n: number) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const PRAISE = ["Checkmate!", "Brilliant!", "Clean finish!", "Textbook!", "That's the one!", "GG!"];

function Status({ tone, children }: { tone: "info" | "good" | "bad"; children: React.ReactNode }) {
  return (
    <AnimatePresence mode="wait">
      <motion.p key={String(children)} className={`ar-status ${tone}`} role="status"
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
        {children}
      </motion.p>
    </AnimatePresence>
  );
}

/* ---------- Mate in one ---------- */
function MateInOne({ onResult }: { onResult: (solved: boolean, fair: boolean) => void }) {
  const [deck, setDeck] = useState(() => shuffle(MATE_IN_ONE.length));
  const [idx, setIdx] = useState(0);
  const puzzle = MATE_IN_ONE[deck[idx]];
  const [fen, setFen] = useState(puzzle.fen);
  const [pieces, setPieces] = useState<TrackedPiece[]>(() => framesFromFen(puzzle.fen));
  const [last, setLast] = useState<Move | null>(null);
  const [state, setState] = useState<"play" | "wrong" | "solved">("play");
  const [msg, setMsg] = useState<{ tone: "info" | "good" | "bad"; text: string } | null>(null);
  const [hint, setHint] = useState(0);
  const [fallen, setFallen] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const [nope, setNope] = useState(false);
  const usedHelp = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const turn = new Chess(fen).turn();
  const flip = turn === "b";
  const mate = findMate(puzzle.fen);

  const load = (i: number, d = deck) => {
    clearTimeout(timer.current);
    const p = MATE_IN_ONE[d[i]];
    setIdx(i); setFen(p.fen); setPieces(framesFromFen(p.fen)); setLast(null); setState("play");
    setMsg(null); setHint(0); setFallen(null); setNope(false); usedHelp.current = false;
  };
  const next = () => {
    if (idx + 1 < deck.length) return load(idx + 1);
    const d = shuffle(MATE_IN_ONE.length); setDeck(d); load(0, d);
  };

  const play = useCallback((from: string, to: string, shown = false) => {
    const c = new Chess(fen);
    let m: Move;
    try { m = c.move({ from: from as Square, to: to as Square, promotion: "q" }); } catch { return; }
    const before = pieces;
    const after = applyMove(pieces, m).frame;
    setPieces(after); setLast(m);
    if (c.isCheckmate()) {
      const king = after.find((p) => p.type === "k" && p.color === c.turn());
      setState("solved"); setFallen(king?.square ?? null); setBurst((b) => b + 1);
      setMsg({ tone: "good", text: shown ? `That's the mate. Pattern: ${puzzle.name}.` : `${PRAISE[Math.floor(Math.random() * PRAISE.length)]} ${puzzle.name}.` });
      onResult(true, !shown && !usedHelp.current);
      return;
    }
    setState("wrong"); setNope(true);
    setMsg({ tone: "bad", text: c.inCheck() ? "Check! But the king slips away. Try again." : "Not mate yet. Look for a check the king can't escape." });
    onResult(false, false);
    timer.current = setTimeout(() => { setPieces(before); setLast(null); setState("play"); setNope(false); }, 950);
  }, [fen, pieces, puzzle.name, onResult]);

  const movable = (s: string) => state === "play" && pieces.some((p) => p.square === s && p.color === turn);
  const targets = (from: string) => new Chess(fen).moves({ square: from as Square, verbose: true }).map((m) => m.to);
  const burstAt = fallen ? pct(fallen, flip) : null;

  return (
    <div className="ar-game">
      <div className="ar-board-wrap">
        <PlayBoard pieces={pieces} flip={flip} movable={movable} targets={targets} onMove={(f, t) => play(f, t)}
          last={last} hint={hint > 0 && mate && state === "play" ? mate.from : null} fallen={fallen} locked={state !== "play"} nope={nope}
          label={`Puzzle: ${turn === "w" ? "White" : "Black"} to move and checkmate in one`} />
        {burstAt && <PieceBurst key={burst} x={burstAt.x} y={burstAt.y} />}
      </div>
      <div className="ar-side">
        <p className="ar-turn"><span className={`ar-dot ${turn}`} />{turn === "w" ? "White" : "Black"} to move</p>
        <h3 className="display">Checkmate in one.</h3>
        {msg ? <Status tone={msg.tone}>{msg.text}</Status> : <Status tone="info">Tap a piece, then a square. Or drag it.</Status>}
        <div className="ar-actions">
          {state === "solved" ? (
            <button className="btn btn-lime" onClick={next} autoFocus>Next puzzle →</button>
          ) : (
            <>
              <button className="btn btn-cream btn-sm" disabled={state !== "play"} onClick={() => { usedHelp.current = true; setHint(1); setMsg({ tone: "info", text: "Hint: the glowing piece delivers mate." }); }}>Hint</button>
              <button className="btn btn-ghost btn-sm" disabled={state !== "play" || !mate} onClick={() => { usedHelp.current = true; if (mate) play(mate.from, mate.to, true); }}>Show me</button>
              <button className="btn btn-ghost btn-sm" onClick={next}>Skip</button>
            </>
          )}
        </div>
        <p className="ar-count">Puzzle {idx + 1} of {deck.length}</p>
      </div>
    </div>
  );
}

/* ---------- Knight quest ---------- */
function KnightQuest({ onDone }: { onDone: () => void }) {
  const [quest, setQuest] = useState<Quest>(() => makeQuest());
  const [knight, setKnight] = useState(quest.start);
  const [hops, setHops] = useState(0);
  const [done, setDone] = useState(false);
  const [burst, setBurst] = useState(0);
  const blocked = new Set(quest.rocks);

  const reset = (q = quest) => { setKnight(q.start); setHops(0); setDone(false); };
  const fresh = () => { const q = makeQuest(); setQuest(q); reset(q); };
  const pieces: TrackedPiece[] = [
    { id: "quest-knight", type: "n", color: "w", square: knight },
    ...quest.rocks.map((s, i) => ({ id: `rock-${i}-${s}`, type: "p" as const, color: "b" as const, square: s })),
  ];
  const onMove = (_: string, to: string) => {
    const n = hops + 1;
    setKnight(to); setHops(n);
    if (to === quest.goal) { setDone(true); setBurst((b) => b + 1); onDone(); }
  };
  const goalPct = pct(quest.goal, false);

  return (
    <div className="ar-game">
      <div className="ar-board-wrap">
        <PlayBoard pieces={pieces} movable={(s) => !done && s === knight} targets={(f) => (f === knight ? knightMoves(f, blocked) : [])}
          onMove={onMove} goal={done ? null : quest.goal} locked={done} label="Knight quest: hop the knight to the star" />
        {done && <PieceBurst key={burst} x={goalPct.x} y={goalPct.y} />}
      </div>
      <div className="ar-side">
        <p className="ar-turn"><span className="ar-dot w" />Knight quest</p>
        <h3 className="display">Hop to the star.</h3>
        {done
          ? <Status tone="good">{hops === quest.best ? `Perfect route! ${hops} hops, the shortest possible.` : `Made it in ${hops} hops. The shortest route is ${quest.best}.`}</Status>
          : <Status tone="info">{hops === 0 ? `Knights move in an L and can't land on pawns. Best route: ${quest.best} hops.` : `${hops} hop${hops === 1 ? "" : "s"} so far. Best: ${quest.best}.`}</Status>}
        <div className="ar-actions">
          {done ? <button className="btn btn-lime" onClick={fresh} autoFocus>New quest →</button>
            : <><button className="btn btn-cream btn-sm" onClick={() => reset()} disabled={hops === 0}>Restart</button><button className="btn btn-ghost btn-sm" onClick={fresh}>New quest</button></>}
        </div>
        <p className="ar-count">Hops: {hops}</p>
      </div>
    </div>
  );
}

/* ---------- Arcade shell ---------- */
export function Arcade({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"mate" | "knight">("mate");
  const [stats, setStats] = useState<Stats>(loadStats);
  const save = (s: Stats) => { setStats(s); try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* storage full or blocked */ } };
  const onResult = useCallback((solved: boolean, fair: boolean) => {
    setStats((s) => {
      const streak = solved && fair ? s.streak + 1 : solved ? s.streak : 0;
      const n = { ...s, solved: s.solved + (solved ? 1 : 0), streak, best: Math.max(s.best, streak) };
      try { localStorage.setItem(STORE, JSON.stringify(n)); } catch { /* ignore */ }
      return n;
    });
  }, []);

  return (
    <motion.section className="arcade box" aria-label="Chess arcade"
      initial={{ opacity: 0, scale: 0.92, rotate: -2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.94, rotate: 2 }}
      transition={{ type: "spring", stiffness: 220, damping: 22 }}>
      <header className="ar-head">
        <div className="ar-tabs" role="tablist" aria-label="Game mode">
          <button role="tab" aria-selected={mode === "mate"} onClick={() => setMode("mate")}>Mate in one</button>
          <button role="tab" aria-selected={mode === "knight"} onClick={() => setMode("knight")}>Knight quest</button>
        </div>
        <div className="ar-stats" aria-label="Your arcade stats">
          <span><b className="num">{stats.solved}</b> solved</span>
          <span><b className="num">{stats.streak}</b> streak</span>
          <span><b className="num">{stats.quests}</b> quests</span>
        </div>
        <button className="ar-close" onClick={onClose} aria-label="Close the arcade">✕</button>
      </header>
      <AnimatePresence mode="wait">
        <motion.div key={mode} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
          {mode === "mate" ? <MateInOne onResult={onResult} /> : <KnightQuest onDone={() => save({ ...stats, quests: stats.quests + 1 })} />}
        </motion.div>
      </AnimatePresence>
    </motion.section>
  );
}
