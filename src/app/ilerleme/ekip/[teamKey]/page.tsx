import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getIterationCompletion } from "@/features/results/get-overall-completion";
import { findParticipationTeam } from "@/features/results/team-progress";
import { TeamProgressView } from "@/features/results/team-progress-view";

export const metadata: Metadata = {
  title: "Değerlendirme takibi: ekip",
};

type TeamProgressPageProps = {
  params: Promise<{ teamKey: string }>;
  searchParams: Promise<{ donem?: string | string[] }>;
};

// Efe (21 Ara): one team's participant table, opened from the team rows of /ilerleme.
export default function TeamProgressPage({ params, searchParams }: TeamProgressPageProps) {
  return (
    <div className="w-full">
      {/* Per-request data (session + database) streams inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <TeamProgressContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TeamProgressContent({ params, searchParams }: TeamProgressPageProps) {
  const [{ teamKey }, query] = await Promise.all([params, searchParams]);
  const requestedPeriodId = Array.isArray(query.donem) ? query.donem[0] : query.donem;

  // Same program-team-only loader as /ilerleme (role check + audit inside).
  // 049 (EK 1): `?donem=` is a program period (iteration); its evaluations are summed.
  const result = await getIterationCompletion(requestedPeriodId, { onlySprintPeriods: true });
  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  if (!findParticipationTeam(result.data, teamKey)) notFound();

  return <TeamProgressView data={result.data} teamKey={teamKey} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
