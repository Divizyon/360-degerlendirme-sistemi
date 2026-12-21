import type { Metadata } from "next";

import { TeamDetailPage } from "@/features/results/team-detail-page";

export const metadata: Metadata = {
  title: "Ekip detayı",
};

type PageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sekme?: string | string[] }>;
};

// Opened from the Genel bakış team cards.
export default function OverviewTeamDetailPage({ params, searchParams }: PageProps) {
  return <TeamDetailPage params={params} searchParams={searchParams} section="genel-bakis" />;
}
