// Tek kişinin sonucu gösterilirken üstteki satır: gelinen sayfaya dönüş, "Tüm ekibi göster" ve kimin gösterildiği.
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";

import { allResultsHref } from "./participant-focus";

const NAV_LINK_CLASS =
  "inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export function ParticipantFocusBar({
  periodId,
  name,
  returnPath = null,
}: {
  periodId: string;
  name: string;
  /** Page the user came from (`?geri=`); without it only "Tüm ekibi göster" is shown. */
  returnPath?: string | null;
}) {
  return (
    <div className="flex flex-col gap-1">
      <nav aria-label="Sonuç gezinmesi" className="flex flex-wrap items-center gap-x-5">
        {returnPath && (
          <Link href={returnPath} className={NAV_LINK_CLASS}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Geri dön
          </Link>
        )}
        <Link href={allResultsHref(periodId)} className={NAV_LINK_CLASS}>
          {returnPath ? (
            <Users aria-hidden="true" className="size-4" />
          ) : (
            <ArrowLeft aria-hidden="true" className="size-4" />
          )}
          Tüm ekibi göster
        </Link>
      </nav>
      <p className="text-sm text-[var(--text-secondary)]">Yalnızca {name} gösteriliyor.</p>
    </div>
  );
}
