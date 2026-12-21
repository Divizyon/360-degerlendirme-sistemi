// Değerlendirme takibi team page (Efe, 21 Ara): pure helpers, callable from the server page and the
// client view ("use client" files cannot export functions the server calls).

import { teamFilterKey, type OverallCompletionData, type ParticipantTeamGroup } from "./completion";

/** The team page of Değerlendirme takibi, keeping the selected (program) period. */
export function participationTeamPath(teamKey: string, periodId: string): string {
  return `/ilerleme/ekip/${encodeURIComponent(teamKey)}?donem=${encodeURIComponent(periodId)}`;
}

/** Back to Değerlendirme takibi with the same period. */
export function participationPath(periodId: string): string {
  return `/ilerleme?donem=${encodeURIComponent(periodId)}`;
}

/** The team of `teamKey` in the loaded data; null when the period has no such team. */
export function findParticipationTeam(
  data: OverallCompletionData,
  teamKey: string,
): { team: OverallCompletionData["teamCompletions"][number]; group: ParticipantTeamGroup | null } | null {
  const team = data.teamCompletions.find((item) => teamFilterKey(item.teamId) === teamKey);
  if (!team || !data.selectedPeriod) return null;
  const group = data.participantsByTeam.find((item) => teamFilterKey(item.teamId) === teamKey) ?? null;
  return { team, group };
}
