// Program ve kişi seviyesi belirleme sayfalarının ortak içeriği (Efe, 22 Aralık 2026).
// İki sayfa aynı düzenleyiciyi kullanır; yalnız liste kapsamı (scope), başlık ve kayıt eylemi farklıdır.
// Oturum ve veritabanı istek anında okunur: sayfa bu bileşeni Suspense içinde çizer.
import Link from "next/link";
import { BackLink } from "@/components/ui-kit/back-link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";

import { saveIterationLevelsAction, savePersonLevelsAction } from "./iteration-levels-actions";
import { getIterationLevelsPageData } from "./iteration-levels-data";
import { IterationLevelsEditor } from "./iteration-levels-editor";
import { IterationLevelsTable } from "./iteration-levels-table";
import type { LevelScope } from "./iteration-levels-load";
import { LEVEL_PAGES, levelPageHref, OTHER_SCOPE, type ResultsReturn, resultsBackHref } from "./level-pages";

/** Kişi sayfasındaki "← Sonuçlara dön" ile aynı görünüm (Efe, 22 Ara). */
function BackToResults({ ret }: { ret: ResultsReturn }) {
  return (
    <BackLink href={resultsBackHref(ret)}>Sonuçlara dön</BackLink>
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

  // Direktör yalnız okur: "belirleme" başlığı ve diğer listeye geçiş düğmesi düzenleme çağrıştırmasın (Efe, 23 Ara).
  const { iteration, canEdit } = result.data;
  return (
    <>
      <BackToResults ret={resultsReturn} />
      <PageHeader
        title={canEdit ? title : LEVEL_PAGES[scope].readOnlyTitle}
        description={iteration ? iteration.name : undefined}
        actions={
          canEdit ? (
            <Link
              href={levelPageHref(other, iteration?.id ?? null, resultsReturn)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {LEVEL_PAGES[other].title}
            </Link>
          ) : undefined
        }
      />
      {iteration === null ? (
        <Card>
          <CardContent>
            <StatusMessage variant="info">Henüz tanımlı bir program dönemi (iterasyon) yok.</StatusMessage>
          </CardContent>
        </Card>
      ) : !canEdit ? (
        <IterationLevelsTable levels={result.data.levels} />
      ) : (
        <IterationLevelsEditor
          key={`${scope}-${iteration.id}-${result.data.updatedAt ?? ""}`}
          iterationId={iteration.id}
          levels={result.data.levels}
          updatedAt={result.data.updatedAt}
          onSave={scope === "person" ? savePersonLevelsAction : saveIterationLevelsAction}
        />
      )}
    </>
  );
}
