export type Result = "win" | "loss" | "draw" | "unknown";

export type EndingKind =
  | "checkmate"
  | "resignation"
  | "timeout"
  | "abandonment"
  | "agreement"
  | "repetition"
  | "stalemate"
  | "insufficient"
  | "fiftyMove"
  | "variantWin"
  | "other";

export interface NormalizedGame {
  id: string;
  url: string;
  endTime: number; // unix seconds
  userColor: "white" | "black";
  opponentUsername: string;
  userRating?: number;
  opponentRating?: number;
  result: Result;
  userResultCode?: string;
  opponentResultCode?: string;
  /** How the game ended, relative to the user's result. */
  ending: EndingKind;
  rated?: boolean;
  timeClass?: string;
  timeControl?: string;
  rules: string;
  eco?: string;
  openingName?: string;
  openingFamily?: string;
  pgn?: string;
  moveCount?: number;
  plyCount?: number;
  userAccuracy?: number;
  archiveMonth: string;
  tournamentUrl?: string;
  dataQuality: { valid: boolean; missingFields: string[]; pgnParsed: boolean };
}

export interface Coverage {
  archiveMonthsTotal: number;
  archiveMonthsFetched: number;
  failedMonths: string[];
  gamesReceived: number;
  gamesKept: number;
  duplicatesRemoved: number;
  skipped: { reason: string; count: number }[];
  /** Collection stopped at the per-year game cap; later months were not fetched. */
  capped?: boolean;
  complete: boolean;
}

export interface CollectedYear {
  username: string;
  year: number;
  games: NormalizedGame[];
  coverage: Coverage;
}

export type CollectEvent =
  | { type: "stage"; stage: string; detail?: string }
  | { type: "month"; month: string; index: number; total: number; games: number }
  | { type: "month-error"; month: string; message: string }
  | { type: "done"; data: CollectedYear }
  | { type: "error"; code: string; message: string };
