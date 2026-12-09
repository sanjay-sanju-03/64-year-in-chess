import type { NextRequest } from "next/server";
import { ApiError, fetchArchiveUrls, fetchProfile, yearsFromArchives } from "@/lib/chesscom/client";
import { usernameSchema } from "@/lib/chesscom/schemas";

/** GET profile + years with archives. Pass ?archives=0 to skip the archive lookup. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/profile/[username]">) {
  const { username } = await ctx.params;
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) return Response.json({ code: "invalid", message: parsed.error.issues[0].message }, { status: 400 });
  const withArchives = req.nextUrl.searchParams.get("archives") !== "0";
  try {
    const profile = await fetchProfile(parsed.data);
    const years = withArchives ? yearsFromArchives(await fetchArchiveUrls(parsed.data).catch(() => [])) : [];
    return Response.json({ profile, years });
  } catch (e) {
    if (e instanceof ApiError) {
      const status = e.code === "not_found" ? 404 : e.code === "rate_limited" ? 429 : 502;
      return Response.json({ code: e.code, message: e.message }, { status });
    }
    return Response.json({ code: "unavailable", message: "Unexpected error." }, { status: 502 });
  }
}
