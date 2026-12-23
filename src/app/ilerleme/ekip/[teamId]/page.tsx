import type { Metadata } from "next";

import { TeamDetailPage } from "@/features/results/team-detail-page";

export const metadata: Metadata = {
  title: "Değerlendirme Takibi: Ekip",
};

type PageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sekme?: string | string[] }>;
};

// Efe (21 Ara): the one team detail page, opened from the Genel bakış cards and the Değerlendirme takibi rows.
export default function ProgressTeamDetailPage({ params, searchParams }: PageProps) {
  return <TeamDetailPage params={params} searchParams={searchParams} />;
}
