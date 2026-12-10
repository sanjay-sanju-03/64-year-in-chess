import Link from "next/link";
import { StatusScreen } from "@/components/ui";

export default function NotFound() {
  return (
    <StatusScreen icon="?" tone="calm" kicker="404 · Empty square" title="This square is empty."
      body="The page you were looking for moved or never existed. Even grandmasters miscalculate sometimes.">
      <Link className="btn" href="/">Back to the board</Link>
    </StatusScreen>
  );
}
