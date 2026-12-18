"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, Calendar, CircleHelp, Pencil, Search, SearchX, X } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { selectClassName } from "@/features/period/form-styles";
import { KpiCard } from "@/features/ui-kit/kpi-card";
import { SlideOverDrawer } from "@/features/ui-kit/slide-over-drawer";

import { ArchiveButton } from "./archive-button";
import type { BankCompetency, BankQuestionView } from "./question-bank";
import {
  ARCHIVED_STATUS_PARAM,
  BANK_QUESTION_TYPES,
  bankFilterQuery,
  bankQuestionEditPath,
  EMPTY_BANK_FILTER,
  FILTER_PARAMS,
  isFiltered as hasFilter,
  QUESTION_BANK_PATH,
  QUESTION_TYPE_LABELS,
  RELATION_LABELS,
  RELATIONS,
  type BankFilter,
} from "./schemas";
import { TYPE_COLORS } from "./summary";

type QuestionBankTableProps = {
  filter: BankFilter;
  competencies: BankCompetency[];
  questions: BankQuestionView[];
  competencyColors: Record<string, string>;
  /** Period usage per question; null when it could not be read ("—"). */
  usageByQuestionId: Record<string, number> | null;
  activeCount: number | null;
  archivedCount: number | null;
};

const RELATION_TONES = [
  "var(--accent-default)",
  "var(--status-success-fg)",
  "var(--status-info-fg)",
  "var(--chart-self)",
  "var(--status-warning-fg)",
  "var(--chart-lead)",
] as const;

function relationColor(label: string): string {
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) hash = (hash * 31 + label.charCodeAt(i)) % 997;
  return RELATION_TONES[Math.abs(hash) % RELATION_TONES.length];
}

export function QuestionBankTable({
  filter,
  competencies,
  questions,
  competencyColors,
  usageByQuestionId,
  activeCount,
  archivedCount,
}: QuestionBankTableProps) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<BankQuestionView | null>(null);
  const [previewScale, setPreviewScale] = useState(4);

  const isFiltered = hasFilter(filter);
  const isArchiveView = filter.status === "archived";

  const normalizedQuery = query.trim().toLocaleLowerCase("tr");
  const visibleQuestions = normalizedQuery
    ? questions.filter(
        (q) =>
          q.body.toLocaleLowerCase("tr").includes(normalizedQuery) ||
          q.competencyName.toLocaleLowerCase("tr").includes(normalizedQuery),
      )
    : questions;

  return (
    <div className="flex flex-col gap-4">
      {/* Prototype .fbar: Aktif/Arşiv segmented tabs + search input + compact filters */}
      <div className="flex flex-wrap items-center gap-3">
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
            Aktif
            {activeCount !== null && (
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">· {activeCount}</span>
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
            {archivedCount !== null && (
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">· {archivedCount}</span>
            )}
          </Link>
        </nav>

        <div className="relative w-full sm:w-72">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-secondary)]"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Soru metninde ara…"
            aria-label="Soru metninde ara"
            className="h-10 w-full rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-default)] focus:outline-none"
          />
        </div>

        {/* Compact GET filter form for type & relation (keeps URL filtering intact) */}
        <form
          key={bankFilterQuery(filter)}
          method="get"
          action={QUESTION_BANK_PATH}
          role="search"
          aria-label="Tür ve ilişki filtresi"
          className="ml-auto flex flex-wrap items-center gap-2"
        >
          {isArchiveView && (
            <input type="hidden" name={FILTER_PARAMS.status} value={ARCHIVED_STATUS_PARAM} />
          )}
          {filter.competencyId && (
            <input type="hidden" name={FILTER_PARAMS.competency} value={filter.competencyId} />
          )}
          <select
            aria-label="Soru türü"
            name={FILTER_PARAMS.questionType}
            defaultValue={filter.questionType ?? ""}
            className={`${selectClassName} !h-10 w-auto text-sm`}
          >
            <option value="">Tüm türler</option>
            {BANK_QUESTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {QUESTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
          <select
            aria-label="İlişki"
            name={FILTER_PARAMS.relation}
            defaultValue={filter.relation ?? ""}
            className={`${selectClassName} !h-10 w-auto text-sm`}
          >
            <option value="">Tüm ilişkiler</option>
            {RELATIONS.map((relation) => (
              <option key={relation} value={relation}>
                {RELATION_LABELS[relation]}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Uygula
          </button>
          {isFiltered && (
            <Link
              href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...EMPTY_BANK_FILTER, status: filter.status })}`}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Temizle
            </Link>
          )}
        </form>
      </div>

      {/* Prototype .pills: Competency chips with colored dots */}
      {competencies.length > 0 && (
        <div className="flex flex-wrap gap-2" role="navigation" aria-label="Yetkinlik filtresi">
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
            const dotColor = competencyColors[competency.name] ?? "var(--accent-default)";
            return (
              <Link
                key={competency.id}
                href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, competencyId: competency.id })}`}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-button)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-card)]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                />
                {competency.isActive ? competency.name : `${competency.name} (kullanılmıyor)`}
              </Link>
            );
          })}
        </div>
      )}

      {/* Table or EmptyState */}
      {questions.length === 0 ? (
        <EmptyState
          icon={isFiltered ? <SearchX /> : isArchiveView ? <Archive /> : <CircleHelp />}
          title={
            isFiltered
              ? "Bu filtreye uyan soru yok"
              : isArchiveView
                ? `${archivedCount ?? 0} arşivlenmiş soru`
                : "Havuzda henüz soru yok"
          }
          description={
            isFiltered
              ? "Başka bir yetkinlik, soru türü ya da ilişki seçin."
              : isArchiveView
                ? "Arşivdeki sorular yeni dönemlere eklenmez ama geçmiş sonuçlarda görünmeye devam eder."
                : "Döneme eklenen sorular havuza kaydedildikçe burada listelenir."
          }
          action={
            isArchiveView && !isFiltered ? (
              <Link
                href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...EMPTY_BANK_FILTER, status: "active" })}`}
                className={buttonVariants({ variant: "secondary" })}
              >
                Aktif sorulara dön
              </Link>
            ) : undefined
          }
        />
      ) : visibleQuestions.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="Aramayla eşleşen soru yok"
          description="Arama metnini değiştirin ya da temizleyin."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <Table>
              <TableHeader>
                <TableRow className="bg-[var(--bg-card)] hover:bg-[var(--bg-card)]">
                  <TableHead className="w-[36%]">Soru</TableHead>
                  <TableHead>Yetkinlik</TableHead>
                  <TableHead>Tür</TableHead>
                  <TableHead>İlişkiler</TableHead>
                  <TableHead className="text-right">Kullanım</TableHead>
                  <TableHead>
                    <span className="sr-only">İşlem</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleQuestions.map((question) => {
                  const shownRelations = question.relationLabels.slice(0, 3);
                  const extraRelations = question.relationLabels.length - shownRelations.length;
                  const usage = usageByQuestionId ? (usageByQuestionId[question.id] ?? 0) : null;
                  const compColor = competencyColors[question.competencyName] ?? "var(--accent-default)";
                  const typeColor = TYPE_COLORS[question.questionType];
                  return (
                    <TableRow
                      key={question.id}
                      onClick={() => {
                        setPreviewScale(4);
                        setSelected(question);
                      }}
                      className="group cursor-pointer transition-colors hover:bg-[var(--accent-subtle)]"
                    >
                      <TableCell className="min-w-64 whitespace-normal">
                        <p className="font-medium text-[var(--text-primary)]">{question.body}</p>
                        {question.optionLabels.length > 0 && (
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            Seçenekler: {question.optionLabels.join(" · ")}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-button)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${compColor} 18%, transparent)`,
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: compColor }}
                          />
                          {question.competencyName}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-button)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${typeColor} 16%, transparent)`,
                          }}
                        >
                          <span aria-hidden="true" className="tracking-tight">
                            {question.questionType === "scale"
                              ? "●●●●○"
                              : question.questionType === "multiple_choice"
                                ? "☰"
                                : "✎"}
                          </span>
                          {question.questionTypeLabel}
                        </span>
                        {question.commentKindLabel ? (
                          <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
                            {question.commentKindLabel}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {question.relationLabels.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {shownRelations.map((label) => {
                              const rc = relationColor(label);
                              return (
                                <span
                                  key={label}
                                  className="inline-flex items-center gap-1 rounded-[var(--radius-button)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]"
                                  style={{
                                    backgroundColor: `color-mix(in srgb, ${rc} 14%, transparent)`,
                                  }}
                                >
                                  {label}
                                </span>
                              );
                            })}
                            {extraRelations > 0 && (
                              <span
                                title={question.relationLabels.slice(3).join(", ")}
                                className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)]"
                              >
                                +{extraRelations}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-[var(--text-secondary)]">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {usage === null ? (
                          <span
                            title="Kullanım bilgisi okunamadı"
                            className="text-sm text-[var(--text-secondary)]"
                          >
                            —
                          </span>
                        ) : (
                          <span
                            title={`${usage} dönemde kullanıldı`}
                            className="inline-flex items-center justify-end gap-1.5 tabular-nums"
                          >
                            <span aria-hidden="true" className="inline-flex gap-0.5">
                              {Array.from({ length: 7 }, (_, barIdx) => (
                                <i
                                  key={barIdx}
                                  className="block h-3.5 w-1 rounded-[2px]"
                                  style={{
                                    backgroundColor:
                                      barIdx < Math.min(usage, 7)
                                        ? "var(--accent-default)"
                                        : "var(--bg-muted)",
                                  }}
                                />
                              ))}
                            </span>
                            <span className="min-w-4 text-sm font-medium text-[var(--text-primary)]">
                              {usage}
                            </span>
                          </span>
                        )}
                      </TableCell>
                      <TableCell
                        className="text-right whitespace-nowrap"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1 opacity-80 transition-opacity group-hover:opacity-100">
                          <Link
                            href={bankQuestionEditPath(question.id)}
                            title="Düzenle"
                            aria-label={`Düzenle: ${question.body}`}
                            className={buttonVariants({
                              variant: "ghost",
                              size: "icon",
                              className: "size-8",
                            })}
                          >
                            <Pencil aria-hidden="true" className="size-4" />
                          </Link>
                          <ArchiveButton
                            questionId={question.id}
                            questionBody={question.body}
                            isArchived={question.isArchived}
                            iconOnly
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {isArchiveView && (
            <div className="flex justify-end">
              <Link
                href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...EMPTY_BANK_FILTER, status: "active" })}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Aktif sorulara dön
              </Link>
            </div>
          )}
        </>
      )}

      <SlideOverDrawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        labelledBy="question-drawer-title"
      >
        {selected && (
          <div className="flex flex-1 flex-col gap-5">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-button)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                style={{
                  backgroundColor: `color-mix(in srgb, ${competencyColors[selected.competencyName] ?? "var(--accent-default)"} 18%, transparent)`,
                }}
              >
                {selected.competencyName}
              </span>
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {selected.questionTypeLabel}
                {selected.commentKindLabel ? ` · ${selected.commentKindLabel}` : ""}
              </span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Önizlemeyi kapat"
                className="ml-auto inline-flex size-9 items-center justify-center rounded-[var(--radius-button)] text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold tracking-wider text-[var(--accent-text)] uppercase">
                Değerlendirene görünüm
              </p>
              <div className="rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-page)] p-5">
                <h3
                  id="question-drawer-title"
                  className="mb-4 text-base font-semibold text-[var(--text-primary)]"
                >
                  {selected.body}
                </h3>

                {selected.questionType === "open_ended" ? (
                  <div className="min-h-24 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-secondary)]">
                    Düşüncelerini yaz…
                  </div>
                ) : selected.questionType === "multiple_choice" ? (
                  <div className="flex flex-col gap-2">
                    {selected.optionLabels.map((option, idx) => (
                      <div
                        key={option}
                        className={`flex items-center gap-2.5 rounded-[var(--radius-field)] border px-3 py-2.5 text-sm ${
                          idx === 0
                            ? "border-[var(--accent-default)] bg-[var(--accent-subtle)]"
                            : "border-[var(--border-default)] bg-[var(--bg-surface)]"
                        }`}
                      >
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${
                            idx === 0 ? "border-[var(--accent-text)]" : "border-[var(--border-strong)]"
                          }`}
                        >
                          {idx === 0 && <span className="size-2 rounded-full bg-[var(--accent-text)]" />}
                        </span>
                        <span>{option}</span>
                      </div>
                    ))}
                  </div>
                ) : selected.questionType === "true_false" ? (
                  <div className="flex flex-col gap-2">
                    {["Evet", "Hayır"].map((option) => (
                      <div
                        key={option}
                        className="flex items-center gap-2.5 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                      >
                        <span className="size-4 shrink-0 rounded-full border-2 border-[var(--border-strong)]" />
                        <span>{option}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setPreviewScale(n)}
                          className={`flex h-10 items-center justify-center rounded-[var(--radius-button)] border text-sm font-semibold tabular-nums transition-colors ${
                            n === previewScale
                              ? "border-[var(--accent-default)] bg-[var(--accent-subtle)] text-[var(--text-primary)]"
                              : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-card)]"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex justify-between text-xs text-[var(--text-secondary)]">
                      <span>Hiç katılmıyorum</span>
                      <span>Tamamen katılıyorum</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-[var(--border-default)] pt-4">
              <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                İlişkiler
              </p>
              {selected.relationLabels.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selected.relationLabels.map((label) => {
                    const rc = relationColor(label);
                    return (
                      <span
                        key={label}
                        className="inline-flex rounded-[var(--radius-button)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${rc} 14%, transparent)`,
                        }}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[var(--text-secondary)]">İlişki tanımlı değil.</p>
              )}
            </div>

            <div className="border-t border-[var(--border-default)] pt-4">
              <KpiCard
                variant="inset"
                tone="accent"
                icon={<Calendar />}
                value={usageByQuestionId ? (usageByQuestionId[selected.id] ?? 0) : "—"}
                label="dönemde kullanıldı"
              />
            </div>

            <div className="mt-auto flex items-center gap-3 border-t border-[var(--border-default)] pt-4">
              <Link
                href={bankQuestionEditPath(selected.id)}
                className={buttonVariants({ variant: "default" })}
              >
                <Pencil aria-hidden="true" className="size-4" />
                Düzenle
              </Link>
              <ArchiveButton
                questionId={selected.id}
                questionBody={selected.body}
                isArchived={selected.isArchived}
              />
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
