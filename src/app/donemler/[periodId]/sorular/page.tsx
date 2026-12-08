import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { getFrameworkPicker } from "@/features/competency-framework/data";
import { FrameworkPicker } from "@/features/competency-framework/framework-picker";
import { getQuestionPageData } from "@/features/period-question/data";
import { QuestionForm } from "@/features/period-question/question-form";
import { QuestionList } from "@/features/period-question/question-list";
import { BankQuestionPicker } from "@/features/question-bank/bank-question-picker";
import { getBankPicker } from "@/features/question-bank/data";
import { QuestionOrderEditor } from "@/features/question-order/question-order-editor";
import { QuestionPreview } from "@/features/question-order/question-preview";
import { findStartProblems } from "@/features/question-order/start-readiness";

export const metadata: Metadata = {
  title: "Dönem soruları",
};

export default function PeriodQuestionsPage({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      {/* Params, session and database are read per request, so with
          cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodQuestionsContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodQuestionsContent({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  const result = await getQuestionPageData(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <p role="alert" className="text-sm text-destructive">
            {result.message}
          </p>
        </CardContent>
      </Card>
    );
  }

  const { period, canEdit, competencies, questions } = result.data;

  return (
    <>
      <h1 className="text-xl font-semibold">{period.title ?? "Değerlendirme dönemi"} · Sorular</h1>

      {canEdit ? (
        competencies.length > 0 ? (
          <QuestionForm periodId={period.id} competencies={competencies} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Soru eklemek için önce yetkinlik tanımlanmalı.
          </p>
        )
      ) : (
        <p className="text-sm text-muted-foreground">
          Dönem taslak olmadığı için soru eklenemez, düzenlenemez ve kaldırılamaz.
        </p>
      )}

      {/* US 1.2.5: copy competency framework criteria into a draft period. */}
      {canEdit && (
        <Suspense
          fallback={
            <p role="status" className="text-sm text-muted-foreground">
              Yetkinlik çerçevesi yükleniyor…
            </p>
          }
        >
          <FrameworkPickerSection periodId={period.id} />
        </Suspense>
      )}

      {/* US 1.2.4 AC3: copy bank questions into a draft period. */}
      {canEdit && (
        <Suspense
          fallback={
            <p role="status" className="text-sm text-muted-foreground">
              Soru havuzu yükleniyor…
            </p>
          }
        >
          <BankPickerSection periodId={period.id} />
        </Suspense>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Dönemin soruları</h2>
        {/* US 1.2.8 AC1: the order can be changed only in a draft period. The
            key resets the editor after the saved order comes back. */}
        {canEdit && (
          <QuestionOrderEditor
            key={questions.map((question) => question.id).join()}
            periodId={period.id}
            questions={questions.map((question) => ({ id: question.id, body: question.body }))}
          />
        )}
        <QuestionList
          periodId={period.id}
          questions={questions}
          competencies={competencies}
          canEdit={canEdit}
        />
      </section>

      {/* US 1.2.8 AC2–AC4: the form as each relation will see it, and what
          blocks the start (only a draft period can still be started). */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Form önizleme</h2>
        <QuestionPreview
          questions={questions}
          problems={period.status === "draft" ? findStartProblems(questions) : []}
        />
      </section>
    </>
  );
}

async function BankPickerSection({ periodId }: { periodId: string }) {
  const result = await getBankPicker(periodId);
  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {result.message}
      </p>
    );
  }
  return <BankQuestionPicker periodId={periodId} picker={result.data} />;
}

async function FrameworkPickerSection({ periodId }: { periodId: string }) {
  const result = await getFrameworkPicker(periodId);
  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {result.message}
      </p>
    );
  }
  return <FrameworkPicker periodId={periodId} picker={result.data} />;
}
