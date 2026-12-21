import type { Metadata } from "next";
import { Suspense } from "react";

import { CompetencyDetail } from "@/features/competencies/competency-detail";
import { getCompetencyDetail } from "@/features/competencies/data";

import { CompetencyMessageCard } from "../message-card";

export const metadata: Metadata = {
  title: "Yetkinlik",
};

export default function CompetencyDetailPage({ params }: PageProps<"/yetkinlikler/[competencyId]">) {
  return (
    <Suspense fallback={<CompetencyMessageCard loading />}>
      <CompetencyDetailContent params={params} />
    </Suspense>
  );
}

async function CompetencyDetailContent({ params }: { params: PageProps<"/yetkinlikler/[competencyId]">["params"] }) {
  const { competencyId } = await params;
  const result = await getCompetencyDetail(competencyId);
  if (!result.ok) return <CompetencyMessageCard message={result.message} />;
  return <CompetencyDetail detail={result.data} />;
}
