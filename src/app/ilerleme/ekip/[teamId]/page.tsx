import type { Metadata } from "next";

import { TeamDetailPage } from "@/features/results/team-detail-page";

export const metadata: Metadata = {
  title: "Değerlendirme takibi: ekip",
};

type PageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sekme?: string | string[] }>;
};

// Efe (21 Ara): the Genel bakış team detail, opened from the Değerlendirme takibi team rows.
export default function ProgressTeamDetailPage({ params, searchParams }: PageProps) {
  return <TeamDetailPage params={params} searchParams={searchParams} section="ilerleme" />;
}
