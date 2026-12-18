"use client";

import { Suspense, use } from "react";
import { Lock } from "lucide-react";

type PeerReviewLockVariant = "sidebar" | "rail" | "mobile-sheet";

type PeerReviewLockProps = {
  accessPromise: Promise<boolean>;
  variant: PeerReviewLockVariant;
};

function PeerReviewLockInner({ accessPromise, variant }: PeerReviewLockProps) {
  const hasAccess = use(accessPromise);
  if (hasAccess) return null;

  if (variant === "rail") {
    return (
      <>
        <Lock aria-hidden="true" className="absolute top-1 right-1 size-3 opacity-60" />
        <span className="sr-only"> (yetki gerekli)</span>
      </>
    );
  }

  return (
    <span data-peer-review-lock className="ml-auto inline-flex shrink-0 items-center opacity-50">
      <Lock aria-hidden="true" className="size-3.5" />
      <span className="sr-only"> (yetki gerekli)</span>
    </span>
  );
}

/** Lock icon for menu items that need peer-review access (prototype); streams without blocking the menu. */
export function PeerReviewLock({ accessPromise, variant }: PeerReviewLockProps) {
  return (
    <Suspense fallback={null}>
      <PeerReviewLockInner accessPromise={accessPromise} variant={variant} />
    </Suspense>
  );
}
