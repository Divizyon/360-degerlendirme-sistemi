// Program ve kişi seviyesi belirleme sayfalarının ortak içeriği (Efe, 22 Aralık 2026).
// İki sayfa aynı düzenleyiciyi kullanır; yalnız liste kapsamı (scope), başlık ve kayıt eylemi farklıdır.
// Oturum ve veritabanı istek anında okunur: sayfa bu bileşeni Suspense içinde çizer.
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";

import { saveIterationLevelsAction, savePersonLevelsAction } from "./iteration-levels-actions";
import { getIterationLevelsPageData } from "./iteration-levels-data";
import { IterationLevelsEditor } from "./iteration-levels-editor";
import type { LevelScope } from "./iteration-levels-load";
import { LEVEL_PAGES, levelPageHref, OTHER_SCOPE } from "./level-pages";

export async function LevelsPageContent({ scope, iterationParam }: { scope: LevelScope; iterationParam: number | null }) {
  const { title } = LEVEL_PAGES[scope];
  const other = OTHER_SCOPE[scope];
  const result = await getIterationLevelsPageData(iterationParam, scope);

  if (!result.ok) {
    return (
      <>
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
      <PageHeader
        title={title}
        description={iteration ? `${iteration.name} · seviye adları ve puan aralıkları` : undefined}
        actions={
          <Link
            href={levelPageHref(other, iteration?.id ?? null)}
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
