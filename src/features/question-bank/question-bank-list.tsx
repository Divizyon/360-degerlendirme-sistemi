// The bank list with its filters (US 1.2.4 AC2) and the archive view (AC4).
import { AlertCircle, Archive, CheckCircle2, CircleHelp, SearchX, Upload } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { selectClassName } from "@/features/period/form-styles";

import { QuestionBankTable } from "./question-bank-table";
import type { QuestionBankPage } from "./question-bank";
import {
  ARCHIVED_STATUS_PARAM,
  BANK_QUESTION_TYPES,
  bankFilterQuery,
  EMPTY_BANK_FILTER,
  FILTER_PARAMS,
  isFiltered as hasFilter,
  QUESTION_BANK_PATH,
  QUESTION_TYPE_LABELS,
  RELATION_LABELS,
  RELATIONS,
} from "./schemas";
import {
  buildCompetencyDistribution,
  buildQuestionTypeDistribution,
  findLowCompetencies,
} from "./summary";

export function QuestionBankList({
  page,
  canImport = false,
}: {
  page: QuestionBankPage;
  canImport?: boolean;
}) {
  const { filter, competencies, questions } = page;
  const isFiltered = hasFilter(filter);
  const isArchiveView = filter.status === "archived";

  const competencyDist = buildCompetencyDistribution(questions);
  const typeDist = buildQuestionTypeDistribution(questions);
  const lowCompetencies = !isArchiveView && !isFiltered ? findLowCompetencies(competencies, questions) : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1>Soru havuzu</h1>
          <p className="max-w-[65ch] text-base text-[var(--text-secondary)]">
            Havuzdaki sorular yeni dönemlere eklenebilir. Bir soruyu düzenlemek ya da arşivlemek
            geçmiş dönemleri değiştirmez.
          </p>
        </div>
        {canImport && (
          <Link href="/sorular/yukle" className={buttonVariants({ variant: "outline" })}>
            <Upload aria-hidden="true" className="size-4" />
            Toplu soru yükle
          </Link>
        )}
      </div>

      {questions.length > 0 && !isArchiveView && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Card 1: Competency distribution donut */}
          <Card>
            <CardContent className="flex items-center gap-5 p-5">
              <CompetencyDonut segments={competencyDist} total={questions.length} />
              <div className="min-w-0 flex-1">
                <h2 className="mb-2 text-base font-semibold text-[var(--text-primary)]">Yetkinlik dağılımı</h2>
                <div className="flex flex-col gap-1.5">
                  {competencyDist.slice(0, 6).map((item) => (
                    <div key={item.name} className="flex items-center gap-2 text-xs">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: item.colorVar }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{item.name}</span>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Question types */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Soru türleri</h2>
                <p className="text-xs text-[var(--text-secondary)]">Listelenen soruların türü</p>
              </div>
              <div className="flex flex-col gap-3">
                {typeDist.map((item) => (
                  <div key={item.type} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-[var(--radius-button)] bg-[var(--bg-muted)]">
                      <div
                        className="h-full rounded-[var(--radius-button)]"
                        style={{ width: `${item.percent}%`, backgroundColor: item.colorVar }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Pool balance */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Havuz dengesi</h2>
                <p className="text-xs text-[var(--text-secondary)]">Yetkinlik kapsamı özeti</p>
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
                    {lowCompetencies.length > 1 && (
                      <span className="mt-1 block text-[var(--text-secondary)]">
                        Diğer az sorulu yetkinlikler: {lowCompetencies.slice(1).map((c) => c.name).join(", ")}
                      </span>
                    )}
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
                    <span className="font-semibold tabular-nums">{questions.length}</span> soru listeleniyor.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Segmented Aktif / Arşiv switch + GET filter form */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Soru durumu"
            className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] p-1"
          >
            <Link
              href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, status: "active" })}`}
              aria-current={isArchiveView ? undefined : "page"}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                !isArchiveView
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Aktif sorular
              {!isArchiveView && (
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  · {questions.length}
                </span>
              )}
            </Link>
            <Link
              href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, status: "archived" })}`}
              aria-current={isArchiveView ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                isArchiveView
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Arşiv
              {isArchiveView && (
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  · {questions.length}
                </span>
              )}
            </Link>
          </nav>
        </div>

        {/* Competency quick filter pills */}
        {competencies.length > 0 && (
          <div className="flex flex-wrap gap-2" role="navigation" aria-label="Yetkinlik hızlı filtresi">
            <Link
              href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, competencyId: null })}`}
              className={`inline-flex items-center rounded-[var(--radius-button)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                !filter.competencyId
                  ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                  : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-card)]"
              }`}
            >
              Tümü
            </Link>
            {competencies.map((competency) => {
              const active = filter.competencyId === competency.id;
              return (
                <Link
                  key={competency.id}
                  href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, competencyId: competency.id })}`}
                  className={`inline-flex items-center rounded-[var(--radius-button)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                      : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-card)]"
                  }`}
                >
                  {competency.isActive ? competency.name : `${competency.name} (kullanılmıyor)`}
                </Link>
              );
            })}
          </div>
        )}

        {/* Kutular defaultValue ile dolar; Link ile adres değişince form yeniden çizilmez.
            key filtreye bağlı: "Filtreyi temizle" ve sekme geçişinde kutular yeni değeri alır. */}
        <form
          key={bankFilterQuery(filter)}
          method="get"
          action={QUESTION_BANK_PATH}
          role="search"
          aria-label="Soru havuzu filtresi"
          className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:flex-wrap sm:items-end"
        >
          {isArchiveView && (
            <input type="hidden" name={FILTER_PARAMS.status} value={ARCHIVED_STATUS_PARAM} />
          )}
          <Field className="sm:w-56">
            <FieldLabel htmlFor="filter-competency">Yetkinlik</FieldLabel>
            <select
              id="filter-competency"
              name={FILTER_PARAMS.competency}
              defaultValue={filter.competencyId ?? ""}
              className={selectClassName}
            >
              <option value="">Tümü</option>
              {competencies.map((competency) => (
                <option key={competency.id} value={competency.id}>
                  {competency.isActive ? competency.name : `${competency.name} (kullanılmıyor)`}
                </option>
              ))}
            </select>
          </Field>

          <Field className="sm:w-48">
            <FieldLabel htmlFor="filter-type">Soru türü</FieldLabel>
            <select
              id="filter-type"
              name={FILTER_PARAMS.questionType}
              defaultValue={filter.questionType ?? ""}
              className={selectClassName}
            >
              <option value="">Tümü</option>
              {BANK_QUESTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {QUESTION_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </Field>

          <Field className="sm:w-56">
            <FieldLabel htmlFor="filter-relation">İlişki</FieldLabel>
            <select
              id="filter-relation"
              name={FILTER_PARAMS.relation}
              defaultValue={filter.relation ?? ""}
              className={selectClassName}
            >
              <option value="">Tümü</option>
              {RELATIONS.map((relation) => (
                <option key={relation} value={relation}>
                  {RELATION_LABELS[relation]}
                </option>
              ))}
            </select>
          </Field>

          <div className="flex gap-2">
            <button type="submit" className={buttonVariants({ variant: "secondary" })}>
              Filtrele
            </button>
            {isFiltered && (
              <Link
                href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...EMPTY_BANK_FILTER, status: filter.status })}`}
                className={buttonVariants({ variant: "ghost" })}
              >
                Filtreyi temizle
              </Link>
            )}
          </div>
        </form>
      </div>

      {questions.length === 0 ? (
        <EmptyState
          icon={isFiltered ? <SearchX /> : isArchiveView ? <Archive /> : <CircleHelp />}
          title={emptyTitle(isFiltered, isArchiveView)}
          description={
            isFiltered
              ? "Başka bir yetkinlik, soru türü ya da ilişki seçin."
              : isArchiveView
                ? "Arşivlenen sorular burada listelenir ve yeni dönemlere eklenemez."
                : "Döneme eklenen sorular havuza kaydedildikçe burada listelenir."
          }
        />
      ) : (
        <QuestionBankTable questions={questions} isArchiveView={isArchiveView} />
      )}
    </div>
  );
}

function CompetencyDonut({
  segments,
  total,
}: {
  segments: { name: string; count: number; colorVar: string }[];
  total: number;
}) {
  const size = 124;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const arcs = segments.reduce<{ acc: number; items: React.ReactNode[] }>(
    (state, seg) => {
      const length = total > 0 ? (circumference * seg.count) / total : 0;
      const gap = segments.length > 1 ? 3 : 0;
      const el = (
        <circle
          key={seg.name}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={seg.colorVar}
          strokeWidth={strokeWidth}
          strokeDasharray={`${Math.max(length - gap, 0)} ${circumference}`}
          strokeDashoffset={-state.acc}
        />
      );
      return { acc: state.acc + length, items: [...state.items, el] };
    },
    { acc: 0, items: [] },
  ).items;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-muted)"
          strokeWidth={strokeWidth}
        />
        {arcs}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums">{total}</span>
        <span className="text-xs text-[var(--text-secondary)]">soru</span>
      </div>
    </div>
  );
}

function emptyTitle(isFiltered: boolean, isArchiveView: boolean): string {
  if (isFiltered) return "Bu filtreye uyan soru yok";
  return isArchiveView ? "Arşivde soru yok" : "Havuzda henüz soru yok";
}
