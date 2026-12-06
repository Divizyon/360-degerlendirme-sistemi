import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { AssignedEvaluationsList } from "@/features/evaluation/assigned-evaluations-list";
import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";

export const metadata: Metadata = {
  title: "Değerlendirme Görevlerim",
};

export default function AssignedEvaluationsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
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
        <AssignedEvaluationsContent />
      </Suspense>
    </div>
  );
}

async function AssignedEvaluationsContent() {
  const result = await getAssignedEvaluations();

  if (!result.ok) {
    return (
      <MessageCard>
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      </MessageCard>
    );
  }

  return <AssignedEvaluationsList summary={result.data} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
