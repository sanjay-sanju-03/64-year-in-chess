import { Suspense } from "react";
import { ProfileView } from "@/components/profile-view";

async function Inner({ params }: { params: PageProps<"/recap/[username]">["params"] }) {
  const { username } = await params;
  return <ProfileView username={decodeURIComponent(username)} />;
}

export default function Page(props: PageProps<"/recap/[username]">) {
  return (
    <Suspense fallback={<main className="flex-1 p-8 text-muted">Loading…</main>}>
      <Inner params={props.params} />
    </Suspense>
  );
}
