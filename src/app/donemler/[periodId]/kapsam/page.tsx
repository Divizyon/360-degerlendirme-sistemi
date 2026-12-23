import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { addPeriodParticipantAction, removePeriodParticipantAction } from "@/features/period-scope/actions";
import { getPeriodScopePageData } from "@/features/period-scope/data";
import { PeriodScopeView } from "@/features/period-scope/period-scope-view";
import { PERIOD_SCOPE_MESSAGES } from "@/features/period-scope/rules";

export const metadata: Metadata = {
  title: "Dönem kapsamı",
};

export default function PeriodScopePage({ params }: { params: Promise<{ periodId: string }> }) {
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Params, session and database are read per request, so with
          cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodScopeContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodScopeContent({ params }: { params: Promise<{ periodId: string }> }) {
  await redirectDirector();
  const { periodId } = await params;
  const result = await getPeriodScopePageData(periodId);

  if (!result.ok) {
    if (result.message === PERIOD_SCOPE_MESSAGES.periodNotFound) notFound();
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  // The bound-free actions still check session, permission and the open-period rule on the server.
  return (
    <PeriodScopeView data={result.data} onAdd={addPeriodParticipantAction} onRemove={removePeriodParticipantAction} />
  );
}
