// Tek kişinin sonucu gösterilirken üstteki satır: "Geri dön" ve kimin gösterildiği.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { allResultsHref } from "./participant-focus";

const BACK_LINK_CLASS =
  "inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export function ParticipantFocusBar({
  periodId,
  name,
  returnPath = null,
}: {
  periodId: string;
  name: string;
  /** Page the user came from (`?geri=`). Without it "Geri dön" opens the period's results page. */
  returnPath?: string | null;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Link href={returnPath ?? allResultsHref(periodId)} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        Geri dön
      </Link>
      <p className="text-sm text-[var(--text-secondary)]">Yalnızca {name} gösteriliyor.</p>
    </div>
  );
}
