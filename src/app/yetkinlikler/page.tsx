import type { Metadata } from "next";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { CompetenciesPageHeader, CompetencyList } from "@/features/competencies/competency-list";
import { getCompetencyList } from "@/features/competencies/data";
import { parseCompetencyFilter } from "@/features/competencies/schemas";

export const metadata: Metadata = {
  title: "Yetkinlikler",
};

export default function CompetenciesPage({ searchParams }: PageProps<"/yetkinlikler">) {
  return (
    // The address bar, the session and the database are read per request, so
    // with cacheComponents they stream in behind a Suspense boundary.
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <CompetenciesPageHeader />
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        </div>
      }
    >
      <CompetenciesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CompetenciesContent({ searchParams }: { searchParams: PageProps<"/yetkinlikler">["searchParams"] }) {
  const result = await getCompetencyList(parseCompetencyFilter(await searchParams));
  if (!result.ok) {
    return (
      <div className="flex flex-col gap-6">
        <CompetenciesPageHeader />
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </div>
    );
  }
  return <CompetencyList page={result.data} />;
}
