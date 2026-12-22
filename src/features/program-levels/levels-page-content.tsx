// Program ve kişi seviyesi belirleme sayfalarının ortak içeriği (Efe, 22 Aralık 2026).
// İki sayfa aynı düzenleyiciyi kullanır; yalnız liste kapsamı (scope), başlık ve kayıt eylemi farklıdır.
// Oturum ve veritabanı istek anında okunur: sayfa bu bileşeni Suspense içinde çizer.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";

import { saveIterationLevelsAction, savePersonLevelsAction } from "./iteration-levels-actions";
import { getIterationLevelsPageData } from "./iteration-levels-data";
import { IterationLevelsEditor } from "./iteration-levels-editor";
import type { LevelScope } from "./iteration-levels-load";
import { LEVEL_PAGES, levelPageHref, OTHER_SCOPE, type ResultsReturn, resultsBackHref } from "./level-pages";

/** Kişi sayfasındaki "← Sprint sonuçlarına dön" ile aynı görünüm (Efe, 22 Ara). */
function BackToResults({ ret }: { ret: ResultsReturn }) {
  return (
    <Link
      href={resultsBackHref(ret)}
      className="inline-flex w-fit min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Sprint sonuçlarına dön
    </Link>
  );
}

export async function LevelsPageContent({
  scope,
  iterationParam,
  resultsReturn,
}: {
  scope: LevelScope;
  iterationParam: number | null;
  resultsReturn: ResultsReturn;
}) {
  const { title } = LEVEL_PAGES[scope];
  const other = OTHER_SCOPE[scope];
  const result = await getIterationLevelsPageData(iterationParam, scope);

  if (!result.ok) {
    return (
      <>
        <BackToResults ret={resultsReturn} />
        <PageHeader title={title} />
        <Card>
          <CardContent>
            <StatusMessage variant="error">{result.message}</StatusMessage>
          </CardContent>
        </Card>
      </>
    );
  }

  const { iteration } = result.data;
  return (
    <>
      <BackToResults ret={resultsReturn} />
      <PageHeader
        title={title}
        description={iteration ? `${iteration.name} · seviye adları ve puan aralıkları` : undefined}
        actions={
          <Link
            href={levelPageHref(other, iteration?.id ?? null, resultsReturn)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {LEVEL_PAGES[other].title}
          </Link>
        }
      />
      {iteration === null ? (
        <Card>
          <CardContent>
            <StatusMessage variant="info">Henüz tanımlı bir program dönemi (iterasyon) yok.</StatusMessage>
          </CardContent>
        </Card>
      ) : (
        <IterationLevelsEditor
          key={`${scope}-${iteration.id}-${result.data.updatedAt ?? ""}`}
          iterationId={iteration.id}
          levels={result.data.levels}
          updatedAt={result.data.updatedAt}
          canEdit={result.data.canEdit}
          onSave={scope === "person" ? savePersonLevelsAction : saveIterationLevelsAction}
        />
      )}
    </>
  );
}
