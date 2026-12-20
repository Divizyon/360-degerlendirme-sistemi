import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, Plus } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { PeriodList } from "@/features/period/period-list";
import { getPeriodList } from "@/features/period/period-list-data";
import {
  parsePeriodListFilters,
  type SearchParams,
} from "@/features/period/period-list-filters";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Değerlendirme dönemleri",
};

export default function PeriodsPage({ searchParams }: PageProps<"/donemler">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Değerlendirme dönemleri"
        description="Sprint bazında açılan değerlendirme dönemlerini planla, yayımla ve takip et."
        actions={
          // Links styled as buttons: navigation keeps link semantics.
          <>
            <Link href="/envanter-sorulari" className={buttonVariants({ variant: "ghost" })}>
              <BookOpen aria-hidden="true" />
              Envanter soruları
            </Link>
            <Link href="/donemler/yeni" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Yeni dönem
            </Link>
          </>
        }
      />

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
  const params = await searchParams;
  const { status, ...sprintAndTeam } = parsePeriodListFilters(params);
  const query = (Array.isArray(params.q) ? params.q[0] : params.q) ?? "";
  // The status is filtered in the view, so the KPI cards and pill counts see every status.
  const result = await getPeriodList(sprintAndTeam);
  // Read after the request data above, so it is request time, not build time.
  const now = new Date();

  if (!result.ok) {
    return (
      <StatusMessage variant="error">
        {result.message}
      </StatusMessage>
    );
  }

  return <PeriodList {...result.data} statusFilter={status} query={query} now={now} />;
}
