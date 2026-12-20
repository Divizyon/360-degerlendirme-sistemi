// A person's page (EK 3): who they are, their kind, squad, role, sprints and how
// many evaluations they are part of (numbers only). "Düzenle" and "Sil" for the
// program team; no "Sil" on one's own page.
import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";

import { DeletePersonButton } from "./delete-person-button";
import { editPersonHref, PARTICIPANTS_PATH } from "./paths";
import {
  fullName,
  initials,
  PERSON_KIND_LABELS,
  SQUAD_ROLE_LABELS,
  type PersonDetail,
} from "./roster";

const EMPTY = "—";

const dayFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "UTC" });

/** "2026-12-20" → "20 Ara 2026"; other text is shown as it is. */
export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? day : dayFormat.format(date);
}

export function PersonDetailView({
  detail,
  canEdit = false,
  canDelete = false,
  notice = null,
}: {
  detail: PersonDetail;
  canEdit?: boolean;
  /** False on one's own page (and for people without the right). */
  canDelete?: boolean;
  /** Success message after an action (e.g. "Değişiklikler kaydedildi."). */
  notice?: string | null;
}) {
  const { person } = detail;
  const name = fullName(person);
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "E-posta", value: person.email },
    {
      label: "Squad",
      value: detail.squads.length > 0 ? detail.squads.map((squad) => squad.name).join(", ") : EMPTY,
    },
    { label: "Rol", value: detail.squadRole ? SQUAD_ROLE_LABELS[detail.squadRole] : EMPTY },
    {
      label: "Katılım tarihi",
      value:
        detail.squads.length > 0 ? detail.squads.map((squad) => formatDay(squad.joinedOn)).join(", ") : EMPTY,
    },
    {
      label: "Durum",
      value: person.isActive ? <Badge variant="success">Aktif</Badge> : <Badge variant="neutral">Pasif</Badge>,
    },
  ];
  if (detail.title) rows.splice(1, 0, { label: "Unvan", value: detail.title });

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={PARTICIPANTS_PATH}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Katılımcılar
      </Link>

      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[var(--bg-inverse)] text-lg font-semibold text-[var(--text-on-inverse)]"
        >
          {initials(person)}
        </span>
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1>{name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {detail.kind ? <Badge variant="info">{PERSON_KIND_LABELS[detail.kind]}</Badge> : null}
            {detail.title ? <span className="text-sm text-[var(--text-secondary)]">{detail.title}</span> : null}
          </div>
        </div>
        {canEdit || canDelete ? (
          <div className="ml-auto flex flex-wrap items-center gap-2.5">
            {canEdit ? (
              <Link href={editPersonHref(person.id)} className={buttonVariants({ variant: "secondary" })}>
                <Pencil aria-hidden="true" />
                Düzenle
              </Link>
            ) : null}
            {canDelete ? <DeletePersonButton userId={person.id} name={name} /> : null}
          </div>
        ) : null}
      </div>

      {notice ? <StatusMessage variant="success">{notice}</StatusMessage> : null}

      <SectionCard as="h2" title="Bilgiler">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[180px_1fr]">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-sm font-semibold text-[var(--text-secondary)]">{row.label}</dt>
              <dd className="min-w-0 break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <SectionCard as="h2" title="Sprintler" description="Kişinin katılımcı olduğu sprintler.">
        {detail.sprints.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {detail.sprints.map((sprint) => (
              <li key={sprint}>
                <Badge variant="neutral">{sprint}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[var(--text-secondary)]">Sprint üyeliği yok.</p>
        )}
      </SectionCard>

      <SectionCard as="h2" title="Değerlendirmeler" description="Yalnızca sayı gösterilir.">
        {detail.assignmentCounts ? (
          <dl className="grid grid-cols-2 gap-5 sm:max-w-md">
            <div>
              <dt className="text-sm text-[var(--text-secondary)]">Değerlendirdiği</dt>
              <dd className="font-heading text-[length:var(--font-size-h2)] font-semibold tabular-nums">
                {detail.assignmentCounts.asRater}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-[var(--text-secondary)]">Değerlendirildiği</dt>
              <dd className="font-heading text-[length:var(--font-size-h2)] font-semibold tabular-nums">
                {detail.assignmentCounts.asRatee}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-[var(--text-secondary)]">Değerlendirme sayıları okunamadı.</p>
        )}
      </SectionCard>
    </div>
  );
}
