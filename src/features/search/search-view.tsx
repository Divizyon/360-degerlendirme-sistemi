// /arama sayfası görünümü (plan §1.4): başlık, arama formu, gruplar, boş durum ve kısa sorgu uyarısı.
import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";

import type { SearchResults } from "./load-search";
import { SearchResultList } from "./result-list";
import {
  MAX_QUERY_LENGTH,
  SEARCH_MESSAGES,
  SEARCH_QUERY_PARAM,
} from "./search";

export function SearchView({ results }: { results: SearchResults }) {
  const { check, groups } = results;
  const query = check.status === "empty" ? "" : check.query;
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={
          check.status === "ok" ? `“${check.query}” için sonuçlar` : "Arama"
        }
        description={
          check.status === "ok"
            ? `${total} sonuç · yalnız görme yetkin olanlar listelenir`
            : "Kişi, ekip, soru ya da dönem ara"
        }
      />

      <form method="get" role="search" className="flex max-w-xl gap-2">
        <Input
          type="search"
          name={SEARCH_QUERY_PARAM}
          defaultValue={query}
          maxLength={MAX_QUERY_LENGTH}
          aria-label="Arama"
          placeholder="Kişi, ekip ya da soru ara…"
        />
        <Button type="submit">Ara</Button>
      </form>

      {check.status === "tooShort" ? (
        <StatusMessage variant="info">{SEARCH_MESSAGES.tooShort}</StatusMessage>
      ) : check.status === "tooLong" ? (
        <StatusMessage variant="info">{SEARCH_MESSAGES.tooLong}</StatusMessage>
      ) : check.status === "ok" && groups.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          role="status"
          title="Sonuç yok"
          description={SEARCH_MESSAGES.empty}
        />
      ) : check.status === "ok" ? (
        <Card>
          <CardContent>
            <SearchResultList groups={groups} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
