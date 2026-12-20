// Program team (Tribe) members and their job titles, from the Tribe organization
// chart (17 Nov 2026). ortak.users has no job-title column, so the titles are a
// fixed mapping by email. The order here is the chart's order.
// If a title column is added in divizyon-veri, read it from there and remove this file.

export type ProgramTeamTitle = { email: string; title: string };

export const PROGRAM_TEAM_TITLES: readonly ProgramTeamTitle[] = [
  { email: "tribe-00@example.com", title: "Tribe Lead · Teknik Liderlik" },
  { email: "tribe-48@example.com", title: "Program Operasyonları ve Topluluk" },
  { email: "tribe-49@example.com", title: "Teknik ve Operasyonel Destek" },
  { email: "tribe-50@example.com", title: "Yönetici Asistanı ve Operasyonel Destek" },
];
