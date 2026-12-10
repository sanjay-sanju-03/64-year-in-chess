"use client";
import Link from "next/link";
import { useEffect } from "react";
import { StatusScreen } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <StatusScreen icon="!" kicker="Unexpected move" title="Something knocked the pieces over."
      body="An error interrupted this page. Try again, or head back to the start.">
      <button className="btn" onClick={() => retry()}>Try again</button>
      <Link className="btn btn-cream" href="/">Back to the start</Link>
    </StatusScreen>
  );
}
