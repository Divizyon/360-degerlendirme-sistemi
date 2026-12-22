import { ArrowLeft, ListChecksIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { getQuestionSetPageData } from "@/features/inventory-questions/data";
import { IterationPicker } from "@/features/inventory-questions/iteration-picker";
import { QUESTION_SET_MESSAGES, questionSetHref } from "@/features/inventory-questions/question-set";
import { InventoryImportForm } from "@/features/inventory-question-import/inventory-import-form";
import { BANK_INVENTORY_IMPORT_PATH, BANK_INVENTORY_PATH } from "@/features/question-bank/bank-sections";

export const metadata: Metadata = {
  title: "Envanter sorusu yükleme",
};

export default function InventoryQuestionImportPage({ searchParams }: PageProps<"/soru-havuzu/envanter/yukle">) {
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Address, session and database are read per request, so they stream in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            Yükleniyor…
          </p>
        }
      >
        <InventoryQuestionImportContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function InventoryQuestionImportContent({
  searchParams,
}: Pick<PageProps<"/soru-havuzu/envanter/yukle">, "searchParams">) {
  const { iterasyon } = await searchParams;
  // Program team only (checked inside); every upload action checks the permission again.
  const result = await getQuestionSetPageData(iterasyon);
  const selected = result.ok ? result.data.selected : null;
  const returnPath = selected ? questionSetHref(selected.id, BANK_INVENTORY_PATH) : BANK_INVENTORY_PATH;

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          href={returnPath}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Soru havuzuna dön
        </Link>
        <h1>Envanter sorusu yükleme</h1>
        <p className="max-w-[65ch] text-sm text-[var(--text-secondary)]">
          Envanter sorularını şablondaki sütunlarla bir CSV ya da Excel dosyasına yazın. Dosya kontrol edilir,
          eklenmeden önce önizlemesini görürsünüz.
        </p>
      </div>

      {!result.ok ? (
        <StatusMessage variant="error">{result.message}</StatusMessage>
      ) : (
        <>
          <IterationPicker
            iterations={result.data.iterations}
            selectedId={selected?.id ?? null}
            basePath={BANK_INVENTORY_IMPORT_PATH}
          />
          {selected === null ? (
            <EmptyState
              icon={<ListChecksIcon />}
              title="Dönem seçilmedi"
              description="Soruların ekleneceği dönemi seçin."
            />
          ) : result.data.isLocked ? (
            <StatusMessage variant="warning" className="font-medium">
              {QUESTION_SET_MESSAGES.locked}
            </StatusMessage>
          ) : (
            <InventoryImportForm
              key={selected.id}
              iterationId={selected.id}
              iterationName={selected.name}
              returnPath={returnPath}
            />
          )}
        </>
      )}
    </>
  );
}
