import { collectYear } from "@/lib/chesscom/client";
import { collectKey, isCollecting, subscribe } from "@/lib/chesscom/collect-hub";
import { usernameSchema, yearSchema } from "@/lib/chesscom/schemas";
import { clientIp, COLLECT_START_LIMIT, isAllowedFetchSite, SlidingWindowLimiter } from "@/lib/server/guard";

export const maxDuration = 300;

const starts = new SlidingWindowLimiter(COLLECT_START_LIMIT.perWindow, COLLECT_START_LIMIT.windowMs);

/** Streams newline-delimited JSON progress events as each month is really fetched. */
export async function GET(req: Request, ctx: RouteContext<"/api/collect/[username]/[year]">) {
  const { username, year } = await ctx.params;
  const u = usernameSchema.safeParse(username);
  const y = yearSchema.safeParse(year);
  if (!u.success || !y.success) return Response.json({ code: "invalid", message: "Invalid username or year." }, { status: 400 });
  if (!isAllowedFetchSite(req.headers)) return Response.json({ code: "forbidden", message: "This API only serves the 64 app." }, { status: 403 });

  const key = collectKey(u.data, y.data);
  if (!isCollecting(key)) {
    const r = starts.take(clientIp(req.headers));
    if (!r.ok)
      return Response.json(
        { code: "too_many_requests", message: `You've started a lot of recaps. Try again in ${Math.ceil(r.retryAfterSec / 60)} min.` },
        { status: 429, headers: { "Retry-After": String(r.retryAfterSec) } },
      );
  }

  // Stop work when the browser goes away: either the request aborts or the stream is cancelled.
  const cancel = new AbortController();
  const signal = AbortSignal.any([req.signal, cancel.signal]);
  const events = subscribe(key, (s) => collectYear(u.data, y.data, { signal: s }), signal);
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(enc.encode(JSON.stringify(value) + "\n"));
    },
    cancel() {
      cancel.abort();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
