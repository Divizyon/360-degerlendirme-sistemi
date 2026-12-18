import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getSearchPageData } from "@/features/search/data";
import { SEARCH_QUERY_PARAM } from "@/features/search/search";
import { SearchView } from "@/features/search/search-view";

export const metadata: Metadata = {
  title: "Arama",
};

export default function SearchPage({ searchParams }: PageProps<"/arama">) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      {/* Adres, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchContent({ searchParams }: Pick<PageProps<"/arama">, "searchParams">) {
  const params = await searchParams;
  const result = await getSearchPageData(params[SEARCH_QUERY_PARAM]);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return <SearchView results={result.data} />;
}
