"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { usernameSchema } from "@/lib/chesscom/schemas";
import { ArrowIcon, Brand, Chip } from "@/components/ui";
import { Piece } from "@/components/piece";
import { HeroFallback } from "@/components/hero-fallback";
import { IntroLoader } from "@/components/intro-loader";
import { AnimatePresence } from "motion/react";
import type { PieceType } from "@/lib/pieces";

const HeroScene = dynamic(() => import("@/components/hero-scene"), { ssr: false, loading: () => <HeroFallback /> });
const Arcade = dynamic(() => import("@/components/arcade").then((m) => m.Arcade), { ssr: false });

const ease = [0.2, 0.9, 0.25, 1] as const;
const rise = (delay: number) => ({ initial: { opacity: 0, y: 30 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay, ease } });
const inView = { initial: { opacity: 0, y: 40 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-80px" }, transition: { duration: 0.6, ease } };
const MARQUEE = ["Games played", "Rating peaks", "Openings", "Rivals", "Streaks", "Checkmates", "White vs Black", "Game of the year"];
const HEAT = [0,1,0,2,1,0,3,2,0,1,3,1,0,0,2,3,1,0,2,2,1,3,0,2,1,0,3,1,2,1,0,2,1,3,2,0,1,2,3,2,1,0];
const TRUTHS: [string, string, PieceType, string][] = [
  ["\u201cJust one more game.\u201d", "The most-played opening in history. Usually at 1:47 a.m.", "p", "Spoiler: it was not one more game. It was eleven."],
  ["The knight moves in an L.", "So does your rating after a bad night of bullet.", "n", "Knights are the only pieces that jump over others. Ratings jump too, in both directions."],
  ["A blunder is a surprise sacrifice.", "Nobody saw it coming. Least of all you. We\u2019ll count them, lovingly.", "q", "By most estimates there are more possible chess games than atoms in the universe. You found some of the weirder ones."],
];

function TruthCard({ t, i }: { t: (typeof TRUTHS)[number]; i: number }) {
  const [flipped, setFlipped] = useState(false);
  const [title, body, piece, back] = t;
  return (
    <motion.button type="button" className={`truth ${flipped ? "flipped" : ""}`} onClick={() => setFlipped((f) => !f)} aria-pressed={flipped}
      aria-label={flipped ? back : `${title} ${body} Tap to flip.`}
      initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, ease, delay: i * 0.08 }}>
      <span className="truth-inner">
        <span className="truth-face">
          <span className="num-badge"><Piece type={piece} fill="var(--ink)" stroke="var(--ink)" tight /></span>
          <h3>{title}</h3><p>{body}</p><small>Tap to flip ↻</small>
        </span>
        <span className="truth-face truth-back"><span className="eyebrow">Fun fact</span><p>{back}</p><small>Tap to flip back ↻</small></span>
      </span>
    </motion.button>
  );
}

export default function Landing() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string>();
  const [going, setGoing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const valid = usernameSchema.safeParse(name).success;
  // Warm the arcade chunk in the background so opening it is instant.
  useEffect(() => { const t = setTimeout(() => void import("@/components/arcade"), 3000); return () => clearTimeout(t); }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = usernameSchema.safeParse(name);
    if (!r.success) return setError(r.error.issues[0].message);
    setGoing(true);
    router.push(`/recap/${encodeURIComponent(r.data)}`);
  }

  return (
    <main>
      <IntroLoader />
      <nav className="l-nav" aria-label="Primary">
        <a href="#top"><Brand /></a>
        <div className="l-nav-links"><a href="#discover">What you get</a><a href="#modes">How it works</a><a href="#truths">Chess truths</a></div>
        <a href="#start" className="btn btn-lime btn-sm">Start</a>
      </nav>

      <section id="top" className="l-hero on-dark">
        <div style={{ position: "relative", zIndex: 2 }}>
          <motion.div {...rise(0)}><Chip dot>Your chess year, wrapped</Chip></motion.div>
          <motion.h1 className="display" {...rise(0.08)}>
            Your year.<br /><span className="hl">Your moves.</span><br /><span className="out">Your story.</span>
          </motion.h1>
          <motion.p className="l-hero-deck" {...rise(0.18)}>
            Type your Chess.com username. We turn every game you played into a story you can tap through and a lab you can dig into.
          </motion.p>
          <motion.form id="start" onSubmit={submit} noValidate className={`u-form ${focused ? "focused" : ""} ${error ? "error" : ""}`} {...rise(0.28)}>
            <label htmlFor="username">Chess.com username</label>
            <div className="u-field">
              <input id="username" value={name} placeholder="e.g. hikaru" autoComplete="off" autoCapitalize="none" spellCheck={false}
                onChange={(e) => { setName(e.target.value); setError(undefined); }}
                onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                aria-invalid={!!error} aria-describedby="username-msg" />
              {valid && !error && <span className="u-check" aria-hidden="true">✓</span>}
              <button className="btn btn-lime" disabled={going}>{going ? "Finding you…" : "Reveal my year"} <ArrowIcon /></button>
            </div>
            <p id="username-msg" className={`u-msg ${error ? "err" : ""}`} role={error ? "alert" : undefined}>
              {error ?? "Pre-move your username. We\u2019ll handle the rest."}
            </p>
          </motion.form>
        </div>
        <div className={`l-hero-art ${playing ? "is-playing" : ""}`}>
          <AnimatePresence mode="wait" initial={false}>
            {playing ? (
              <Arcade key="arcade" onClose={() => setPlaying(false)} />
            ) : (
              <motion.div key="scene" className="hero-stage" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, filter: "blur(6px)" }} transition={{ duration: 0.45, ease }}>
                <HeroScene onPlay={() => setPlaying(true)} />
                <button type="button" className="play-cta" onClick={() => setPlaying(true)}>
                  <span className="play-cta-ring" aria-hidden="true" />
                  <Piece type="k" fill="var(--coral)" tight />
                  <span><b>Play a quick puzzle</b><small>or tap the pieces to make them hop</small></span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[0, 1].map((k) => <span key={k}>{MARQUEE.map((m) => <span key={m}>{m}<i /></span>)}</span>)}
        </div>
      </div>

      <section id="discover" className="l-section">
        <motion.div className="l-head" {...inView}>
          <div><p className="eyebrow">What you&apos;ll discover</p><h2 className="display">Your year, in colour.</h2></div>
          <p>Every chapter is built from your own games. The numbers below are just examples.</p>
        </motion.div>
        <div className="tiles">
          <motion.article className="tile t-1" {...inView}>
            <span className="tile-ex">Example</span><Chip>Year in numbers</Chip>
            <h3 className="display">Every game, counted.</h3><p>Wins, draws, losses, score and your longest streaks.</p>
            <div className="tile-big display num">1,248</div>
          </motion.article>
          <motion.article className="tile t-2" {...inView}>
            <span className="tile-ex">Example</span><Chip>Rating journey</Chip>
            <h3 className="display">Find your peak.</h3><p>Recorded ratings for Bullet, Blitz, Rapid and Daily.</p>
            <svg className="tile-line" viewBox="0 0 400 140" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 120 C40 110 60 125 100 90 S160 100 200 60 260 80 300 30 360 50 400 20" fill="none" stroke="var(--sun)" strokeWidth="6" strokeLinecap="round" />
              <circle cx="300" cy="30" r="11" fill="var(--sun)" stroke="var(--ink)" strokeWidth="4" />
            </svg>
          </motion.article>
          <motion.article className="tile t-3" {...inView}>
            <span className="tile-ex">Example</span><Chip>Openings</Chip>
            <h3 className="display">Your repertoire.</h3>
            <div className="tile-bars">
              {[[92, "Sicilian"], [64, "Italian"], [41, "London"]].map(([w, n]) => <div key={n}><span style={{ width: `${w}%` }} />{n}</div>)}
            </div>
          </motion.article>
          <motion.article className="tile t-4" {...inView}>
            <span className="tile-ex">Example</span><Chip>Rivals</Chip>
            <h3 className="display">Who you met most.</h3>
            <div className="tile-vs"><Piece type="k" fill="var(--paper)" /><b className="display">vs</b><Piece type="k" fill="var(--ink)" stroke="var(--ink)" /></div>
          </motion.article>
          <motion.article className="tile t-5" {...inView}>
            <span className="tile-ex">Example</span><Chip>Rhythm</Chip>
            <h3 className="display">When you played.</h3>
            <div className="tile-heat">{HEAT.map((l, i) => <i key={i} data-l={l} />)}</div>
          </motion.article>
        </div>
      </section>

      <section id="modes" className="l-section" style={{ paddingTop: 0 }}>
        <motion.div className="l-head" {...inView}>
          <div><p className="eyebrow">Two ways in</p><h2 className="display">Watch it. Then explore it.</h2></div>
        </motion.div>
        <div className="modes">
          <motion.article className="mode mode-story" {...inView}>
            <Chip>01 · Story mode</Chip>
            <h3 className="display">Tap through your year.</h3>
            <p>Full-screen chapters, one big reveal at a time. Swipe, tap or use your arrow keys.</p>
            <div className="mode-phone mode-phone2" aria-hidden="true"><div className="bars"><i className="on" /><i /><i /><i /></div><b className="display">Blitz</b><small>was your format</small></div>
            <div className="mode-phone" aria-hidden="true"><div className="bars"><i className="on" /><i className="on" /><i /><i /></div><b className="display num">#1</b><small>Your top opening</small></div>
          </motion.article>
          <motion.article className="mode mode-lab" {...inView}>
            <Chip>02 · Analytics lab</Chip>
            <h3 className="display">Dig into every number.</h3>
            <p>Filter by format, open any opening, compare colours and replay any game move by move.</p>
            <div className="mode-dash" aria-hidden="true">
              <div style={{ background: "var(--lime)" }}><small>Score</small><b className="display">—%</b></div>
              <div style={{ background: "var(--sun)" }}><small>Streak</small><b className="display">—</b></div>
              <div style={{ background: "var(--pink)" }}><small>Rivals</small><b className="display">—</b></div>
            </div>
          </motion.article>
        </div>
      </section>

      <section id="truths" className="l-section l-privacy">
        <motion.div className="l-head" {...inView}>
          <div><p className="eyebrow" style={{ color: "var(--lime)" }}>Chess truths</p><h2 className="display">Things every player knows.</h2></div>
          <p>Some are rules. Most are coping mechanisms.</p>
        </motion.div>
        <div className="privacy-grid">
          {TRUTHS.map((t, i) => <TruthCard key={t[0]} t={t} i={i} />)}
        </div>
      </section>

      <section className="l-section l-cta">
        <Piece type="n" fill="var(--sun)" className="l-cta-piece a" />
        <Piece type="q" fill="var(--paper)" className="l-cta-piece b" />
        <motion.div {...inView} style={{ position: "relative" }}>
          <p className="eyebrow">Your board is set</p>
          <h2 className="display">Every move mattered.</h2>
          <a href="#start" className="btn">Reveal my year <ArrowIcon /></a>
        </motion.div>
      </section>
    </main>
  );
}
