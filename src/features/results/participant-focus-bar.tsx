// Tek kişinin sonucu gösterilirken üstteki satır: "Geri dön" ve kimin gösterildiği.
import { BackLink } from "@/components/ui-kit/back-link";

import { allResultsHref } from "./participant-focus";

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
      <BackLink href={returnPath ?? allResultsHref(periodId)}>Geri dön</BackLink>
      <p className="text-sm text-[var(--text-secondary)]">Yalnızca {name} gösteriliyor.</p>
    </div>
  );
}
