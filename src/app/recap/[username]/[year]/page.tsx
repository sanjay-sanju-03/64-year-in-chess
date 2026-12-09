import { Suspense } from "react";
import { Recap } from "@/components/recap";

async function Inner({ params }: { params: PageProps<"/recap/[username]/[year]">["params"] }) {
  const { username, year } = await params;
  return <Recap username={decodeURIComponent(username)} year={Number(year)} />;
}

export default function Page(props: PageProps<"/recap/[username]/[year]">) {
  return (
    <Suspense fallback={<main className="flex-1 p-8 text-muted">Loading…</main>}>
      <Inner params={props.params} />
    </Suspense>
  );
}
