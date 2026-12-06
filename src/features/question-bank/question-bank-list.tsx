// The bank list with its filters (US 1.2.4 AC2). A Server Component: the
// filter is a plain GET form, so it works without JavaScript and the URL can
// be shared or bookmarked.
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

import type { QuestionBankPage } from "./question-bank";
import {
  BANK_QUESTION_TYPES,
  bankQuestionEditPath,
  FILTER_PARAMS,
  isFiltered as hasFilter,
  QUESTION_BANK_PATH,
  QUESTION_TYPE_LABELS,
  RELATION_LABELS,
  RELATIONS,
} from "./schemas";
import { selectClassName } from "./select-class";

export function QuestionBankList({ page }: { page: QuestionBankPage }) {
  const { filter, competencies, questions } = page;
  const isFiltered = hasFilter(filter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold text-[var(--text-primary)]">
          Soru havuzu
        </h1>
        <p className="text-base text-[var(--text-secondary)]">
          Havuzdaki sorular yeni dönemlere eklenebilir. Bir soruyu düzenlemek geçmiş dönemleri
          değiştirmez.
        </p>
      </div>

      <form
        method="get"
        action={QUESTION_BANK_PATH}
        role="search"
        aria-label="Soru havuzu filtresi"
        className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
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
            <Link href={QUESTION_BANK_PATH} className={buttonVariants({ variant: "link" })}>
              Filtreyi temizle
            </Link>
          )}
        </div>
      </form>

      {questions.length === 0 ? (
        <EmptyState
          title={isFiltered ? "Bu filtreye uyan soru yok" : "Havuzda henüz soru yok"}
          description={
            isFiltered
              ? "Başka bir yetkinlik, soru türü ya da ilişki seçin."
              : "Döneme eklenen sorular havuza kaydedildikçe burada listelenir."
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <p role="status" className="mb-2 text-sm text-[var(--text-secondary)]">
            {questions.length} soru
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
                  <TableCell className="text-right">
                    <Link
                      href={bankQuestionEditPath(question.id)}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      Düzenle
                      <span className="sr-only">: {question.body}</span>
                    </Link>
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
