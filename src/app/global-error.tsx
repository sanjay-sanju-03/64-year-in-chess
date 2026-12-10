"use client";
import "./globals.css";
import Link from "next/link";
import { useEffect } from "react";
import { StatusScreen } from "@/components/ui";

/** Last-resort boundary for errors in the root layout. It renders its own document. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <html lang="en">
      <body>
        <StatusScreen icon="!" kicker="Unexpected move" title="Something knocked the pieces over."
          body="The page couldn't load. Try again, or head back to the start.">
          <button className="btn" onClick={() => retry()}>Try again</button>
          <Link className="btn btn-cream" href="/">Back to the start</Link>
        </StatusScreen>
      </body>
    </html>
  );
}
