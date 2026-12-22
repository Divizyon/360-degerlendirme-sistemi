import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { CompetenciesDialog } from "@/features/competencies/competencies-dialog";
import { getCompetencyList } from "@/features/competencies/data";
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
    />
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
