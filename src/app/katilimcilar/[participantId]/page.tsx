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
  const result = await getParticipantSprintResultsData(participantId, parsedParams);

  if (!result.ok) {
    if (result.notFound) notFound();
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  return <ParticipantResultsView data={result.data} params={parsedParams} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
