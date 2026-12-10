import type { EndingKind, NormalizedGame, Result } from "../types";
import { rawGameSchema } from "./schemas";
import { safeGameUrl } from "./urls";

/**
 * Chess.com result codes (documented in PubAPI): the code describes the
 * player it is attached to. "win" means that player won.
 */
const DRAW_CODES: Record<string, EndingKind> = {
  agreed: "agreement",
  repetition: "repetition",
  stalemate: "stalemate",
  insufficient: "insufficient",
  timevsinsufficient: "insufficient",
  "50move": "fiftyMove",
};
const LOSS_CODES = new Set([
  "checkmated",
  "timeout",
  "resigned",
  "abandoned",
  "lose",
  "kingofthehill",
  "threecheck",
  "bughousepartnerlose",
]);

export function resultFromCode(code?: string): Result {
  if (!code) return "unknown";
  if (code === "win") return "win";
  if (code in DRAW_CODES) return "draw";
  if (LOSS_CODES.has(code)) return "loss";
  return "unknown";
}

/** Ending is read from the losing side's code (win) or the draw code. */
export function classifyEnding(userCode?: string, oppCode?: string): EndingKind {
  const user = resultFromCode(userCode);
  if (user === "draw" && userCode) return DRAW_CODES[userCode];
  const loserCode = user === "win" ? oppCode : user === "loss" ? userCode : undefined;
  switch (loserCode) {
    case "checkmated":
      return "checkmate";
    case "resigned":
      return "resignation";
    case "timeout":
      return "timeout";
    case "abandoned":
      return "abandonment";
    case "kingofthehill":
    case "threecheck":
    case "lose":
      return "variantWin";
    default:
      return "other";
  }
}

export function pgnHeader(pgn: string | undefined, key: string): string | undefined {
  if (!pgn) return undefined;
  const m = pgn.match(new RegExp(`^\\[${key} "([^"]*)"\\]`, "m"));
  return m?.[1];
}

/**
 * Smaller PGN for the browser: drops {comments} (Chess.com stores a clock in one after every move)
 * and the black move numbers they force ("12..."). Headers are kept (SetUp/FEN are needed for Chess960).
 */
export function compactPgn(pgn: string | undefined): string | undefined {
  if (!pgn) return pgn;
  const split = pgn.search(/\n\s*\n/);
  const head = split === -1 ? "" : pgn.slice(0, split).trim();
  const moves = (split === -1 ? pgn : pgn.slice(split))
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\s\d+\.\.\.\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return head ? `${head}\n\n${moves}\n` : `${moves}\n`;
}

/** Count SAN plies from movetext without a full legality check. */
export function countPlies(pgn: string | undefined): number | undefined {
  if (!pgn) return undefined;
  const body = pgn
    .replace(/^\[.*\]\s*$/gm, "")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\$\d+/g, " ")
    .replace(/\d+\.(\.\.)?/g, " ");
  const tokens = body
    .split(/\s+/)
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  const san = /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?|O-O(-O)?)[+#]?[!?]*$/;
  if (tokens.length === 0) return undefined;
  if (!tokens.every((t) => san.test(t))) return undefined;
  return tokens.length;
}

export function openingFromUrl(url?: string): { name?: string; family?: string } {
  if (!url) return {};
  const slug = url.split("/openings/")[1] ?? url.split("/").pop() ?? "";
  if (!slug) return {};
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch { /* malformed %-escape: keep the raw slug */ }
  const parts = decoded.split("-");
  const end = parts.findIndex((p) => /^\d+\.(\.\.)?/.test(p));
  const nameParts = end === -1 ? parts : parts.slice(0, end);
  if (nameParts.length === 0) return {};
  const name = nameParts.join(" ");
  const stop = ["Defense", "Defence", "Opening", "Game", "Gambit", "Attack", "System", "Indian"];
  const idx = nameParts.findIndex((p) => stop.includes(p));
  const family = (idx === -1 ? nameParts.slice(0, 3) : nameParts.slice(0, idx + 1)).join(" ");
  return { name, family };
}

export function gameKey(url?: string, uuid?: string): string | undefined {
  const m = url?.match(/(\d{6,})\/?$/);
  return m?.[1] ?? uuid ?? url;
}

export type NormalizeOutcome =
  | { ok: true; game: NormalizedGame }
  | { ok: false; reason: string };

export function normalizeGame(
  input: unknown,
  username: string,
  archiveMonth: string,
): NormalizeOutcome {
  const parsed = rawGameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "Unreadable game record" };
  const g = parsed.data;
  const me = username.toLowerCase();
  const isWhite = g.white?.username?.toLowerCase() === me;
  const isBlack = g.black?.username?.toLowerCase() === me;
  if (!isWhite && !isBlack) return { ok: false, reason: "Player not found in game" };
  if (typeof g.end_time !== "number") return { ok: false, reason: "Missing end time" };
  const key = gameKey(g.url, g.uuid);
  if (!key) return { ok: false, reason: "Missing game identifier" };

  const mine = isWhite ? g.white! : g.black!;
  const theirs = isWhite ? g.black : g.white;
  const missing: string[] = [];
  if (mine.rating === undefined) missing.push("userRating");
  if (theirs?.rating === undefined) missing.push("opponentRating");
  if (!g.pgn) missing.push("pgn");
  if (!g.time_class) missing.push("timeClass");

  const plies = countPlies(g.pgn);
  const eco = pgnHeader(g.pgn, "ECO");
  const opening = openingFromUrl(g.eco ?? pgnHeader(g.pgn, "ECOUrl"));

  return {
    ok: true,
    game: {
      id: key,
      url: safeGameUrl(g.url, key),
      endTime: g.end_time,
      userColor: isWhite ? "white" : "black",
      opponentUsername: theirs?.username ?? "unknown",
      userRating: mine.rating,
      opponentRating: theirs?.rating,
      result: resultFromCode(mine.result),
      userResultCode: mine.result,
      opponentResultCode: theirs?.result,
      ending: classifyEnding(mine.result, theirs?.result),
      rated: g.rated,
      timeClass: g.time_class,
      timeControl: g.time_control,
      rules: g.rules ?? "chess",
      eco,
      openingName: opening.name,
      openingFamily: opening.family,
      pgn: compactPgn(g.pgn),
      plyCount: plies,
      moveCount: plies === undefined ? undefined : Math.ceil(plies / 2),
      userAccuracy: isWhite ? g.accuracies?.white : g.accuracies?.black,
      archiveMonth,
      tournamentUrl: g.tournament,
      dataQuality: { valid: true, missingFields: missing, pgnParsed: plies !== undefined },
    },
  };
}
