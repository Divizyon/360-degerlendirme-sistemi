// "Ekipler" adımı (Efe, 22 Ara): Dönem → Sprint → Ekip. Sihirbaz seçili sprintlerin ekiplerini (squad) listeler;
// varsayılan hepsi seçilidir, kaldırılanlar `excludedSquadKeys` olarak tutulur (yeni seçilen sprintin ekipleri
// böylece kendiliğinden seçili gelir). Yalnız seçili ekipler için dönem oluşur.
// Saf: seçim → ownSquads'a göre süzülmüş sprintler; Atamalar, Kontrol, sayı ve kayıt bu süzülmüş listeyi kullanır.

import { ownSquads, type WizardSprint } from "./sprint-wizard";

/** Bir sprintteki bir ekibin anahtarı: "122:3". */
export function squadKey(sprintId: number, teamId: number): string {
  return `${sprintId}:${teamId}`;
}

/** Sprintin seçilebilir ekipleri: sihirbazın dönem oluşturduğu ekipler (ownSquads, 042 EK 8). */
export function squadOptions(sprint: Pick<WizardSprint, "name" | "squads">): WizardSprint["squads"] {
  return ownSquads(sprint);
}

/** Sprintleri yalnız seçili ekipleriyle döndürür (ekip sırası korunur). */
export function applySquadSelection<T extends Pick<WizardSprint, "id" | "name" | "squads">>(
  sprints: readonly T[],
  excludedKeys: readonly string[],
): T[] {
  const excluded = new Set(excludedKeys);
  return sprints.map((sprint) => ({
    ...sprint,
    squads: squadOptions(sprint).filter((squad) => !excluded.has(squadKey(sprint.id, squad.teamId))),
  }));
}

/** Ekibi olduğu hâlde hiçbiri seçilmemiş sprintler ("Devam et" ve kayıt bunlarla kapanır). */
export function sprintsWithoutSquads<T extends Pick<WizardSprint, "id" | "name" | "squads">>(
  sprints: readonly T[],
  excludedKeys: readonly string[],
): T[] {
  const selected = applySquadSelection(sprints, excludedKeys);
  return sprints.filter((sprint, index) => squadOptions(sprint).length > 0 && selected[index].squads.length === 0);
}

/** Bir ekibi seçer ya da kaldırır. */
export function toggleSquad(excludedKeys: readonly string[], key: string): string[] {
  return excludedKeys.includes(key) ? excludedKeys.filter((item) => item !== key) : [...excludedKeys, key];
}

/** Sprintin bütün ekipleri seçili mi. */
export function allSquadsSelected(sprint: Pick<WizardSprint, "id" | "name" | "squads">, excludedKeys: readonly string[]): boolean {
  return squadOptions(sprint).every((squad) => !excludedKeys.includes(squadKey(sprint.id, squad.teamId)));
}

/** "Tümünü seç" / "Seçimi kaldır" (sprint başına): hepsi seçiliyse hepsini kaldırır, değilse hepsini seçer. */
export function toggleAllSquads(
  sprint: Pick<WizardSprint, "id" | "name" | "squads">,
  excludedKeys: readonly string[],
): string[] {
  const keys = squadOptions(sprint).map((squad) => squadKey(sprint.id, squad.teamId));
  const rest = excludedKeys.filter((key) => !keys.includes(key));
  return allSquadsSelected(sprint, excludedKeys) ? [...rest, ...keys] : rest;
}

/** Taslaktan gelen anahtarlardan yalnız bugün var olan sprint ve ekiplere ait olanlar. */
export function knownSquadKeys(
  sprints: readonly Pick<WizardSprint, "id" | "name" | "squads">[],
  keys: readonly string[],
): string[] {
  const known = new Set(sprints.flatMap((sprint) => squadOptions(sprint).map((squad) => squadKey(sprint.id, squad.teamId))));
  return [...new Set(keys)].filter((key) => known.has(key));
}
