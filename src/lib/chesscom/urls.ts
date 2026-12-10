/** URL checks for values that come back from the Chess.com API and end up in links, images or fetches. */

const ARCHIVE_URL = /^https:\/\/api\.chess\.com\/pub\/player\/([a-z0-9_-]+)\/games\/(\d{4})\/(\d{2})$/i;

/** Parses a monthly-archive URL. Anything else (other host, dot-segments, extra path) returns null. */
export function parseArchiveUrl(url: string): { user: string; year: number; month: string; path: string } | null {
  const m = ARCHIVE_URL.exec(url);
  if (!m) return null;
  return { user: m[1].toLowerCase(), year: Number(m[2]), month: `${m[2]}-${m[3]}`, path: `/player/${m[1]}/games/${m[2]}/${m[3]}` };
}

/** Game links must stay on chess.com over https; otherwise rebuild one from the game id. */
export function safeGameUrl(url: string | undefined, id: string): string {
  try {
    const u = new URL(url ?? "");
    if (u.protocol === "https:" && (u.hostname === "www.chess.com" || u.hostname === "chess.com")) return u.href;
  } catch { /* not a URL */ }
  return `https://www.chess.com/game/live/${encodeURIComponent(id)}`;
}

/** Avatars must be https images from Chess.com's image host. */
export function safeAvatarUrl(url: string | undefined): string | undefined {
  try {
    const u = new URL(url ?? "");
    if (u.protocol === "https:" && (u.hostname === "chesscomfiles.com" || u.hostname.endsWith(".chesscomfiles.com"))) return u.href;
  } catch { /* not a URL */ }
  return undefined;
}
