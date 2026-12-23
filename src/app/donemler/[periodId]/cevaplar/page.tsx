import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/ui-kit/back-link";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { getInventoryAnswers } from "@/features/period/inventory-answers-data";
import { InventoryAnswersView } from "@/features/period/inventory-answers-view";
import { PERIOD_LIST_PATH } from "@/features/period/period-list-filters";

export const metadata: Metadata = {
  title: "Envanter cevapları",
};

export default function InventoryAnswersPage({
  params,
}: PageProps<"/donemler/[periodId]/cevaplar">) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      {/* Params, session and database are read per request, so with
          cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <InventoryAnswersContent params={params} />
      </Suspense>
    </div>
  );
}

async function InventoryAnswersContent({ params }: { params: Promise<{ periodId: string }> }) {
  await redirectDirector();
  const { periodId } = await params;
  const result = await getInventoryAnswers(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
          <BackLink href={PERIOD_LIST_PATH}>Dönemlere dön</BackLink>
        </CardContent>
      </Card>
    );
  }

  return <InventoryAnswersView {...result.data} />;
}
