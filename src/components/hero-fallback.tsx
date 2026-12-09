import { Piece } from "./piece";

/** Static composition used before WebGL loads, or when it is unavailable. */
export function HeroFallback() {
  return (
    <div className="hero-fallback" aria-hidden="true">
      <div className="hero-fallback-stack">
        <Piece type="k" fill="var(--coral)" className="f1" />
        <Piece type="q" fill="var(--sun)" className="f2" />
        <Piece type="n" fill="var(--cobalt)" className="f3" />
        <Piece type="p" fill="var(--lime)" className="f4" />
      </div>
    </div>
  );
}
