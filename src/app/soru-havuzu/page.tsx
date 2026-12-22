import { Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { CompetenciesDialog } from "@/features/competencies/competencies-dialog";
import { getCompetencyList } from "@/features/competencies/data";
import { PageHeader } from "@/components/ui-kit/page-header";
import { getQuestionSetPageData } from "@/features/inventory-questions/data";
import { QuestionSetSection } from "@/features/inventory-questions/question-set-section";
import { BankSectionTabs } from "@/features/question-bank/bank-section-tabs";
import {
  BANK_INVENTORY_IMPORT_PATH,
  BANK_INVENTORY_NEW_PATH,
  BANK_INVENTORY_PATH,
  readBankSection,
} from "@/features/question-bank/bank-sections";
import { questionSetHref } from "@/features/inventory-questions/question-set";
import { getQuestionBank, getQuestionBankStats } from "@/features/question-bank/data";
import { QuestionBankList } from "@/features/question-bank/question-bank-list";
import { parseBankFilter } from "@/features/question-bank/schemas";
import { checkPermission, getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Soru havuzu",
};

export default function QuestionBankPage({ searchParams }: PageProps<"/soru-havuzu">) {
  return (
    // URL parameters, the session and the database are read per request, so
    // with cacheComponents they stream in behind a Suspense boundary.
    <Suspense
      fallback={
        <MessageCard>
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        </MessageCard>
      }
    >
      <QuestionBankContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QuestionBankContent({
  searchParams,
}: {
  searchParams: PageProps<"/soru-havuzu">["searchParams"];
}) {
  // Per-request data: getCurrentRole/checkPermission read the clock (new Date()) for role expiry,
  // so wait for a real request first; otherwise cacheComponents prerendering reports it.
  await connection();
  const resolvedSearchParams = await searchParams;
  const openCompetencies = resolvedSearchParams.yetkinlikler === "1";
  const section = readBankSection(resolvedSearchParams);

  // "Envanter soruları" tab: the iteration's inventory set (same content as /envanter-sorulari).
  // Inventory questions are program team only; for anyone else the address falls back to sprint questions.
  if (section === "inventory") {
    const current = await getCurrentRole();
    if (current.status === "ok" && current.role === "program_ekibi") {
      return <InventorySection iterationParam={resolvedSearchParams.iterasyon} />;
    }
  }

  const [result, stats, current, canCreate, canDelete, competencyResult] = await Promise.all([
    // Efe (21 Ara): the page lists only active questions; ?durum=arsiv is ignored.
    getQuestionBank({ ...parseBankFilter(resolvedSearchParams), status: "active" }),
    getQuestionBankStats(),
    // Only decides whether to show the import link; /sorular/yukle checks access itself.
    getCurrentRole(),
    // Only decides whether to show "+ Yeni soru"; /soru-havuzu/yeni and its action check access themselves.
    checkPermission("question_bank", "create"),
    // Only decides whether to show "Sil"; the delete action checks access itself.
    checkPermission("question_bank", "delete"),
    getCompetencyList({ query: "", status: "all" }),
  ]);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  const isProgramTeam = current.status === "ok" && current.role === "program_ekibi";
  const competenciesAction = isProgramTeam ? (
    <CompetenciesDialog
      items={competencyResult.ok ? competencyResult.data.items : []}
      loadError={competencyResult.ok ? null : competencyResult.message}
      canCreate={competencyResult.ok ? competencyResult.data.canCreate : false}
      canEdit={competencyResult.ok ? (competencyResult.data.canEdit ?? false) : false}
      canDelete={competencyResult.ok ? (competencyResult.data.canDelete ?? false) : false}
      defaultOpen={openCompetencies}
    />
  ) : null;

  return (
    <QuestionBankList
      page={result.data}
      stats={stats}
      canImport={isProgramTeam}
      canCreate={canCreate}
      canDelete={canDelete}
      competenciesAction={competenciesAction}
      tabs={isProgramTeam ? <BankSectionTabs current="normal" /> : null}
    />
  );
}

async function InventorySection({ iterationParam }: { iterationParam: string | string[] | undefined }) {
  const result = await getQuestionSetPageData(iterationParam);
  const selected = result.ok ? result.data.selected : null;
  // A locked set takes no new questions, so "Yeni soru" is offered only while it can be changed.
  const canAdd = result.ok && !result.data.isLocked;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Soru havuzu"
        description="Envanter soruları her dönem için bir kez tanımlanır; başlangıç ve bitiş envanteri aynı soruları kullanır. Soru metni, aktarılacak dosyadaki sütun başlığıyla aynı olmalıdır."
        actions={
          canAdd ? (
            <>
              <Link
                href={selected ? questionSetHref(selected.id, BANK_INVENTORY_IMPORT_PATH) : BANK_INVENTORY_IMPORT_PATH}
                className={buttonVariants({ variant: "outline" })}
              >
                <Upload aria-hidden="true" className="size-4" />
                Toplu soru yükle
              </Link>
              <Link
                href={selected ? questionSetHref(selected.id, BANK_INVENTORY_NEW_PATH) : BANK_INVENTORY_NEW_PATH}
                className={buttonVariants()}
              >
                <Plus aria-hidden="true" className="size-4" />
                Yeni soru
              </Link>
            </>
          ) : null
        }
      />
      <BankSectionTabs current="inventory" />
      <div className="flex w-full max-w-4xl flex-col gap-6">
        {result.ok ? (
          <QuestionSetSection data={result.data} basePath={BANK_INVENTORY_PATH} />
        ) : (
          <StatusMessage variant="error">{result.message}</StatusMessage>
        )}
      </div>
    </div>
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
