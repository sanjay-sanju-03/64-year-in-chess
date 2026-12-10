/** Synthetic Chess.com archive data for tests. Shaped like the real PubAPI payload. */
export const CLOCK_MOVES =
  "1. e4 {[%clk 0:02:58.1]} 1... c5 {[%clk 0:02:59.2]} 2. Nf3 {[%clk 0:02:57.0]} 2... d6 {[%clk 0:02:58.4]} 3. d4 {[%clk 0:02:55.9]} 3... cxd4 {[%clk 0:02:57.1]} 4. Nxd4 {[%clk 0:02:55.0]} 4... Nf6 {[%clk 0:02:56.0]} 5. Nc3 {[%clk 0:02:54.1]} 5... a6 {[%clk 0:02:55.3]} 6. Be3 {[%clk 0:02:52.9]} 6... e5 {[%clk 0:02:53.8]} 7. Nb3 {[%clk 0:02:51.0]} 7... Be6 {[%clk 0:02:52.2]} 8. f3 {[%clk 0:02:49.6]} 8... Be7 {[%clk 0:02:51.0]} 9. Qd2 {[%clk 0:02:48.1]} 9... O-O {[%clk 0:02:49.7]} 10. O-O-O {[%clk 0:02:46.0]} 10... Nbd7 {[%clk 0:02:48.2]} 1-0";

export function rawGame(i: number, o: { user?: string; opponents?: number; start?: number; spacing?: number } = {}) {
  const user = o.user ?? "me";
  const white = i % 2 === 0;
  const res = ["win", "resigned", "agreed"][i % 3];
  const other = res === "win" ? "resigned" : res === "agreed" ? "agreed" : "win";
  const me = { username: user, rating: 1500 + (i % 300), result: res };
  const them = { username: `opp${i % (o.opponents ?? 400)}`, rating: 1450 + (i % 350), result: other };
  return {
    url: `https://www.chess.com/game/live/${100000000 + i}`,
    pgn: `[Event "Live Chess"]\n[Site "Chess.com"]\n[ECO "B90"]\n[TimeControl "180"]\n\n${CLOCK_MOVES}\n`,
    time_control: "180",
    end_time: (o.start ?? Date.UTC(2026, 0, 1)) / 1000 + i * (o.spacing ?? 1500),
    rated: true,
    accuracies: { white: 80, black: 75 },
    time_class: ["blitz", "bullet", "rapid"][i % 3],
    rules: "chess",
    white: white ? me : them,
    black: white ? them : me,
    eco: `https://www.chess.com/openings/Opening-${i % 60}-Defense-Variation`,
  };
}

export const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });

export const archiveList = (user: string, months: string[]) =>
  jsonResponse({ archives: months.map((m) => `https://api.chess.com/pub/player/${user}/games/${m}`) });
