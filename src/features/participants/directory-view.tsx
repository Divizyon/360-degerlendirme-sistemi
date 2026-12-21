// Server Component for /katilimcilar directory. Plain GET form works without JS.
import { SearchX, Users } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SoftGetForm } from "@/components/ui-kit/soft-get-form";
import { selectClassName } from "@/features/period/form-styles";
import { cn } from "@/lib/utils";

import {
  buildDirectoryHref,
  buildParticipantDetailHref,
  type ParticipantDirectoryData,
} from "./directory";

export function ParticipantDirectoryView({
  data,
}: {
  data: ParticipantDirectoryData;
}) {
  const filters = {
    iterationId: data.selectedIterationId,
    sprintId: data.selectedSprintId,
    teamId: data.selectedTeamId,
    query: data.searchQuery,
  };
  const hasActiveFilter = Boolean(
    data.searchQuery || data.selectedSprintId || data.selectedTeamId,
  );

  return (
    <section className="space-y-6" aria-labelledby="participants-heading">
      <PageHeader
        title="Katılımcılar"
        titleId="participants-heading"
        description={
          data.selectedIterationName
            ? `${data.selectedIterationName} dönemindeki katılımcılar.`
            : "Değerlendirme dönemlerindeki katılımcılar."
        }
      />

      <SoftGetForm
        action="/katilimcilar"
        role="search"
        aria-label="Katılımcı filtreleri"
        className="flex flex-wrap items-end gap-3"
      >
        {data.selectedIterationId ? (
          <input type="hidden" name="donem" value={data.selectedIterationId} />
        ) : null}

        <div className="min-w-56 flex-1 space-y-1.5 sm:max-w-xs">
          <label htmlFor="participants-search" className="block text-sm font-semibold">
            İsim ara
          </label>
          <Input
            key={data.searchQuery}
            id="participants-search"
            name="ara"
            type="search"
            defaultValue={data.searchQuery}
            placeholder="Ad soyad yazın"
          />
        </div>

        <div className="min-w-52 space-y-1.5">
          <label htmlFor="participants-sprint" className="block text-sm font-semibold">
            Sprint
          </label>
          <select
            key={data.selectedSprintId ?? "all"}
            id="participants-sprint"
            name="sprint"
            defaultValue={data.selectedSprintId ?? ""}
            className={selectClassName}
          >
            <option value="">Bütün sprintler</option>
            {data.sprints.map((sprint) => (
              <option key={sprint.id} value={sprint.id}>
                {sprint.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-52 space-y-1.5">
          <label htmlFor="participants-team" className="block text-sm font-semibold">
            Ekip
          </label>
          <select
            key={data.selectedTeamId ?? "all"}
            id="participants-team"
            name="ekip"
            defaultValue={data.selectedTeamId ?? ""}
            className={selectClassName}
          >
            <option value="">Bütün ekipler</option>
            {data.teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>

        <Button type="submit" variant="secondary">
          Filtrele
        </Button>

        {hasActiveFilter ? (
          <Link
            href={buildDirectoryHref({ iterationId: data.selectedIterationId })}
            className={buttonVariants({ variant: "ghost" })}
          >
            Temizle
          </Link>
        ) : null}
      </SoftGetForm>

      {data.totalInScope === 0 ? (
        <EmptyState
          icon={<Users />}
          titleAs="h2"
          title="Bu dönemde katılımcı yok"
          description="Seçili dönem veya sprintte listelenecek katılımcı bulunmuyor."
        />
      ) : data.participants.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          titleAs="h2"
          title="Eşleşen katılımcı yok"
          description="Arama metnini veya sprint filtresini değiştirip tekrar deneyin."
        />
      ) : data.selectedTeamId ? (
        <ParticipantCardGrid participants={data.participants} filters={filters} />
      ) : (
        <div className="space-y-6">
          {data.groups.map((group) => (
            <section
              key={group.teamId ?? "unassigned"}
              className="space-y-3"
              aria-labelledby={`team-group-${group.teamId ?? "unassigned"}`}
            >
              <h2
                id={`team-group-${group.teamId ?? "unassigned"}`}
                className="text-sm font-semibold text-[var(--text-secondary)]"
              >
                {group.teamName} · {group.participants.length} kişi
              </h2>
              <ParticipantCardGrid
                participants={group.participants}
                filters={filters}
              />
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

function ParticipantCardGrid({
  participants,
  filters,
}: {
  participants: ParticipantDirectoryData["participants"];
  filters: {
    iterationId: string | null;
    sprintId: string | null;
    teamId: string | null;
    query: string;
  };
}) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {participants.map((person) => (
        <li key={person.id}>
          <Link
            href={buildParticipantDetailHref(person.id, filters)}
            className="block rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
          >
            <Card
              className={cn(
                "transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--accent-subtle)]",
              )}
            >
              <CardContent className="flex items-center gap-4">
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--bg-card)] text-sm font-semibold text-[var(--text-primary)]"
                >
                  {person.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--text-primary)]">
                    {person.fullName}
                  </p>
                  {person.teamName ? (
                    <p className="truncate text-sm text-[var(--text-secondary)]">
                      {person.teamName}
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
