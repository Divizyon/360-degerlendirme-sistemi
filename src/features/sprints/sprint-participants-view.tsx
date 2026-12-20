// "Sprint katılımcıları" page body (050 EK 1). Server-rendered; the picker and
// the remove buttons are small client parts.
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";

import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import type { SprintParticipantsData } from "./load-sprint-detail";
import { ParticipantPicker } from "./participant-picker";
import { sprintListHref } from "./paths";
import { RemoveParticipantButton } from "./remove-participant-button";

const BACK_LINK_CLASS =
  "inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

const SECTION_CLASS =
  "flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5";

export function SprintParticipantsView({ sprint, participants, candidates, canAdd, canRemove }: SprintParticipantsData) {
  return (
    <>
      <Link href={sprintListHref(sprint.iterationId)} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        Sprintler
      </Link>
      <PageHeader
        title={`${sprint.name} · Katılımcılar`}
        description="Sprintin katılımcıları, sprintle aynı adlı ekibin (squad) aktif üyeleridir. Çıkarılan kişinin kaydı silinmez; ayrılış tarihi yazılır."
      />

      {canAdd ? (
        <section aria-labelledby="add-participants-title" className={SECTION_CLASS}>
          <h2 id="add-participants-title" className="text-h3">
            Katılımcı ekle
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Aktif kişiler listelenir; mentor, program ekibi ve direktör rolündekiler katılımcı olamaz.
          </p>
          <ParticipantPicker sprintId={sprint.id} candidates={candidates} />
        </section>
      ) : null}

      <section aria-labelledby="participants-title" className="flex flex-col gap-3">
        <h2 id="participants-title" className="text-h3">
          Katılımcılar ({participants.length})
        </h2>
        {participants.length === 0 ? (
          <EmptyState
            icon={<Users />}
            titleAs="h3"
            title="Bu sprintte henüz katılımcı yok."
            description={canAdd ? "Yukarıdan kişi seçip ekleyin." : "Katılımcılar eklendiğinde burada listelenir."}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ad soyad</TableHead>
                <TableHead>Rol</TableHead>
                {canRemove ? <TableHead className="text-right">İşlem</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {participants.map((person) => (
                <TableRow key={person.id}>
                  <TableCell>{person.fullName}</TableCell>
                  <TableCell>{person.roleLabel}</TableCell>
                  {canRemove ? (
                    <TableCell className="text-right">
                      <RemoveParticipantButton sprintId={sprint.id} userId={person.id} fullName={person.fullName} />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}
