import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { AccessRequestsSection } from "@/features/access-requests/access-requests-section";
import { decideAccessRequestAction } from "@/features/access-requests/actions";
import { getAccessRequestsSectionData } from "@/features/access-requests/data";
import { grantPeerReviewAction, revokePeerReviewAction } from "@/features/peer-review-grants/actions";
import { getPeerReviewGrantsPageData } from "@/features/peer-review-grants/data";
import { PeerReviewGrantsView } from "@/features/peer-review-grants/peer-review-grants-view";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  // Efe (22 Ara): görünen ad "Hesap yetkisi"; URL ve veritabanı adları (peer_review_grants) aynı kalır.
  title: "Hesap Yetkisi",
};

export default function PeerReviewGrantsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Hesap Yetkisi"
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

  const requests = await getAccessRequestsSectionData();

  return (
    <div className="flex flex-col gap-6">
      {requests.ok ? (
        <AccessRequestsSection
          pending={requests.pending}
          decided={requests.decided}
          currentUserId={requests.currentUserId}
          onDecide={decideAccessRequestAction}
        />
      ) : (
        <StatusMessage variant="warning" appearance="box">
          {requests.message}
        </StatusMessage>
      )}
      <PeerReviewGrantsView data={result.data} onGrant={grantPeerReviewAction} onRevoke={revokePeerReviewAction} />
    </div>
  );
}
