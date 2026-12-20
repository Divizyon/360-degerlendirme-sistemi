import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getIterationCompletion } from "@/features/results/get-overall-completion";
import { buildTimeline, istanbulToday } from "@/features/results/period-milestones";
import { getPeriodMilestones } from "@/features/results/period-milestones-data";
import { TeamOverviewView } from "@/features/results/team-overview-view";

export const metadata: Metadata = {
  title: "Genel Bakış",
};

type OverviewPageProps = {
  searchParams: Promise<{ donem?: string | string[] }>;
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

  // Same program-team-only loader as /ilerleme (role check + audit inside). 049 (EK 1):
  // `?donem=` is a program period (iteration); its evaluations are summed.
  const result = await getIterationCompletion(requestedPeriodId);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  // Efe rev42: the calendar reads a local-only table; without it the list is empty and no card shows.
  // 049: the calendar is one evaluation's (the open one ending first, else the latest).
  const milestones = await getPeriodMilestones(result.data.scope?.primaryPeriodId ?? null);
  const timeline = buildTimeline(milestones, istanbulToday(new Date()));

  return <TeamOverviewView data={result.data} timeline={timeline} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
