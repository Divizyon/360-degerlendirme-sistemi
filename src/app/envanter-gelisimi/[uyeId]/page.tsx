import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getMemberInventoryDetail } from "@/features/mentor-inventory-progress/data";
import { parseParam } from "@/features/mentor-inventory-progress/load-inventory-progress";
import { MemberDetailView } from "@/features/mentor-inventory-progress/member-detail-view";
import { ANSWER_PARAM, CHANGED_ANSWERS, GROUP_PARAM } from "@/features/mentor-inventory-progress/paths";

export const metadata: Metadata = {
  title: "Üye Envanter Gelişimi",
};

export default function MemberInventoryPage({ params, searchParams }: PageProps<"/envanter-gelisimi/[uyeId]">) {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      {/* URL, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <MemberInventoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MemberInventoryContent({
  params,
  searchParams,
}: Pick<PageProps<"/envanter-gelisimi/[uyeId]">, "params" | "searchParams">) {
  const [{ uyeId }, query] = await Promise.all([params, searchParams]);
  const result = await getMemberInventoryDetail(uyeId, parseParam(query[GROUP_PARAM]));

  if (!result.ok) {
    return (
      <>
        <h1>Üye Envanter Gelişimi</h1>
        <Card>
          <CardContent>
            <StatusMessage variant="error">{result.message}</StatusMessage>
          </CardContent>
        </Card>
      </>
    );
  }

  return <MemberDetailView data={result.data} onlyChanged={parseParam(query[ANSWER_PARAM]) === CHANGED_ANSWERS} />;
}
