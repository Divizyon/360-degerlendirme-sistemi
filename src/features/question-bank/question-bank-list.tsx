// The bank list with its filters (US 1.2.4 AC2) and the archive view (AC4).
import { AlertCircle, CheckCircle2, Eye, Plus, Upload } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Donut } from "@/components/ui-kit/donut";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";

import { QuestionBankTable } from "./question-bank-table";
import type { QuestionBankPage } from "./question-bank";
import { isFiltered as hasFilter, NEW_BANK_QUESTION_PATH } from "./schemas";
import {
  buildCompetencyColorMap,
  buildCompetencyDistribution,
  buildQuestionTypeDistribution,
  findLowCompetencies,
  findMostUsedQuestion,
  type QuestionBankStats,
} from "./summary";

export function QuestionBankList({
  page,
  stats = null,
  canImport = false,
  canCreate = false,
  extraActions,
}: {
  page: QuestionBankPage;
  stats?: QuestionBankStats | null;
  canImport?: boolean;
  /** Shows "+ Yeni soru"; the new question page and its action check access themselves. */
  canCreate?: boolean;
  /** Optional extra buttons rendered in the header actions before import/create. */
  extraActions?: React.ReactNode;
}) {
  const { filter, competencies, questions } = page;
  const isFiltered = hasFilter(filter);
  const isArchiveView = filter.status === "archived";

  // null: usage could not be read, so it is shown as "—" (not 0).
  const usageByQuestionId = stats?.usageByQuestionId ?? null;
  const activeCount = stats?.activeCount ?? (isArchiveView ? null : questions.length);
  const archivedCount = stats?.archivedCount ?? (isArchiveView ? questions.length : null);

  const competencyColors = buildCompetencyColorMap(competencies, questions);
  const competencyDist = buildCompetencyDistribution(questions, competencyColors);
  const typeDist = buildQuestionTypeDistribution(questions);
  const lowCompetencies = !isArchiveView && !isFiltered ? findLowCompetencies(competencies, questions) : [];
  const mostUsed = usageByQuestionId ? findMostUsedQuestion(questions, usageByQuestionId) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Soru havuzu"
        description="Havuzdaki sorular yeni dönemlere eklenebilir. Bir soruyu düzenlemek ya da arşivlemek geçmiş dönemleri değiştirmez."
        actions={
          <>
            {extraActions}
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

      {questions.length > 0 && !isArchiveView && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Card 1: Competency distribution donut */}
          <Card>
            <CardContent className="flex items-center gap-5 p-5">
              <Donut
                segments={competencyDist.map((c) => ({
                  label: c.name,
                  value: c.count,
                  color: c.colorVar,
                }))}
                size={132}
                strokeWidth={18}
                label="Yetkinlik dağılımı"
              >
                <div>
                  <div className="font-heading text-2xl leading-none font-semibold text-[var(--text-primary)] tabular-nums">
                    {questions.length}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">soru</div>
                </div>
              </Donut>
              <div className="min-w-0 flex-1">
                <h2 className="mb-2 text-base font-semibold text-[var(--text-primary)]">
                  Yetkinlik dağılımı
                </h2>
                <div className="flex flex-col gap-1.5">
                  {competencyDist.slice(0, 6).map((item) => (
                    <div key={item.name} className="flex items-center gap-2 text-xs">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: item.colorVar }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Question types (always 3 core bars) */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-5">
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

          {/* Card 3: Attention / Pool balance */}
          <Card>
            <CardContent className="flex flex-col gap-2.5 p-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Dikkat</h2>
                <p className="text-xs text-[var(--text-secondary)]">Havuz dengesi önerileri</p>
              </div>
              {lowCompetencies.length > 0 ? (
                <div className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--accent-subtle)] p-3 text-xs text-[var(--text-primary)]">
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-[var(--status-warning-fg)]"
                  />
                  <div>
                    <span className="font-semibold">{lowCompetencies[0].name}</span> yetkinliğinde{" "}
                    {lowCompetencies[0].count === 0 ? "henüz soru yok" : "yalnızca 1 soru var"}. En az 2–3
                    soru önerilir.
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-xs text-[var(--text-primary)]">
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-[var(--status-success-fg)]"
                  />
                  <div>
                    <span className="font-semibold">{competencyDist.length} yetkinlikte</span> toplam{" "}
                    <span className="font-semibold tabular-nums">{questions.length}</span> aktif soru var.
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--status-info-fg)_25%,transparent)] bg-[color-mix(in_srgb,var(--status-info-fg)_8%,transparent)] p-3 text-xs text-[var(--text-primary)]">
                <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--status-info-fg)]" />
                <div>
                  {usageByQuestionId === null ? (
                    <span>En çok kullanılan: —</span>
                  ) : mostUsed ? (
                    <>
                      En çok kullanılan: <span className="font-semibold">“{mostUsed.body}”</span> ·{" "}
                      <span className="tabular-nums">{mostUsed.count}</span> dönem
                    </>
                  ) : (
                    <span>En çok kullanılan: henüz dönemlerde kullanılan soru yok.</span>
                  )}
                </div>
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
        activeCount={activeCount}
        archivedCount={archivedCount}
      />
    </div>
  );
}
