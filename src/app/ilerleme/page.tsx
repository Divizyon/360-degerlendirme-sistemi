import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { parseCompletionViewMode } from "@/features/results/completion-view-tabs";
import { getIterationCompletion } from "@/features/results/get-overall-completion";
import { getStandaloneCompletion } from "@/features/results/get-standalone-completion";
import { OverallCompletionView } from "@/features/results/overall-completion-view";
import { StandaloneCompletionView } from "@/features/results/standalone-completion-view";

export const metadata: Metadata = {
  title: "Değerlendirme Takibi",
};

type ProgressPageProps = {
  searchParams: Promise<{
    donem?: string | string[];
    sprint?: string | string[];
    gorunum?: string | string[];
    degerlendirme?: string | string[];
  }>;
};

export default function ProgressPage({ searchParams }: ProgressPageProps) {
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
        <ProgressContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProgressContent({ searchParams }: ProgressPageProps) {
  const params = await searchParams;
  const viewMode = parseCompletionViewMode(params.gorunum);
  const requestedPeriodId = Array.isArray(params.donem)
    ? params.donem[0]
    : params.donem;
  const requestedSprintId = Array.isArray(params.sprint) ? params.sprint[0] : params.sprint;
  const requestedDetailId = Array.isArray(params.degerlendirme)
    ? params.degerlendirme[0]
    : params.degerlendirme;

  if (viewMode === "bagimsiz") {
    const result = await getStandaloneCompletion(requestedPeriodId, requestedDetailId);

    if (!result.ok) {
      return (
        <MessageCard>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </MessageCard>
      );
    }

    return (
      <StandaloneCompletionView
        data={result.data}
      />
    );
  }

  // 049 (EK 1): `?donem=` is a program period (iteration); only the chosen sprint's
  // evaluations are summed here (`?sprint=`), with only its own teams.
  const result = await getIterationCompletion(requestedPeriodId, {
    onlySprintPeriods: true,
    sprintSelect: { requestedId: requestedSprintId },
  });

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  return (
    <OverallCompletionView
      data={result.data}
    />
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
