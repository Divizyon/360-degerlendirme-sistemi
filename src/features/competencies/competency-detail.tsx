// Competency detail (Efe, 21 Ara): its details and the bank questions that
// measure it, each linked to the question bank. Server component.
import Link from "next/link";
import { ArrowLeft, CircleHelp, Pencil } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui-kit/page-header";
import {
  bankFilterQuery,
  bankQuestionEditPath,
  EMPTY_BANK_FILTER,
  QUESTION_BANK_PATH,
  QUESTION_TYPE_LABELS,
} from "@/features/question-bank/schemas";

import type { CompetencyDetail as CompetencyDetailData } from "./competencies";
import { ActiveToggleButton, DeleteCompetencyButton } from "./competency-actions";
import { competencyEditPath, COMPETENCIES_PATH } from "./paths";
import { COMPETENCY_TYPE_LABELS } from "./schemas";

function questionTypeLabel(type: string): string {
  return (QUESTION_TYPE_LABELS as Record<string, string>)[type] ?? type;
}

/** The question bank filtered to this competency (its chips use the same address). */
export function competencyBankHref(competencyId: string): string {
  return `${QUESTION_BANK_PATH}${bankFilterQuery({ ...EMPTY_BANK_FILTER, competencyId })}`;
}

export function CompetencyDetail({ detail }: { detail: CompetencyDetailData }) {
  const { competency, questions, canEdit, canDelete = false, canDeleteQuestions = false } = detail;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={COMPETENCIES_PATH}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Yetkinliklere dön
      </Link>

      <PageHeader
        title={competency.name}
        description={competency.description || undefined}
        actions={
          canEdit || canDelete ? (
            <>
              {canEdit && <ActiveToggleButton competency={competency} isActive={competency.isActive} />}
              {canDelete && (
                <DeleteCompetencyButton
                  competency={competency}
                  canDeleteQuestions={canDeleteQuestions}
                  canEdit={canEdit}
                  returnToList
                />
              )}
              {canEdit && (
                <Link href={competencyEditPath(competency.id)} className={buttonVariants({ variant: "outline" })}>
                  <Pencil aria-hidden="true" />
                  Düzenle
                </Link>
              )}
            </>
          ) : undefined
        }
      />

      <Card>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-4">
            <div className="flex flex-col gap-1">
              <dt className="text-[var(--text-secondary)]">Kod</dt>
              <dd className="font-medium tabular-nums">{competency.code}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-[var(--text-secondary)]">Tür</dt>
              <dd className="font-medium">{COMPETENCY_TYPE_LABELS[competency.type]}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-[var(--text-secondary)]">Bağlı soru</dt>
              <dd className="font-medium tabular-nums">{competency.questionCount}</dd>
            </div>
            <div className="flex flex-col items-start gap-1">
              <dt className="text-[var(--text-secondary)]">Durum</dt>
              <dd>
                <Badge variant={competency.isActive ? "success" : "neutral"}>
                  {competency.isActive ? "Aktif" : "Pasif"}
                </Badge>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle as="h2">Bağlı sorular</CardTitle>
          {questions.length > 0 && (
            <Link href={competencyBankHref(competency.id)} className="text-sm font-semibold">
              Soru havuzunda gör
            </Link>
          )}
        </CardHeader>
        <CardContent>
          {questions.length === 0 ? (
            <EmptyState
              icon={<CircleHelp />}
              title="Bu yetkinliğe bağlı soru yok"
              description="Soru havuzunda yeni soru eklerken bu yetkinliği seçebilirsiniz."
            />
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-default)]">
              {questions.map((question) => (
                <li key={question.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">{question.body}</span>
                  <Badge>{questionTypeLabel(question.questionType)}</Badge>
                  <Link href={bankQuestionEditPath(question.id)} className="text-sm font-semibold">
                    Soruyu aç
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
