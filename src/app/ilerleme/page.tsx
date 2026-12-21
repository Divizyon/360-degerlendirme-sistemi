import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import {
  CompletionViewTabs,
  parseCompletionViewMode,
} from "@/features/results/completion-view-tabs";
import { getIterationCompletion } from "@/features/results/get-overall-completion";
import { getStandaloneCompletion } from "@/features/results/get-standalone-completion";
import { OverallCompletionView } from "@/features/results/overall-completion-view";
import { StandaloneCompletionView } from "@/features/results/standalone-completion-view";

export const metadata: Metadata = {
  title: "Değerlendirme İlerlemesi",
};

type ProgressPageProps = {
  searchParams: Promise<{
    donem?: string | string[];
    gorunum?: string | string[];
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
  const viewTabs = <CompletionViewTabs activeView={viewMode} />;
  const requestedPeriodId = Array.isArray(params.donem)
    ? params.donem[0]
    : params.donem;

  if (viewMode === "bagimsiz") {
    const result = await getStandaloneCompletion(requestedPeriodId);

    if (!result.ok) {
      return (
        <MessageCard>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </MessageCard>
      );
    }

    return <StandaloneCompletionView data={result.data} viewTabs={viewTabs} />;
  }

  // 049 (EK 1): `?donem=` is a program period (iteration); its evaluations are summed.
  const result = await getIterationCompletion(requestedPeriodId);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  return <OverallCompletionView data={result.data} viewTabs={viewTabs} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
