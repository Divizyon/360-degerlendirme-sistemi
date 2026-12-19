import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { saveWeightsAction } from "@/features/evaluation-weights/actions";
import { getWeightsPageData } from "@/features/evaluation-weights/data";
import { WeightsForm } from "@/features/evaluation-weights/weights-form";
import { PageHeader } from "@/features/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Puan ağırlıkları",
};

export default function PeriodWeightsPage({ params }: { params: Promise<{ periodId: string }> }) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      {/* Params, session and database are read per request, so with
          cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodWeightsContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodWeightsContent({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  const result = await getWeightsPageData(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </CardContent>
      </Card>
    );
  }

  const { period, saved, editable, lockedMessage, saveRecalculates, inventoryOptions } = result.data;

  return (
    <>
      <PageHeader title={`${period.title ?? "Değerlendirme dönemi"} · Puan ağırlıkları`} />
      {/* The bound action still checks session, permission and the publishing lock on the server. */}
      <WeightsForm
        saved={saved}
        editable={editable}
        lockedMessage={lockedMessage}
        saveRecalculates={saveRecalculates}
        inventoryOptions={inventoryOptions}
        onSave={saveWeightsAction.bind(null, period.id)}
      />
    </>
  );
}
