# 64-year-in-chess

**64: Your Year in Chess.** Type a Chess.com username and get a bold, Wrapped-style story of the year, plus an analytics lab with every game, opening, rival and rating peak.

No login and no password. It only reads data Chess.com already publishes for every player.

## What it does

- **Story mode.** Up to 12 full-screen chapters, each with its own colour and visual: games played, your chess rhythm (calendar heatmap), rating journey, opening identity, White vs Black, favourite time control, biggest rival, how you win, game of the year, data-backed personality traits and a final summary card. Navigate by tapping, swiping, scrolling or with the arrow keys.
- **Analytics lab.** Overview, Ratings, Openings, Activity, Opponents, Endings, Games and Share. A format filter (Bullet, Blitz, Rapid, Daily) recalculates every section. Click an opening for its colour split and recent games, or jump straight to the game where you hit your rating peak.
- **Game replay.** A custom board with an original geometric piece set. Pieces slide between squares, with a move list, scrub bar, check highlight, captured pieces and a flip button. On phones it opens as a full-screen sheet.
- **Share images.** Four card designs (year summary, numbers, top opening, biggest rival) in 1080×1920, 1080×1350 and 1080×1080, rendered in the browser. The preview is the exact PNG you download, and opponent names can be hidden.
- **Live loading.** Month tiles light up as each monthly archive actually arrives. There is no fake progress bar.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, Cache Components), React 19, TypeScript (strict) |
| Styling | Tailwind CSS v4 + hand-written design tokens in `src/app/globals.css` |
| Motion | Motion for React (`motion/react`), with `MotionConfig reducedMotion="user"` |
| 3D | Three.js + React Three Fiber + Drei (landing hero only, lazy-loaded, SVG fallback) |
| Chess | chess.js for PGN parsing and move legality |
| Charts | Recharts (lab rating chart), custom SVG elsewhere |
| Validation | Zod for usernames and every Chess.com response |
| Tests | Vitest |

## Getting started

Requires Node.js 20.19+, 22.13+ or 24+.

```bash
npm install
npm run dev          # http://localhost:3000
```

| Script | Does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Run the Vitest unit tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

### Environment variables

None are required. Optionally set a User-Agent with your contact details, which Chess.com asks API clients to send:

```bash
# .env.local
CHESSCOM_USER_AGENT="64-year-in-chess/1.0 (you@example.com)"
```

## Project structure

```
src/
  app/
    page.tsx                         Landing page
    layout.tsx, globals.css          Fonts, footer, design tokens, all styles
    icon.svg                         Favicon
    recap/[username]/page.tsx        Player confirmation + year picker
    recap/[username]/[year]/page.tsx Loading, story and analytics lab
    api/profile/[username]/          Profile + years that have games
    api/collect/[username]/[year]/   Streams progress (NDJSON) while collecting a year
  components/
    hero-scene.tsx, hero-fallback.tsx   3D landing scene and its static fallback
    profile-view.tsx                    Player confirmation
    recap.tsx                           Loading timeline, ready screen, header
    story.tsx                           Story chapters
    lab.tsx                             Analytics lab and game explorer
    replay.tsx, board.tsx, piece.tsx    Board, replay controls, piece SVGs
    share-card.tsx                      Share-image studio (canvas)
    providers.tsx, ui.tsx               Motion config, shared UI bits
  lib/
    chesscom/      API client, Zod schemas, game normalisation
    analytics/     Pure analytics (buildAnalytics) + tests
    replay.ts      Piece tracking across moves + tests
    pieces.ts      Geometry for the piece set (shared by SVG and canvas)
    types.ts       Shared types
```

## How the data works

- All Chess.com requests run on the server (Route Handlers) against the fixed host `api.chess.com/pub`. The app accepts usernames only, never URLs.
- Monthly archives are fetched one at a time, with retries and backoff on rate limits (429), server errors and timeouts. Profile and archive-list responses are cached for an hour. Monthly archives are not cached: they can exceed Next.js's 2 MB cache limit, and they contain full move records.
- Games are validated, normalised to the player's point of view (colour, result, how the game ended, opening) and de-duplicated by game ID.
- One analytics payload (`buildAnalytics`) feeds both the story and the lab, so the same number is never calculated twice in different ways.

### Formulas and rules

- **Score** = (wins + ½ × draws) ÷ games with a known result.
- **Best opening** needs at least 10 games. **Toughest opponent** needs at least 3 games.
- **Ratings** are the ratings shown on each game. The first and last points are your first and last games of the year, not reconstructed January 1 or December 31 ratings.
- **Personality traits** are only assigned when a measured threshold is met (for example, 60%+ of games in one format), and each one shows its evidence.
- **Variant games** (e.g. Chess960) are kept out of standard-chess openings, colours and endings.
- **Opening families** come from Chess.com's opening link on each game, grouped by a name heuristic rather than a licensed ECO dataset.

## Testing

```bash
npm test
```

Covers result and ending interpretation for both colours, unknown result codes, missing ratings, malformed PGN, ply counting, opening names, score and streak maths, timezone year boundaries, sample-size rules, and replay piece tracking (castling, en passant, promotion, checked against chess.js).

## Deployment

Built for Vercel. Import the repository, keep the defaults and optionally add `CHESSCOM_USER_AGENT`. The collect endpoint sets `maxDuration = 300`, because collecting a very active player's year can take a minute or more.

## Not built yet

Stockfish engine analysis, tournaments and team matches, public share links, a timezone picker, an opening tree, end-to-end browser tests in the repo, ETag revalidation and Open Graph images.

## Data and trademarks

64 is an independent project. Game data comes from the Chess.com Published-Data API. Chess.com is a trademark of Chess.com, LLC. This project is not affiliated with or endorsed by Chess.com.
