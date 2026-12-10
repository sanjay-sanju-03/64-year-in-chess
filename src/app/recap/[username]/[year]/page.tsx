import { Suspense } from "react";
import { LoaderScene } from "@/components/floating-pieces";
import { RecapYear } from "@/components/recap-year";
async function Inner({ params }: { params: PageProps<"/recap/[username]/[year]">["params"] }) {
  const { username, year } = await params;
  return <RecapYear username={decodeURIComponent(username)} year={year} />;
}
export default function Page(props: PageProps<"/recap/[username]/[year]">) {
  return (
    <Suspense fallback={<LoaderScene caption="Finding your board" />}>
      <Inner params={props.params} />
    </Suspense>
  );
}
