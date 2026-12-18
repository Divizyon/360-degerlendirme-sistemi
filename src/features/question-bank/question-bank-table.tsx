"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Search, SearchX, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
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

import { ArchiveButton } from "./archive-button";
import type { BankQuestionView } from "./question-bank";
import { bankQuestionEditPath } from "./schemas";

type QuestionBankTableProps = {
  questions: BankQuestionView[];
  isArchiveView: boolean;
};

export function QuestionBankTable({ questions, isArchiveView }: QuestionBankTableProps) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<BankQuestionView | null>(null);

  const normalizedQuery = query.trim().toLocaleLowerCase("tr");
  const visibleQuestions = normalizedQuery
    ? questions.filter(
        (q) =>
          q.body.toLocaleLowerCase("tr").includes(normalizedQuery) ||
          q.competencyName.toLocaleLowerCase("tr").includes(normalizedQuery),
      )
    : questions;

  useEffect(() => {
    if (!selected) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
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
        <p role="status" className="text-sm text-[var(--text-secondary)] tabular-nums">
          {visibleQuestions.length} {isArchiveView ? "arşivlenmiş soru" : "soru"}
        </p>
      </div>

      {visibleQuestions.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="Aramayla eşleşen soru yok"
          description="Arama metnini değiştirin ya da temizleyin."
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <Table>
            <TableHeader>
              <TableRow className="bg-[var(--bg-card)] hover:bg-[var(--bg-card)]">
                <TableHead className="w-[38%]">Soru</TableHead>
                <TableHead>Yetkinlik</TableHead>
                <TableHead>Tür</TableHead>
                <TableHead>İlişkiler</TableHead>
                <TableHead>
                  <span className="sr-only">İşlem</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleQuestions.map((question) => {
                const shownRelations = question.relationLabels.slice(0, 2);
                const extraRelations = question.relationLabels.length - shownRelations.length;
                return (
                  <TableRow
                    key={question.id}
                    onClick={() => setSelected(question)}
                    className="cursor-pointer transition-colors hover:bg-[var(--accent-subtle)]"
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
                      <span className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]">
                        {question.competencyName}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="neutral">{question.questionTypeLabel}</Badge>
                    </TableCell>
                    <TableCell>
                      {question.relationLabels.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {shownRelations.map((label) => (
                            <span
                              key={label}
                              className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-card)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]"
                            >
                              {label}
                            </span>
                          ))}
                          {extraRelations > 0 && (
                            <span
                              title={question.relationLabels.slice(2).join(", ")}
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
                    <TableCell
                      className="text-right whitespace-nowrap"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={bankQuestionEditPath(question.id)}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                          Düzenle
                          <span className="sr-only">: {question.body}</span>
                        </Link>
                        <ArchiveButton
                          questionId={question.id}
                          questionBody={question.body}
                          isArchived={question.isArchived}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {selected && (
        <QuestionPreviewDrawer question={selected} onClose={() => setSelected(null)} />
      )}
    </>
  );
}

function QuestionPreviewDrawer({
  question,
  onClose,
}: {
  question: BankQuestionView;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col gap-5 overflow-y-auto border-l border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]">
            {question.competencyName}
          </span>
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {question.questionTypeLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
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
            <h3 id="question-drawer-title" className="mb-4 text-base font-semibold text-[var(--text-primary)]">
              {question.body}
            </h3>

            {question.questionType === "open_ended" ? (
              <div className="min-h-24 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-secondary)]">
                Düşüncelerini yaz…
              </div>
            ) : question.questionType === "multiple_choice" ? (
              <div className="flex flex-col gap-2">
                {question.optionLabels.map((option) => (
                  <div
                    key={option}
                    className="flex items-center gap-2.5 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  >
                    <span className="size-4 shrink-0 rounded-full border-2 border-[var(--border-strong)]" />
                    <span>{option}</span>
                  </div>
                ))}
              </div>
            ) : question.questionType === "true_false" ? (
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
                    <div
                      key={n}
                      className={`flex h-10 items-center justify-center rounded-[var(--radius-button)] border text-sm font-semibold tabular-nums ${
                        n === 4
                          ? "border-[var(--accent-default)] bg-[var(--accent-subtle)] text-[var(--text-primary)]"
                          : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      }`}
                    >
                      {n}
                    </div>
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
          {question.relationLabels.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {question.relationLabels.map((label) => (
                <span
                  key={label}
                  className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                >
                  {label}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">İlişki tanımlı değil.</p>
          )}
        </div>

        <div className="mt-auto flex items-center gap-3 border-t border-[var(--border-default)] pt-4">
          <Link
            href={bankQuestionEditPath(question.id)}
            className={buttonVariants({ variant: "default" })}
          >
            <Pencil aria-hidden="true" className="size-4" />
            Düzenle
          </Link>
          <ArchiveButton
            questionId={question.id}
            questionBody={question.body}
            isArchived={question.isArchived}
          />
        </div>
      </div>
    </div>
  );
}
