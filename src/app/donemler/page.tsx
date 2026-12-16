import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { PeriodList } from "@/features/period/period-list";
import { getPeriodList } from "@/features/period/period-list-data";
import {
  parsePeriodListFilters,
  type SearchParams,
} from "@/features/period/period-list-filters";

export const metadata: Metadata = {
  title: "Değerlendirme dönemleri",
};

export default function PeriodsPage({ searchParams }: PageProps<"/donemler">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Değerlendirme dönemleri</h1>
        {/* A link styled as a button: navigation keeps link semantics. */}
        <div className="flex flex-wrap justify-end gap-3">
          <Link href="/envanter-sorulari" className={buttonVariants({ variant: "ghost" })}>
            Envanter soruları
          </Link>
          <Link href="/donemler/yeni" className={buttonVariants()}>
            Yeni dönem
          </Link>
        </div>
      </div>

      {/* Filters and data are read per request (address bar, session,
          database), so with cacheComponents they stream in behind Suspense.
          The heading above stays in the static shell. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodListSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeriodListSection({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const filters = parsePeriodListFilters(await searchParams);
  const result = await getPeriodList(filters);

  if (!result.ok) {
    return (
      <StatusMessage variant="error">
        {result.message}
      </StatusMessage>
    );
  }

  return <PeriodList {...result.data} />;
}
