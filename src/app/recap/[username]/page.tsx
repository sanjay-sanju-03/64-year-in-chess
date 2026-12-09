import { Suspense } from "react";
import { LoaderScene } from "@/components/floating-pieces";
import { ProfileView } from "@/components/profile-view";

async function Inner({ params }: { params: PageProps<"/recap/[username]">["params"] }) {
  const { username } = await params;
  return <ProfileView username={decodeURIComponent(username)} />;
}

export default function Page(props: PageProps<"/recap/[username]">) {
  return (
    <Suspense fallback={<LoaderScene caption="Finding your board" />}>
      <Inner params={props.params} />
    </Suspense>
  );
}
