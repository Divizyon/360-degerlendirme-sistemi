import { CalendarX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { getQuestionSetPageData } from "@/features/inventory-questions/data";
import { QUESTION_SET_MESSAGES } from "@/features/inventory-questions/question-set";
import { QuestionSetForm } from "@/features/inventory-questions/question-set-form";
import { QuestionSetView } from "@/features/inventory-questions/question-set-view";
import { selectClassName } from "@/features/inventory-questions/select-class";

export const metadata: Metadata = {
  title: "Envanter soruları",
};

export default function InventoryQuestionsPage({ searchParams }: PageProps<"/envanter-sorulari">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/donemler" className="w-fit text-sm font-medium underline">
          Dönemlere dön
        </Link>
        <h1 className="text-xl font-semibold">Envanter soruları</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Sorular iterasyon için bir kez tanımlanır; başlangıç ve bitiş envanteri dönemleri aynı
          soruları kullanır. Soru metni, aktarılacak dosyadaki sütun başlığıyla aynı olmalıdır.
        </p>
      </div>
      {/* Address, session and database are read per request, so they stream in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            Yükleniyor…
          </p>
        }
      >
        <InventoryQuestionsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function InventoryQuestionsContent({
  searchParams,
}: Pick<PageProps<"/envanter-sorulari">, "searchParams">) {
  const { iterasyon } = await searchParams;
  const result = await getQuestionSetPageData(iterasyon);

  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-[var(--status-error-fg)]">
        {result.message}
      </p>
    );
  }

  const { iterations, selectedId, isLocked, questions } = result.data;
  if (selectedId === null) {
    return (
      <EmptyState
        icon={<CalendarX />}
        title="İterasyon yok"
        description="Envanter soruları iterasyona bağlıdır. Önce iterasyon tanımlanmalı."
      />
    );
  }

  return (
    <>
      <form method="get" className="flex items-end gap-3">
        <Field className="w-full max-w-xs">
          <FieldLabel htmlFor="iterasyon">İterasyon</FieldLabel>
          <select
            // Follows the address when the page is opened with another iteration.
            key={selectedId}
            id="iterasyon"
            name="iterasyon"
            defaultValue={selectedId}
            className={selectClassName}
          >
            {iterations.map((iteration) => (
              <option key={iteration.id} value={iteration.id}>
                {iteration.name}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" variant="ghost">
          Göster
        </Button>
      </form>

      {isLocked ? (
        <>
          <p role="status" className="text-sm font-medium text-[var(--status-warning-fg)]">
            {QUESTION_SET_MESSAGES.locked}
          </p>
          <QuestionSetView questions={questions} />
        </>
      ) : (
        <>
          <p className="text-sm text-[var(--text-secondary)]">
            İlk cevap aktarılınca ya da iterasyonun bir envanter dönemi başlayınca sorular kilitlenir.
          </p>
          <QuestionSetForm key={selectedId} iterationId={selectedId} questions={questions} />
        </>
      )}
    </>
  );
}
