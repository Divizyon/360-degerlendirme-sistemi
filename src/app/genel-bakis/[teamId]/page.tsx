import { redirect } from "next/navigation";
import { Suspense } from "react";

type OldTeamDetailPageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sekme?: string | string[] }>;
};

// Efe (21 Ara): the team detail moved to /ilerleme/ekip/<ekip>; old links keep their period and tab.
export default function OldTeamDetailPage(props: OldTeamDetailPageProps) {
  return (
    // Params are request data under cacheComponents, so the redirect runs inside Suspense.
    <Suspense fallback={null}>
      <RedirectToTeamDetail {...props} />
    </Suspense>
  );
}

async function RedirectToTeamDetail({ params, searchParams }: OldTeamDetailPageProps): Promise<never> {
  const [{ teamId }, query] = await Promise.all([params, searchParams]);
  const next = new URLSearchParams();
  for (const key of ["donem", "sekme"] as const) {
    const value = Array.isArray(query[key]) ? query[key][0] : query[key];
    if (value) next.set(key, value);
  }
  const search = next.toString();
  redirect(`/ilerleme/ekip/${encodeURIComponent(teamId)}${search ? `?${search}` : ""}`);
}
