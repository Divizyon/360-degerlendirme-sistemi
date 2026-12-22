// The bank list with its filters (US 1.2.4 AC2). Only active questions (Efe, 21 Ara: no archive view).
import { Plus, Upload } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Donut } from "@/components/ui-kit/donut";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";

import { QuestionBankTable } from "./question-bank-table";
import type { QuestionBankPage } from "./question-bank";
import { NEW_BANK_QUESTION_PATH } from "./schemas";
import {
  buildCompetencyColorMap,
  buildCompetencyDistribution,
  buildQuestionTypeDistribution,
  type QuestionBankStats,
} from "./summary";

export function QuestionBankList({
  page,
  stats = null,
  canImport = false,
  canCreate = false,
  canDelete = false,
  competenciesAction = null,
  tabs = null,
}: {
  page: QuestionBankPage;
  stats?: QuestionBankStats | null;
  canImport?: boolean;
  /** Shows "+ Yeni soru"; the new question page and its action check access themselves. */
  canCreate?: boolean;
  /** Shows "Sil" on the questions; the delete action checks access itself. */
  canDelete?: boolean;
  /** "Yetkinlikler" dialog button rendered at the top-right next to import/create. */
  competenciesAction?: React.ReactNode;
  /** "Değerlendirme soruları | Envanter soruları" tabs, under the page header. */
  tabs?: React.ReactNode;
}) {
  const { filter, competencies, questions } = page;

  // null: usage could not be read, so it is shown as "—" (not 0).
  const usageByQuestionId = stats?.usageByQuestionId ?? null;

  const competencyColors = buildCompetencyColorMap(competencies, questions);
  const competencyDist = buildCompetencyDistribution(questions, competencyColors);
  const typeDist = buildQuestionTypeDistribution(questions);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Soru havuzu"
        description="Havuzdaki sorular yeni dönemlere eklenebilir. Bir soruyu düzenlemek ya da arşivlemek geçmiş dönemleri değiştirmez."
        actions={
          <>
            {competenciesAction}
            {canImport && (
              <Link href="/sorular/yukle" className={buttonVariants({ variant: "outline" })}>
                <Upload aria-hidden="true" className="size-4" />
                Toplu soru yükle
              </Link>
            )}
            {canCreate && (
              <Link href={NEW_BANK_QUESTION_PATH} className={buttonVariants()}>
                <Plus aria-hidden="true" className="size-4" />
                Yeni soru
              </Link>
            )}
          </>
        }
      />

      {tabs}

      {questions.length > 0 && (
        // Efe (21 Ara): the "Dikkat · Havuz dengesi önerileri" card was removed; the two cards share the row.
        <div data-bank-summary="" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Card 1: total questions with the competency donut. Efe (21 Ara, "orantıla"): same header and
              padding as "Soru türleri", no inner heading; "büyült": a large donut that fills the card height,
              a narrow legend next to it (count close to the name). Narrow screens: donut on top, legend below. */}
          {/* Efe (21 Ara, "yazıyı yukarı taşı"): Card already pads the top (--card-spacing), so the content
              adds none on top (pt-0); both summary cards use the same, so their titles stay aligned. */}
          <Card>
            <CardContent data-bank-summary-card="" className="flex flex-1 flex-col gap-2 px-5 pt-0 pb-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Toplam soru</h2>
                <p className="text-xs text-[var(--text-secondary)]">Havuzdaki aktif sorular, yetkinliğe göre</p>
              </div>
              <div
                data-bank-competency-chart=""
                className="flex flex-1 flex-col items-center justify-center gap-5 sm:flex-row sm:gap-6"
              >
                <Donut
                  segments={competencyDist.map((c) => ({
                    label: c.name,
                    value: c.count,
                    color: c.colorVar,
                  }))}
                  size={200}
                  strokeWidth={24}
                  label="Yetkinlik dağılımı"
                >
                  <div>
                    <div className="font-heading text-4xl leading-none font-semibold text-[var(--text-primary)] tabular-nums">
                      {questions.length}
                    </div>
                    <div className="mt-1 text-sm text-[var(--text-secondary)]">soru</div>
                  </div>
                </Donut>
                <ul
                  aria-label="Yetkinlik dağılımı"
                  className="flex max-h-52 w-full max-w-48 min-w-0 flex-col gap-2 overflow-y-auto"
                >
                  {competencyDist.map((item) => (
                    <li key={item.name} className="flex items-center gap-2 text-xs">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: item.colorVar }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{item.name}</span>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">{item.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Question types (always 3 core bars) */}
          <Card>
            <CardContent data-bank-summary-card="" className="flex flex-col gap-3 px-5 pt-0 pb-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Soru türleri</h2>
                <p className="text-xs text-[var(--text-secondary)]">Havuzdaki aktif soruların türü</p>
              </div>
              <div className="flex flex-col gap-3.5">
                {typeDist.map((item) => (
                  <div key={item.type} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <MeterBar percent={item.percent} color={item.colorVar} size="lg" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <QuestionBankTable
        filter={filter}
        competencies={competencies}
        questions={questions}
        competencyColors={competencyColors}
        usageByQuestionId={usageByQuestionId}
        canDelete={canDelete}
      />
    </div>
  );
}
