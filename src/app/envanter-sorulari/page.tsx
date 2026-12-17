import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListChecksIcon } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { getQuestionSetPageData } from "@/features/inventory-questions/data";
import { IterationPicker } from "@/features/inventory-questions/iteration-picker";
import { QUESTION_SET_MESSAGES } from "@/features/inventory-questions/question-set";
import { QuestionSetForm } from "@/features/inventory-questions/question-set-form";
import { QuestionSetView } from "@/features/inventory-questions/question-set-view";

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

  const { iterations, selected, isLocked, questions } = result.data;
  if (iterations.length === 0) {
    return (
      <EmptyState
        icon={<ListChecksIcon />}
        title="İterasyon yok"
        description="Envanter soruları iterasyona bağlıdır. Önce iterasyon tanımlanmalı."
      />
    );
  }

  if (selected === null) {
    return (
      <>
        <IterationPicker iterations={iterations} selectedId={null} />
        <EmptyState
          icon={<ListChecksIcon />}
          title="İterasyon seçilmedi"
          description="Soruları görmek ya da tanımlamak için iterasyonu seçin."
        />
      </>
    );
  }

  if (isLocked) {
    return (
      <>
        <IterationPicker iterations={iterations} selectedId={selected.id} />
        <h2 className="text-lg font-semibold">{selected.name} için envanter soruları</h2>
        <p role="status" className="text-sm font-medium text-[var(--status-warning-fg)]">
          {QUESTION_SET_MESSAGES.locked}
        </p>
        <QuestionSetView questions={questions} />
      </>
    );
  }

  return (
    <QuestionSetForm
      key={selected.id}
      iterations={iterations}
      iteration={selected}
      questions={questions}
    />
  );
}
