// Envanter dönemlerinin sprintleri (yalnız ad için). Kullanıcının oturumuyla okunur (RLS);
// görülemeyen dönemin satırı gelmez, ekran o zaman "Envanter 1" gibi bir ad gösterir.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

export async function readPeriodSprints(client: ServerClient, periodIds: readonly string[]) {
  const periods = await client.schema("deg360").from("periods").select("id, sprint_id").in("id", [...periodIds]);
  if (periods.error) throw periods.error;
  const sprintIds = [...new Set(periods.data.flatMap((row) => (row.sprint_id === null ? [] : [row.sprint_id])))];
  if (sprintIds.length === 0) return [];
  const sprints = await client.schema("ortak").from("sprints").select("id, name, starts_on").in("id", sprintIds);
  if (sprints.error) throw sprints.error;
  const byId = new Map(sprints.data.map((row) => [row.id, row]));
  return periods.data.flatMap((row) => {
    const sprint = row.sprint_id === null ? undefined : byId.get(row.sprint_id);
    return sprint ? [{ period_id: row.id, sprint_name: sprint.name, starts_on: sprint.starts_on }] : [];
  });
}
