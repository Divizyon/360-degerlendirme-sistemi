import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { getQuestionSetPageData } from "@/features/inventory-questions/data";
import { QuestionSetSection } from "@/features/inventory-questions/question-set-section";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Envanter soruları",
};

export default function InventoryQuestionsPage({ searchParams }: PageProps<"/envanter-sorulari">) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href="/donemler"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Dönemlere dön
        </Link>
        <PageHeader
          title="Envanter soruları"
          description="Sorular her dönem için bir kez tanımlanır; başlangıç ve bitiş envanteri aynı soruları kullanır. Soru metni, aktarılacak dosyadaki sütun başlığıyla aynı olmalıdır."
        />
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
      <StatusMessage variant="error">
        {result.message}
      </StatusMessage>
    );
  }

  return <QuestionSetSection data={result.data} />;
}
