import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackLink } from "@/components/ui-kit/back-link";


import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import {
  formatEvaluationDeadline,
} from "@/features/evaluation/assigned-evaluations";
import { RELATION_SHORT_LABELS } from "@/features/evaluation/assigned-evaluations-groups";
import {
  FORM_RETURN_PARAM,
  readFormReturnPath,
  resolveFormReturn,
  type FormReturn,
} from "@/features/evaluation/form-return";
import { anonymityNotice } from "@/features/period/anonymity-notice";
import { EvaluationFormHeader } from "@/features/period/evaluation-form-header";
import type { EvaluationFormResult } from "@/features/period/evaluation-form-data";
import { getEvaluationForm } from "@/features/period/get-evaluation-form";
import { getCurrentRole } from "@/lib/auth/guard";

import { EvaluationFormClient } from "./evaluation-form-client";

export const metadata: Metadata = {
  title: "Değerlendirme Formu",
};

type EvaluationFormPageProps = PageProps<"/degerlendirmeler/[assignmentId]">;

export default function EvaluationFormPage({ params, searchParams }: EvaluationFormPageProps) {
  return (
    <div className="w-full max-w-4xl space-y-4">
      {/* The way back depends on the address and the role, so it streams too; the empty box keeps its height. */}
      <Suspense fallback={<div className="min-h-11" />}>
        <FormBackLink searchParams={searchParams} />
      </Suspense>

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
        <EvaluationFormContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** The list the form was opened from (`?geri=`), or the role's own list. */
async function getFormReturn(searchParams: EvaluationFormPageProps["searchParams"]): Promise<FormReturn> {
  // getCurrentRole and the deadline text read the clock; under cacheComponents wait for the real request first
  // (otherwise "Next.js encountered the unstable value new Date()", as on Değerlendirmelerim).
  await connection();
  const returnPath = readFormReturnPath((await searchParams)[FORM_RETURN_PARAM]);
  if (returnPath) return resolveFormReturn(returnPath, null);
  const current = await getCurrentRole();
  return resolveFormReturn(null, current.status === "ok" ? current.role : null);
}

async function FormBackLink({ searchParams }: Pick<EvaluationFormPageProps, "searchParams">) {
  const back = await getFormReturn(searchParams);
  return (
    <BackLink href={back.href}><span>{back.label}</span></BackLink>
  );
}

async function EvaluationFormContent({ params, searchParams }: EvaluationFormPageProps) {
  await connection();
  const { assignmentId } = await params;
  const [result, back]: [EvaluationFormResult, FormReturn] = await Promise.all([
    getEvaluationForm(assignmentId),
    getFormReturn(searchParams),
  ]);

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
    // Efe (23 Ara, form görünümü): the card does not clip, so the Kaydet / Gönder bar can stay at the bottom
    // of the screen while scrolling (sticky does not work inside overflow-hidden).
    <Card className="w-full overflow-visible">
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
            back={back}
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
