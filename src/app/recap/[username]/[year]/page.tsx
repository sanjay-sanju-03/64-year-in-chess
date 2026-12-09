import { Suspense } from "react";
import { LoaderScene } from "@/components/floating-pieces";
import { Recap } from "@/components/recap";

async function Inner({ params }: { params: PageProps<"/recap/[username]/[year]">["params"] }) {
  const { username, year } = await params;
  return <Recap username={decodeURIComponent(username)} year={Number(year)} />;
}

export default function Page(props: PageProps<"/recap/[username]/[year]">) {
  return (
    <Suspense fallback={<LoaderScene caption="Finding your board" />}>
      <Inner params={props.params} />
    </Suspense>
  );
}
