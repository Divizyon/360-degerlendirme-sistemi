import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import {
  parseParticipantDetailParams,
  type ParticipantDetailSearchParams,
} from "@/features/participants/participant-results";
import { getParticipantSprintResultsData } from "@/features/participants/participant-results-data";
import { ParticipantResultsView } from "@/features/participants/participant-results-view";
import { getParticipantInventoryProgressData } from "@/features/results/my-inventory-progress-data";

export const metadata: Metadata = {
  title: "Katılımcı sonuçları",
};

type ParticipantDetailPageProps = {
  params: Promise<{ participantId: string }>;
  searchParams: Promise<ParticipantDetailSearchParams>;
};

export default function ParticipantDetailPage({
  params,
  searchParams,
}: ParticipantDetailPageProps) {
  return (
    <div className="w-full">
      {/* Per-request session and database queries stream inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <ParticipantDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ParticipantDetailContent({
  params,
  searchParams,
}: ParticipantDetailPageProps) {
  const [{ participantId }, rawQuery] = await Promise.all([params, searchParams]);
  const parsedParams = parseParticipantDetailParams(rawQuery);

  const [sprintResult, inventoryResult] = await Promise.all([
    getParticipantSprintResultsData(participantId, parsedParams),
    parsedParams.viewTab === "bagimsiz"
      ? getParticipantInventoryProgressData(participantId, parsedParams.inventoryGroup)
      : Promise.resolve(null),
  ]);

  if (!sprintResult.ok) {
    if (sprintResult.notFound) notFound();
    return (
      <MessageCard>
        <StatusMessage variant="error">{sprintResult.message}</StatusMessage>
      </MessageCard>
    );
  }

  return (
    <ParticipantResultsView
      data={sprintResult.data}
      params={parsedParams}
      inventoryData={inventoryResult && inventoryResult.ok ? inventoryResult.data : null}
      inventoryError={inventoryResult && !inventoryResult.ok ? inventoryResult.message : null}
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
