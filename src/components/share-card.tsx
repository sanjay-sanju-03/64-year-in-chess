"use client";
import { useEffect, useRef, useState } from "react";
import type { Analytics } from "@/lib/analytics";
import { drawPiece } from "@/lib/pieces";
import { scoreText } from "@/lib/analytics";
import { ArrowIcon } from "./ui";

type Format = "story" | "portrait" | "square";
type Kind = "summary" | "numbers" | "opening" | "rival";
const SIZES: Record<Format, [number, number]> = { story: [1080, 1920], portrait: [1080, 1350], square: [1080, 1080] };
const FORMAT_LABEL: Record<Format, string> = { story: "Story", portrait: "Portrait post", square: "Square post" };
const KINDS: { k: Kind; label: string; bg: string }[] = [
  { k: "summary", label: "Year summary", bg: "#5b37f2" },
  { k: "numbers", label: "Year in numbers", bg: "#d4f54c" },
  { k: "opening", label: "Top opening", bg: "#ffc93e" },
  { k: "rival", label: "Biggest rival", bg: "#ff93cd" },
];
const INK = "#141216", CREAM = "#fff3e2", PAPER = "#fffaf2", LIME = "#d4f54c", CORAL = "#ff6a55", SUN = "#ffc93e", VIOLET = "#5b37f2";

interface Fonts { display: string; body: string; mono: string }
function readFonts(): Fonts {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
  return { display: v("--font-bricolage", "sans-serif"), body: v("--font-dmsans", "sans-serif"), mono: v("--font-jbmono", "monospace") };
}

/** Shrink text until it fits maxW, then wrap onto at most maxLines. Returns lines and the size used. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, min: number, font: (s: number) => string, maxLines = 2) {
  for (let s = size; s >= min; s -= 2) {
    ctx.font = font(s);
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let row = "";
    let ok = true;
    for (const w of words) {
      const test = row ? `${row} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) { row = test; continue; }
      if (row) lines.push(row);
      row = w;
      if (ctx.measureText(w).width > maxW) { ok = false; break; }
    }
    if (row) lines.push(row);
    if (ok && lines.length <= maxLines) return { lines, size: s };
  }
  ctx.font = font(min);
  return { lines: [text], size: min };
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, u: number) {
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(x + 7 * u, y + 7 * u, w, h, r); ctx.fill();
  ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 5 * u;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}

export function renderCard(canvas: HTMLCanvasElement, kind: Kind, format: Format, a: Analytics, username: string, hide: boolean, f: Fonts) {
  const [W, H] = SIZES[format];
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const u = W / 1080, M = 80 * u, CW = W - 2 * M;
  const disp = (s: number) => `800 ${s}px ${f.display}`;
  const body = (s: number, w = 600) => `${w} ${s}px ${f.body}`;
  const mono = (s: number) => `700 ${s}px ${f.mono}`;
  if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "semi-condensed";
  ctx.textBaseline = "alphabetic";

  const theme = KINDS.find((k) => k.k === kind)!;
  const fg = kind === "summary" ? CREAM : INK;
  ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
  // background geometry
  ctx.fillStyle = kind === "summary" ? "#6c4cff" : "rgba(255,255,255,.35)";
  ctx.beginPath(); ctx.arc(W * 0.95, H * 0.12, W * 0.45, 0, Math.PI * 2); ctx.fill();

  const footerY = H - 64 * u;
  ctx.fillStyle = fg; ctx.font = mono(26 * u);
  ctx.fillText(`64 · MY ${a.year} IN CHESS`, M, 110 * u);
  // brand mark
  ctx.strokeStyle = fg; ctx.lineWidth = 4 * u;
  const bx = W - M - 54 * u, by = 72 * u, bs = 54 * u;
  ctx.strokeRect(bx, by, bs, bs);
  ctx.fillRect(bx, by, bs / 2, bs / 2); ctx.fillRect(bx + bs / 2, by + bs / 2, bs / 2, bs / 2);

  let y = 200 * u;
  const room = (h: number) => y + h < footerY - 60 * u;
  const r = a.ratings.find((x) => x.sample >= 10) ?? a.ratings[0];
  const fav = a.openings.top[0];
  const rival = a.opponents.rivals[0];
  const s = a.summary;

  const title = (text: string, size: number, color = fg, lines = 2) => {
    const t = fit(ctx, text, CW, size * u, 40 * u, disp, lines);
    ctx.fillStyle = color;
    for (const line of t.lines) { y += t.size * 0.9; ctx.fillText(line, M, y); }
    y += t.size * 0.18;
  };
  const label = (text: string, color = fg) => { ctx.fillStyle = color; ctx.font = mono(26 * u); y += 34 * u; ctx.fillText(text.toUpperCase(), M, y); };
  const statRow = (items: [string, string][], fill = PAPER) => {
    const gap = 22 * u, bw = (CW - gap * (items.length - 1)) / items.length, bh = 170 * u;
    items.forEach(([k, v], i) => {
      const x = M + i * (bw + gap);
      box(ctx, x, y, bw, bh, 26 * u, fill, u);
      ctx.fillStyle = INK; ctx.font = mono(22 * u); ctx.fillText(k.toUpperCase(), x + 24 * u, y + 46 * u);
      const t = fit(ctx, v, bw - 48 * u, 74 * u, 30 * u, disp, 1);
      ctx.fillText(t.lines[0], x + 24 * u, y + 128 * u);
    });
    y += bh + 40 * u;
  };

  if (kind === "summary") {
    label("This was my year");
    y += 20 * u;
    title(username, 150, CREAM, 2);
    y += 30 * u;
    const big = fit(ctx, a.totalGames.toLocaleString(), CW, (format === "square" ? 230 : 300) * u, 80 * u, disp, 1);
    ctx.fillStyle = LIME; y += big.size * 0.82; ctx.fillText(big.lines[0], M, y);
    y += big.size * 0.12;
    label("games played", CREAM);
    y += 46 * u;
    statRow([["Record", `${s.wins}W ${s.draws}D ${s.losses}L`], ["Score", scoreText(s)]]);
    const extras: [string, string][] = [];
    if (r) extras.push([`Peak ${r.timeClass}`, String(r.peak.rating)]);
    if (a.timeClasses[0]) extras.push(["Format", a.timeClasses[0].name]);
    if (extras.length && room(210 * u)) statRow(extras, LIME);
    if (fav && room(120 * u)) { label("Top opening", LIME); y += 10 * u; title(fav.name, 70, CREAM, 2); }
    if (a.traits[0] && room(120 * u)) { y += 10 * u; label("My data suggests", LIME); y += 10 * u; title(a.traits[0].name, 64, CREAM, 2); }
    if (y < footerY - 330 * u) drawPiece(ctx, "k", W - M - 230 * u, footerY - 290 * u, 260 * u, CORAL, INK);
  }

  if (kind === "numbers") {
    label(`My ${a.year} in numbers`);
    y += 10 * u;
    const big = fit(ctx, a.totalGames.toLocaleString(), CW, (format === "square" ? 300 : 380) * u, 90 * u, disp, 1);
    ctx.fillStyle = INK; y += big.size * 0.82; ctx.fillText(big.lines[0], M, y);
    y += big.size * 0.12;
    label("games played");
    y += 50 * u;
    statRow([["✓ Won", s.wins.toLocaleString()], ["= Drew", s.draws.toLocaleString()], ["✕ Lost", s.losses.toLocaleString()]]);
    // stacked bar
    const total = Math.max(s.games, 1), bh = 56 * u;
    box(ctx, M, y, CW, bh, bh / 2, PAPER, u);
    ctx.save(); ctx.beginPath(); ctx.roundRect(M, y, CW, bh, bh / 2); ctx.clip();
    ctx.fillStyle = INK; ctx.fillRect(M, y, (CW * s.wins) / total, bh);
    ctx.fillStyle = "#8a8590"; ctx.fillRect(M + (CW * s.wins) / total, y, (CW * s.draws) / total, bh);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.roundRect(M, y, CW, bh, bh / 2); ctx.stroke();
    y += bh + 30 * u;
    if (room(200 * u)) statRow([["Score", scoreText(s)], ["Best streak", `${a.streaks.longestWin} wins`]], SUN);
    if (room(200 * u)) statRow([["Active days", String(a.activeDays)], ["Opponents", a.opponents.uniqueOpponents.toLocaleString()]], CORAL);
  }

  if (kind === "opening") {
    label("My top opening");
    y += 20 * u;
    if (fav) {
      title(fav.name, 150, INK, 3);
      y += 20 * u;
      statRow([["Games", fav.games.toLocaleString()], ["Score", `${fav.scorePct.toFixed(0)}%`]]);
      const top = a.openings.top.slice(0, format === "square" ? 3 : 5);
      const max = top[0].games;
      for (const o of top) {
        if (!room(96 * u)) break;
        const bw = Math.max(80 * u, (CW - 180 * u) * (o.games / max));
        box(ctx, M, y, bw, 62 * u, 14 * u, o === fav ? INK : PAPER, u);
        ctx.fillStyle = o === fav ? CREAM : INK;
        const t = fit(ctx, o.name, Math.max(bw - 40 * u, 60 * u), 30 * u, 16 * u, (z) => body(z, 700), 1);
        if (ctx.measureText(t.lines[0]).width < bw - 30 * u) ctx.fillText(t.lines[0], M + 20 * u, y + 42 * u);
        ctx.fillStyle = INK; ctx.font = mono(26 * u);
        ctx.fillText(String(o.games), M + bw + 24 * u, y + 42 * u);
        y += 88 * u;
      }
    } else title("No labelled openings", 90);
    if (y < footerY - 290 * u) drawPiece(ctx, "b", W - M - 200 * u, footerY - 250 * u, 220 * u, CORAL, INK);
  }

  if (kind === "rival") {
    label("My biggest rival");
    const size = (format === "square" ? 240 : 330) * u;
    y += 50 * u;
    drawPiece(ctx, "k", M, y, size, PAPER, INK);
    drawPiece(ctx, "k", W - M - size, y, size, INK, INK);
    ctx.fillStyle = INK; ctx.font = disp(110 * u); ctx.textAlign = "center";
    ctx.fillText("vs", W / 2, y + size * 0.62); ctx.textAlign = "left";
    y += size + 40 * u;
    if (rival) {
      const them = hide ? "A regular opponent" : rival.display;
      title(username, 90, INK, 1);
      label("versus");
      y += 10 * u;
      title(them, 90, VIOLET, 2);
      y += 20 * u;
      if (room(190 * u)) statRow([["Games", String(rival.games)], ["My wins", String(rival.wins)], ["Draws", String(rival.draws)], ["Their wins", String(rival.losses)]]);
    } else title("No repeat opponents", 80);
  }

  // footer
  ctx.fillStyle = fg; ctx.font = body(24 * u, 500);
  ctx.fillText("64 · your year in chess", M, footerY);
}

export function ShareStudio({ a, username }: { a: Analytics; username: string }) {
  const [kind, setKind] = useState<Kind>("summary");
  const [format, setFormat] = useState<Format>("portrait");
  const [hide, setHide] = useState(false);
  const [status, setStatus] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    const fonts = readFonts();
    Promise.all([document.fonts.load(`800 100px ${fonts.display}`), document.fonts.load(`600 40px ${fonts.body}`), document.fonts.load(`700 30px ${fonts.mono}`)])
      .catch(() => {})
      .then(() => { if (live && canvas.current) renderCard(canvas.current, kind, format, a, username, hide, fonts); });
    return () => { live = false; };
  }, [kind, format, hide, a, username]);

  const fileName = `64-${username}-${a.year}-${kind}-${format}.png`;
  const blob = () => new Promise<Blob | null>((res) => {
    if (!canvas.current) return res(null);
    canvas.current.toBlob(res, "image/png");
  });

  async function download() {
    setStatus("Rendering…");
    const b = await blob();
    if (!b) return setStatus("The image couldn't be created in this browser.");
    const url = URL.createObjectURL(b);
    const link = document.createElement("a");
    link.href = url; link.download = fileName; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus(`Saved ${fileName}`);
  }
  async function share() {
    const b = await blob();
    if (!b) return setStatus("The image couldn't be created in this browser.");
    const file = new File([b], fileName, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `My ${a.year} in chess` }); setStatus("Shared."); }
      else { await download(); }
    } catch { setStatus(""); }
  }
  const [w, h] = SIZES[format];

  return (
    <div className="share">
      <div className="share-stage">
        <canvas ref={canvas} width={w} height={h} role="img" aria-label={`Preview of the ${KINDS.find((k) => k.k === kind)!.label} image, ${w} by ${h} pixels`} />
      </div>
      <aside className="share-panel box">
        <h3>Make your image</h3>
        <p>Pick a card, pick a size, flex responsibly.</p>
        <fieldset className="share-group">
          <legend>Card</legend>
          <div className="share-opts">
            {KINDS.map((k) => <button key={k.k} aria-pressed={kind === k.k} onClick={() => setKind(k.k)}>{k.label}<span className="share-swatch" style={{ background: k.bg }} /></button>)}
          </div>
        </fieldset>
        <fieldset className="share-group">
          <legend>Size</legend>
          <div className="share-opts">
            {(Object.keys(SIZES) as Format[]).map((f) => <button key={f} aria-pressed={format === f} onClick={() => setFormat(f)}>{FORMAT_LABEL[f]}<small>{SIZES[f].join(" × ")}</small></button>)}
          </div>
        </fieldset>
        <label className="toggle"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />Hide opponent names</label>
        <div style={{ display: "grid", gap: 10 }}>
          <button className="btn" onClick={download}>Download PNG <ArrowIcon direction="down" /></button>
          <button className="btn btn-lime" onClick={share}>Share…</button>
        </div>
        <p className="share-status" role="status">{status}</p>
      </aside>
    </div>
  );
}
