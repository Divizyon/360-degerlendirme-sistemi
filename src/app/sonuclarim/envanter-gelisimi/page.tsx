import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getMyInventoryProgressData } from "@/features/results/my-inventory-progress-data";
import {
  INVENTORY_GROUP_PARAM,
  MyInventoryProgressView,
} from "@/features/results/my-inventory-progress-view";

export const metadata: Metadata = {
  title: "Envanter Gelişimi",
};

type SearchParams = Record<string, string | string[] | undefined>;

export default function MyInventoryProgressPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      {/* Query, session, and database queries run per request behind Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <Card>
            <CardContent>
              <p role="status" className="text-sm text-muted-foreground">
                Yükleniyor…
              </p>
            </CardContent>
          </Card>
        }
      >
        <MyInventoryProgressContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyInventoryProgressContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const result = await getMyInventoryProgressData(query[INVENTORY_GROUP_PARAM]);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return <MyInventoryProgressView data={result.data} />;
}
