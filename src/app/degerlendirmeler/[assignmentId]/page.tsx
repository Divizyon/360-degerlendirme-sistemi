import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Info } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import {
  formatEvaluationDeadline,
  RATER_TYPE_LABELS,
} from "@/features/evaluation/assigned-evaluations";
import { anonymityNotice } from "@/features/period/anonymity-notice";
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
    <div className="mx-auto w-full max-w-3xl space-y-4">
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
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      </MessageCard>
    );
  }

  const view = result.data;
  const readOnlyMessage =
    view.readOnlyReason === "submitted"
      ? "Bu formu gönderdin."
      : view.readOnlyReason === "notCompleted"
        ? "Bu değerlendirme tamamlanmadan kapandı."
        : view.readOnlyReason === "periodClosed"
          ? "Dönem kapandı."
          : null;

  return (
    <Card className="w-full">
      <CardHeader>
        <h1 className="font-heading text-2xl font-semibold">
          {view.rateeName}
        </h1>
        <CardDescription>
          {RATER_TYPE_LABELS[view.raterType]} · {view.periodTitle} · Bitiş:{" "}
          <time dateTime={view.periodEndsAt}>{formatEvaluationDeadline(view.periodEndsAt)}</time>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {/* Anonymity notice per relation: always shown, stays for the whole form (design-rules v4 §1.5, §6). */}
        <p
          role="status"
          className="flex items-start gap-2 text-sm font-medium text-[var(--status-info-fg)]"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{anonymityNotice(view.raterType)}</span>
        </p>

        {view.readOnly && readOnlyMessage && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-sm border bg-muted px-3 py-2 text-sm text-foreground"
          >
            <Info className="size-4 shrink-0" aria-hidden="true" />
            <span>{readOnlyMessage}</span>
          </p>
        )}

        {view.questions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Bu dönem için henüz soru eklenmemiş.
          </p>
        ) : (
          <EvaluationFormClient
            assignmentId={view.assignmentId}
            questions={view.questions}
            initialAnswers={view.initialAnswers}
            readOnly={view.readOnly}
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
