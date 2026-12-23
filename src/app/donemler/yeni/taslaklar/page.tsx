import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { DRAFTS_PAGE_TITLE } from "@/features/period/evaluation-drafts";
import { listEvaluationDrafts } from "@/features/period/evaluation-drafts-data";
import { EvaluationDraftsView } from "@/features/period/evaluation-drafts-view";

export const metadata: Metadata = {
  title: DRAFTS_PAGE_TITLE,
};

// Efe (21 Ara): the half-finished "Değerlendirme oluştur" flows, shared by the program team.
export default function EvaluationDraftsPage() {
  return (
    <div>
      {/* The session and database are read per request, so with cacheComponents
          the content streams in behind a Suspense boundary. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <EvaluationDraftsContent />
      </Suspense>
    </div>
  );
}

async function EvaluationDraftsContent() {
  await redirectDirector();
  // The permission check (periods:create, program team) runs inside, before any read.
  const result = await listEvaluationDrafts();
  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }
  return <EvaluationDraftsView drafts={result.data} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="mx-auto w-full max-w-4xl">
      <CardHeader>
        <CardTitle as="h1">{DRAFTS_PAGE_TITLE}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
