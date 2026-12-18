import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { grantPeerReviewAction, revokePeerReviewAction } from "@/features/peer-review-grants/actions";
import { getPeerReviewGrantsPageData } from "@/features/peer-review-grants/data";
import { PeerReviewGrantsView } from "@/features/peer-review-grants/peer-review-grants-view";
import { PageHeader } from "@/features/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Akran inceleme yetkisi",
};

export default function PeerReviewGrantsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Akran inceleme yetkisi"
        description="Program ekibinden kimlerin akran değerlendirme kayıtlarını inceleyebileceğini yönet."
      />

      {/* Oturum ve veritabanı istek anında okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            Yükleniyor…
          </p>
        }
      >
        <PeerReviewGrantsContent />
      </Suspense>
    </div>
  );
}

async function PeerReviewGrantsContent() {
  const result = await getPeerReviewGrantsPageData();

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return (
    <PeerReviewGrantsView data={result.data} onGrant={grantPeerReviewAction} onRevoke={revokePeerReviewAction} />
  );
}
