import type { NextRequest } from "next/server";
import { ApiError, fetchArchiveUrls, fetchProfile, yearsFromArchives } from "@/lib/chesscom/client";
import { usernameSchema } from "@/lib/chesscom/schemas";
import { isAllowedFetchSite } from "@/lib/server/guard";

/** GET profile + years with archives. Pass ?archives=0 to skip the archive lookup. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/profile/[username]">) {
  const { username } = await ctx.params;
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) return Response.json({ code: "invalid", message: parsed.error.issues[0].message }, { status: 400 });
  if (!isAllowedFetchSite(req.headers)) return Response.json({ code: "forbidden", message: "This API only serves the 64 app." }, { status: 403 });
  const withArchives = req.nextUrl.searchParams.get("archives") !== "0";
  try {
    const profile = await fetchProfile(parsed.data);
    // A missing archive list means "no games yet". Outages and rate limits must surface as errors,
    // otherwise the player is told they have no games.
    const archives = withArchives
      ? await fetchArchiveUrls(parsed.data).catch((e) => {
          if (e instanceof ApiError && (e.code === "not_found" || e.code === "gone")) return [];
          throw e;
        })
      : [];
    const years = yearsFromArchives(archives);
    return Response.json({ profile, years });
  } catch (e) {
    if (e instanceof ApiError) {
      const status = e.code === "not_found" ? 404 : e.code === "rate_limited" ? 429 : 502;
      return Response.json({ code: e.code, message: e.message }, { status });
    }
    return Response.json({ code: "unavailable", message: "Unexpected error." }, { status: 502 });
  }
}
