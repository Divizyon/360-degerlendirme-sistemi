import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getIterationCompletion } from "@/features/results/get-overall-completion";
import { buildTimeline, istanbulToday } from "@/features/results/period-milestones";
import { getIterationMilestones } from "@/features/results/period-milestones-data";
import { getQuestionSetLabel } from "@/features/results/question-set-data";
import { TeamOverviewView } from "@/features/results/team-overview-view";

export const metadata: Metadata = {
  title: "Genel Bakış",
};

type OverviewPageProps = {
  searchParams: Promise<{ donem?: string | string[]; sprint?: string | string[] }>;
};

export default function OverviewPage({ searchParams }: OverviewPageProps) {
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
        <OverviewContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function OverviewContent({ searchParams }: OverviewPageProps) {
  const params = await searchParams;
  const requestedPeriodId = Array.isArray(params.donem) ? params.donem[0] : params.donem;
  const requestedSprintId = Array.isArray(params.sprint) ? params.sprint[0] : params.sprint;

  // Same program-team-only loader and rule as /ilerleme (role check + audit inside). 049 (EK 1):
  // `?donem=` is a program period (iteration); only its sprint evaluations are summed, so the cards
  // match Değerlendirme takibi (Efe's decision; sprintless evaluations have their own view there).
  const result = await getIterationCompletion(requestedPeriodId, {
    onlySprintPeriods: true,
    sprintSelect: { requestedId: requestedSprintId },
  });

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  // Efe (21 Ara): the calendar is computed from the program period, its sprints and
  // its non-draft evaluations, so it follows date changes.
  const periodIds = result.data.scope?.periodIds ?? [];
  const [milestones, questionSet] = await Promise.all([
    getIterationMilestones(result.data.scope?.iterationId ?? null, periodIds),
    getQuestionSetLabel(periodIds),
  ]);
  const timeline = buildTimeline(milestones, istanbulToday(new Date()));

  return <TeamOverviewView data={result.data} timeline={timeline} questionSetLabel={questionSet} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
