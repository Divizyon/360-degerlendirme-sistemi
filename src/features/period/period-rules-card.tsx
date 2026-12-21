// "Süre ve kurallar" card, shared by the period page and the sprint page.
// The numbers come from the code constants, so the text cannot drift.
import { MIN_ANONYMOUS_RATER_COUNT } from "@/features/results/result-rows";
import { SectionCard } from "@/components/ui-kit/section-card";
import { getPeriodStatusMeta } from "@/lib/status-labels";

import { MAX_EXTENSION_BUSINESS_DAYS } from "./extend-period";

export function PeriodRulesCard() {
  const label = (status: "closed" | "approved" | "published") => getPeriodStatusMeta(status).label;
  return (
    <SectionCard as="h2" title="Süre ve kurallar">
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
        <li>Açık dönemin süresi en fazla {MAX_EXTENSION_BUSINESS_DAYS} iş günü uzatılabilir.</li>
        <li>
          Akran sonucu en az {MIN_ANONYMOUS_RATER_COUNT} farklı kişi değerlendirmediyse katılımcıya gösterilmez.
        </li>
        <li>Atama taslak dönemde eklenir ve çıkarılır; açık dönemde yalnızca çıkarılabilir.</li>
        <li>
          Sonuçlar dönem kapanınca hesaplanır, sonra sırasıyla {label("closed")} → {label("approved")} →{" "}
          {label("published")} olur. Yayımlanan sonuç yayından kaldırılabilir.
        </li>
      </ul>
    </SectionCard>
  );
}
