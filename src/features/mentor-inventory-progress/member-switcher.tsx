// US 9.2.2: kişi detayında aynı ekipteki başka bir üyeye geçiş. Seçim o üyenin sayfasını açar.
// Efe (23 Ara, rol revizesi): program ekibi sayfalarındaki seçicilerle aynı görünüm (PeriodSelect: etiket solda,
// seçim tetikleyicide, liste onay işaretli); seçenekler bağlantıdır.
import { PeriodSelect } from "@/components/ui-kit/period-select";

import { memberDetailHref } from "./paths";

export function MemberSwitcher({
  members,
  selectedId,
  groupKey,
}: {
  members: { participantId: string; name: string }[];
  selectedId: string;
  groupKey: string;
}) {
  return (
    <PeriodSelect
      label="Üye"
      selectedId={selectedId}
      options={members.map((member) => ({
        id: member.participantId,
        label: member.name,
        href: memberDetailHref(member.participantId, groupKey),
      }))}
    />
  );
}
