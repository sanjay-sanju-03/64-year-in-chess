import Link from "next/link";
import { yearSchema } from "@/lib/chesscom/schemas";
import { Recap } from "./recap";
import { StatusScreen } from "./ui";
/** Validates the raw URL segments before starting a recap, so /recap/x/abc never shows "NaN". */
export function RecapYear({ username, year }: { username: string; year: string }) {
  const y = yearSchema.safeParse(year);
  if (!y.success)
    return (
      <StatusScreen icon="?" tone="calm" kicker="Off the board" title="That year isn't available."
        body="Years are four digits, like 2024. Pick one of the years listed on the profile page.">
        <Link className="btn" href={`/recap/${encodeURIComponent(username)}`}>Pick a year</Link>
      </StatusScreen>
    );
  return <Recap username={username} year={y.data} />;
}
