// Envanter aktarım ekranındaki dönem seçenekleri (envanter dönem yönetimi, AC3).
// Saf fonksiyonlar; Supabase'den okuma load-context.ts'de.
import {
  type DbPeriodStatus,
  type DbResultStatus,
  derivePeriodDisplayStatus,
  getPeriodStatusMeta,
} from "@/lib/status-labels";

export type InventoryPeriodRow = {
  id: string;
  title: string | null;
  sprint_id: number | null;
  team_id: number | null;
  starts_at: string;
  ends_at: string;
  status: DbPeriodStatus;
  result_status: DbResultStatus;
};

type NamedRow = { id: number; name: string };

/** Ekrandaki dönem seçeneği. */
export type InventoryPeriodOption = { id: string; label: string };

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });

/**
 * Seçeneğin adı: başlık, sprint, squad, tarih aralığı ve durum. Eski envanter
 * dönemlerinde sprint ve squad boş olabilir; olmayan parça yazılmaz.
 */
export function toInventoryPeriodOptions(
  periods: readonly InventoryPeriodRow[],
  sprints: readonly NamedRow[],
  teams: readonly NamedRow[],
): InventoryPeriodOption[] {
  const sprintNames = new Map(sprints.map((sprint) => [sprint.id, sprint.name]));
  const teamNames = new Map(teams.map((team) => [team.id, team.name]));
  return periods.map((period) => {
    const parts = [
      period.title?.trim(),
      period.sprint_id === null ? null : sprintNames.get(period.sprint_id),
      period.team_id === null ? null : teamNames.get(period.team_id),
      `${dateFormat.format(new Date(period.starts_at))} – ${dateFormat.format(new Date(period.ends_at))}`,
      getPeriodStatusMeta(derivePeriodDisplayStatus(period.status, period.result_status)).label,
    ];
    return { id: period.id, label: parts.filter(Boolean).join(" · ") };
  });
}

/**
 * Adresteki dönem (dönem ekranından gelindiyse) ya da tek dönem varsa o seçili gelir;
 * birden çoksa kullanıcı seçer, yanlış döneme aktarılmasın.
 */
export function initialPeriodId(periods: readonly InventoryPeriodOption[], requestedId?: unknown): string {
  const requested = periods.find((period) => period.id === requestedId);
  if (requested) return requested.id;
  return periods.length === 1 ? periods[0].id : "";
}
