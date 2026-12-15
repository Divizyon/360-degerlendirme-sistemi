// The bank list with its filters (US 1.2.4 AC2) and the archive view (AC4). A Server Component: the
// filter is a plain GET form, so it works without JavaScript and the URL can
// be shared or bookmarked.
import { Archive, CircleHelp, SearchX } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { ArchiveButton } from "./archive-button";
import type { QuestionBankPage } from "./question-bank";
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
} from "./schemas";
import { selectClassName } from "./select-class";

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-semibold text-[var(--text-primary)]">
            Soru havuzu
          </h1>
          <p className="text-base text-[var(--text-secondary)]">
            Havuzdaki sorular yeni dönemlere eklenebilir. Bir soruyu düzenlemek ya da arşivlemek
            geçmiş dönemleri değiştirmez.
          </p>
        </div>
        {canImport && (
          <Link href="/sorular/yukle" className={buttonVariants({ variant: "outline" })}>
            Toplu soru yükle
          </Link>
        )}
      </div>

      {/* Active / archived view. The other filters are kept when switching. */}
      <nav aria-label="Soru durumu" className="flex gap-2">
        <Link
          href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, status: "active" })}`}
          aria-current={isArchiveView ? undefined : "page"}
          className={buttonVariants({ variant: isArchiveView ? "ghost" : "default", size: "sm" })}
        >
          Aktif sorular
        </Link>
        <Link
          href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...filter, status: "archived" })}`}
          aria-current={isArchiveView ? "page" : undefined}
          className={buttonVariants({ variant: isArchiveView ? "default" : "ghost", size: "sm" })}
        >
          Arşiv
        </Link>
      </nav>

      {/* Kutular defaultValue ile dolar; Link ile adres değişince form yeniden çizilmez.
          key filtreye bağlı: "Filtreyi temizle" ve sekme geçişinde kutular yeni değeri alır. */}
      <form
        key={bankFilterQuery(filter)}
        method="get"
        action={QUESTION_BANK_PATH}
        role="search"
        aria-label="Soru havuzu filtresi"
        className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        {isArchiveView && (
          <input type="hidden" name={FILTER_PARAMS.status} value={ARCHIVED_STATUS_PARAM} />
        )}
        <Field className="sm:w-64">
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

        <Field className="sm:w-56">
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

        <Field className="sm:w-64">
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

        <div className="flex gap-3">
          <button type="submit" className={buttonVariants({ variant: "ghost" })}>
            Filtrele
          </button>
          {isFiltered && (
            <Link
              href={`${QUESTION_BANK_PATH}${bankFilterQuery({ ...EMPTY_BANK_FILTER, status: filter.status })}`}
              className={buttonVariants({ variant: "link" })}
            >
              Filtreyi temizle
            </Link>
          )}
        </div>
      </form>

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
        <div className="overflow-x-auto">
          <p role="status" className="mb-2 text-sm text-[var(--text-secondary)]">
            {questions.length} {isArchiveView ? "arşivlenmiş soru" : "soru"}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Soru</TableHead>
                <TableHead>Yetkinlik</TableHead>
                <TableHead>Tür</TableHead>
                <TableHead>İlişkiler</TableHead>
                <TableHead>
                  <span className="sr-only">İşlem</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {questions.map((question) => (
                <TableRow key={question.id}>
                  <TableCell className="min-w-64">
                    <p>{question.body}</p>
                    {question.optionLabels.length > 0 && (
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Seçenekler: {question.optionLabels.join(" · ")}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>{question.competencyName}</TableCell>
                  <TableCell>
                    <Badge>{question.questionTypeLabel}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {question.relationLabels.length > 0 ? question.relationLabels.join(", ") : "—"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Link
                      href={bankQuestionEditPath(question.id)}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      Düzenle
                      <span className="sr-only">: {question.body}</span>
                    </Link>
                    <ArchiveButton
                      questionId={question.id}
                      questionBody={question.body}
                      isArchived={question.isArchived}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function emptyTitle(isFiltered: boolean, isArchiveView: boolean): string {
  if (isFiltered) return "Bu filtreye uyan soru yok";
  return isArchiveView ? "Arşivde soru yok" : "Havuzda henüz soru yok";
}
