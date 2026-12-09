"use client";
import { useEffect, useState } from "react";
import { LoaderScene } from "./floating-pieces";

/** Show the intro once per full page load, not on client-side navigation back to "/". */
let shownThisLoad = false;
const MIN_MS = 1100;
const MAX_MS = 2600;

/**
 * Covers the landing page while fonts and the 3D board load. It closes as soon
 * as both are ready (never later than MAX_MS) and the user can tap to skip.
 */
export function IntroLoader() {
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">(() => (shownThisLoad ? "gone" : "show"));

  useEffect(() => {
    if (phase !== "show") return;
    shownThisLoad = true;
    document.documentElement.classList.add("intro-lock");
    // Timings count from navigation start, so a slow hydration never adds extra waiting.
    let heroReady = false, fontsReady = false, done = false;
    const leave = () => {
      if (done) return;
      done = true;
      setPhase("leaving");
      document.documentElement.classList.remove("intro-lock");
    };
    const check = () => {
      if (!heroReady || !fontsReady) return;
      setTimeout(leave, Math.max(0, MIN_MS - performance.now()));
    };
    const onHero = () => { heroReady = true; check(); };
    window.addEventListener("hero-ready", onHero);
    document.fonts.ready.then(() => { fontsReady = true; check(); });
    const cap = setTimeout(leave, Math.max(0, MAX_MS - performance.now()));
    return () => {
      window.removeEventListener("hero-ready", onHero);
      clearTimeout(cap);
      document.documentElement.classList.remove("intro-lock");
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => setPhase("gone"), 900);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <div className={`intro ${phase === "leaving" ? "leaving" : ""}`} onClick={() => setPhase("leaving")} title="Tap to skip">
      <LoaderScene caption="Setting up the board" leaving={phase === "leaving"} />
    </div>
  );
}
