import type { Metadata } from "next";
import { Suspense } from "react";

import { CompetencyForm } from "@/features/competencies/competency-form";
import { getCompetencyList } from "@/features/competencies/data";
import { DEFAULT_COMPETENCY_FILTER, COMPETENCY_MESSAGES } from "@/features/competencies/schemas";

import { CompetencyMessageCard } from "../message-card";

export const metadata: Metadata = {
  title: "Yeni yetkinlik",
};

export default function NewCompetencyPage() {
  return (
    <Suspense fallback={<CompetencyMessageCard loading />}>
      <NewCompetencyContent />
    </Suspense>
  );
}

async function NewCompetencyContent() {
  // The page gate: role and read permission; the create button and the action check create.
  const result = await getCompetencyList(DEFAULT_COMPETENCY_FILTER);
  if (!result.ok) return <CompetencyMessageCard message={result.message} />;
  if (!result.data.canCreate) return <CompetencyMessageCard message={COMPETENCY_MESSAGES.forbidden} />;
  return <CompetencyForm competency={null} />;
}
