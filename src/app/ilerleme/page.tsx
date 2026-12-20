import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getIterationCompletion } from "@/features/results/get-overall-completion";
import { OverallCompletionView } from "@/features/results/overall-completion-view";

export const metadata: Metadata = {
  title: "Değerlendirme İlerlemesi",
};

type ProgressPageProps = {
  searchParams: Promise<{ donem?: string | string[] }>;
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
  const requestedPeriodId = Array.isArray(params.donem)
    ? params.donem[0]
    : params.donem;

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

  return <OverallCompletionView data={result.data} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
