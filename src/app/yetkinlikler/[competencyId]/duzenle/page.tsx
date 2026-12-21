import type { Metadata } from "next";
import { Suspense } from "react";

import { CompetencyForm } from "@/features/competencies/competency-form";
import { getCompetencyForEdit } from "@/features/competencies/data";

import { CompetencyMessageCard } from "../../message-card";

export const metadata: Metadata = {
  title: "Yetkinliği düzenle",
};

export default function EditCompetencyPage({ params }: PageProps<"/yetkinlikler/[competencyId]/duzenle">) {
  return (
    <Suspense fallback={<CompetencyMessageCard loading />}>
      <EditCompetencyContent params={params} />
    </Suspense>
  );
}

async function EditCompetencyContent({
  params,
}: {
  params: PageProps<"/yetkinlikler/[competencyId]/duzenle">["params"];
}) {
  const { competencyId } = await params;
  // Checks competencies:update before reading anything.
  const result = await getCompetencyForEdit(competencyId);
  if (!result.ok) return <CompetencyMessageCard message={result.message} />;
  const { id, name, type, description, isActive } = result.data.competency;
  return <CompetencyForm competency={{ id, name, type, description, isActive }} />;
}
