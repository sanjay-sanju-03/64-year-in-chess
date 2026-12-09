import { collectYear } from "@/lib/chesscom/client";
import { usernameSchema, yearSchema } from "@/lib/chesscom/schemas";

export const maxDuration = 300;

/** Streams newline-delimited JSON progress events as each month is really fetched. */
export async function GET(_req: Request, ctx: RouteContext<"/api/collect/[username]/[year]">) {
  const { username, year } = await ctx.params;
  const u = usernameSchema.safeParse(username);
  const y = yearSchema.safeParse(year);
  if (!u.success || !y.success) return Response.json({ code: "invalid", message: "Invalid username or year." }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      for await (const ev of collectYear(u.data, y.data)) controller.enqueue(enc.encode(JSON.stringify(ev) + "\n"));
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
