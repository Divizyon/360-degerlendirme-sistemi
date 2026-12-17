"use client";

// US 9.2.2: kişi detayında aynı ekipteki başka bir üyeye geçiş. Seçim o üyenin sayfasını açar.
import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { Field, FieldLabel } from "@/components/ui/field";
import { selectClassName } from "@/features/period/form-styles";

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
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();

  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="uye-sec">Başka bir üyeye geç</FieldLabel>
      <select
        id="uye-sec"
        value={selectedId}
        onChange={(event) => {
          const id = event.target.value;
          startOpening(() => router.push(memberDetailHref(id, groupKey)));
        }}
        className={selectClassName}
      >
        {members.map((member) => (
          <option key={member.participantId} value={member.participantId}>
            {member.name}
          </option>
        ))}
      </select>
      {isOpening && (
        <p role="status" className="text-sm text-[var(--text-secondary)]">
          Yükleniyor…
        </p>
      )}
    </Field>
  );
}
