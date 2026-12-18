import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";


import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import {
  formatEvaluationDeadline,
} from "@/features/evaluation/assigned-evaluations";
import { RELATION_SHORT_LABELS } from "@/features/evaluation/assigned-evaluations-groups";
import { anonymityNotice } from "@/features/period/anonymity-notice";
import { EvaluationFormHeader } from "@/features/period/evaluation-form-header";
import type { EvaluationFormResult } from "@/features/period/evaluation-form-data";
import { getEvaluationForm } from "@/features/period/get-evaluation-form";

import { EvaluationFormClient } from "./evaluation-form-client";

export const metadata: Metadata = {
  title: "Değerlendirme Formu",
};

export default function EvaluationFormPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  return (
    <div className="w-full max-w-3xl space-y-4">
      <Link
        href="/degerlendirmelerim"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Değerlendirme görevlerime dön</span>
      </Link>

      {/* Per-request params + session + DB read streams inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <EvaluationFormContent params={params} />
      </Suspense>
    </div>
  );
}

async function EvaluationFormContent({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;
  const result: EvaluationFormResult = await getEvaluationForm(assignmentId);

  if (!result.ok && "notFound" in result) {
    notFound();
  }

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  const view = result.data;
  const readOnlyMessage =
    view.readOnlyReason === "submitted"
      ? "Bu değerlendirme gönderildi, değiştirilemez."
      : view.readOnlyReason === "notCompleted"
        ? "Bu değerlendirme tamamlanmadan kapandı."
        : view.readOnlyReason === "periodClosed"
          ? "Dönem kapandı."
          : null;

  // Prototip `openTask` düzeni: etiket + değerlendirilen kartı, notlar, soru kartları, alt çubuk.
  const header = {
    relationLabel: RELATION_SHORT_LABELS[view.raterType],
    raterType: view.raterType,
    rateeName: view.rateeName,
    periodTitle: view.periodTitle,
    deadlineLabel: formatEvaluationDeadline(view.periodEndsAt),
    deadlineIso: view.periodEndsAt,
  };
  const notices = (
    <>
      {/* Anonymity notice per relation: always shown, stays for the whole form (design-rules v4 §1.5, §6). */}
      <StatusMessage variant="info" className="font-medium">
        {anonymityNotice(view.raterType)}
      </StatusMessage>

      {view.readOnly && readOnlyMessage && (
        <StatusMessage variant={view.readOnlyReason === "submitted" ? "success" : "info"} appearance="box">
          {readOnlyMessage}
        </StatusMessage>
      )}
    </>
  );

  return (
    <Card className="w-full">
      <CardContent className="flex flex-col gap-6">
        {view.questions.length === 0 ? (
          <>
            <EvaluationFormHeader {...header} answered={0} total={0} />
            {notices}
            <p className="text-sm text-muted-foreground">
              Bu dönem için henüz soru eklenmemiş.
            </p>
          </>
        ) : (
          <EvaluationFormClient
            assignmentId={view.assignmentId}
            questions={view.questions}
            initialAnswers={view.initialAnswers}
            readOnly={view.readOnly}
            header={header}
            notices={notices}
          />
        )}
      </CardContent>
    </Card>
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
