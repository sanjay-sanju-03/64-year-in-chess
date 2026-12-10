"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Profile } from "@/lib/chesscom/schemas";
import { ArrowIcon, Brand, Chip, StatusScreen } from "./ui";
import { Avatar } from "./avatar";

type State = { s: "loading" } | { s: "error"; code?: string; message: string } | { s: "ok"; profile: Profile; years: number[] };

function Skeleton() {
  return (
    <main className="p-page" aria-busy="true">
      <p className="sr-only" role="status">Finding the profile…</p>
      <div className="p-wrap">
        <div className="p-top"><Brand /><div className="skel" style={{ width: 150, height: 34, borderRadius: 999 }} /></div>
        <div className="p-card box">
          <div className="p-avatar-side"><div className="skel" style={{ width: 200, height: 200, borderRadius: "50%" }} /></div>
          <div className="p-body">
            <div className="skel" style={{ width: 160, height: 16 }} />
            <div className="skel" style={{ width: "75%", height: 80, marginTop: 20 }} />
            <div className="skel" style={{ width: "40%", height: 18, marginTop: 14 }} />
            <div style={{ display: "flex", gap: 10, marginTop: 44 }}>{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ width: 82, height: 46, borderRadius: 999 }} />)}</div>
            <div className="skel" style={{ width: 220, height: 52, borderRadius: 999, marginTop: 34 }} />
          </div>
        </div>
      </div>
    </main>
  );
}

export function ProfileView({ username }: { username: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ s: "loading" });
  const [year, setYear] = useState<number>();
  const [attempt, setAttempt] = useState(0);
  const [going, setGoing] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/profile/${encodeURIComponent(username)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!live) return;
        if (!r.ok) return setState({ s: "error", code: j.code, message: j.message ?? "Something went wrong." });
        setState({ s: "ok", profile: j.profile, years: j.years });
        setYear(j.years[0]);
      })
      .catch(() => live && setState({ s: "error", code: "network", message: "We couldn't reach the server. Check your connection and try again." }));
    return () => { live = false; };
  }, [username, attempt]);

  if (state.s === "loading") return <Skeleton />;
  if (state.s === "error") {
    const closed = state.code === "gone";
    const notFound = closed || state.code === "not_found" || state.code === "invalid";
    return (
      <StatusScreen icon={notFound ? "?" : "!"} tone={notFound ? "calm" : "alert"} kicker="Player search"
        title={closed ? "This account isn't available." : notFound ? "No player by that name." : "Chess.com didn't answer."}
        body={closed ? "It may have been closed or renamed on Chess.com." : state.message}>
        {!notFound && <button className="btn" onClick={() => { setState({ s: "loading" }); setAttempt((a) => a + 1); }}>Try again</button>}
        <Link href="/" className="btn btn-cream">Search another username</Link>
      </StatusScreen>
    );
  }

  const p = state.profile;
  return (
    <main className="p-page">
      <motion.div className="p-wrap" initial={{ opacity: 0, scale: 0.97, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.9, 0.25, 1] }}>
        <div className="p-top"><Link href="/" aria-label="Back to start"><Brand /></Link><Chip dot>Player found</Chip></div>
        <section className="p-card box" aria-labelledby="player">
          <div className="p-avatar-side">
            {p.title && <span className="p-title-badge">{p.title}</span>}
            <motion.div initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.15 }}>
              <Avatar src={p.avatar} alt={`${p.username}'s avatar`} size={200} className="p-avatar"
                fallback={<div className="p-avatar p-avatar-fallback" aria-hidden="true">{p.username[0]?.toUpperCase()}</div>} />
            </motion.div>
          </div>
          <div className="p-body">
            <p className="eyebrow">Is this you?</p>
            <h1 id="player" className="display">{p.username}</h1>
            <p className="p-sub">{p.name ?? "Chess.com player"}</p>
            {state.years.length === 0 ? (
              <div style={{ marginTop: 30 }}>
                <p className="empty">No games here yet. Every grandmaster started with game one, so go play it.</p>
                <div className="p-actions"><Link href="/" className="btn">Try another username</Link></div>
              </div>
            ) : (
              <>
                <fieldset className="p-years">
                  <legend>Pick a year</legend>
                  <div className="p-years-list">
                    {state.years.map((y) => <button key={y} type="button" className="num" aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
                  </div>
                </fieldset>
                <div className="p-actions">
                  <button className="btn" disabled={going} onClick={() => { setGoing(true); router.push(`/recap/${encodeURIComponent(p.username)}/${year}`); }}>
                    {going ? "Opening…" : `Build my ${year}`} <ArrowIcon />
                  </button>
                  <Link href="/" className="text-link">Not you? Go back</Link>
                </div>
              </>
            )}
          </div>
        </section>
      </motion.div>
    </main>
  );
}
