// Server part of /donemler/yeni?tur=bagimsiz (045): reads the data (program team
// check first) and renders the client screen. The page renders it inside <Suspense>.
import { StatusMessage } from "@/components/ui/status-message";

import { requestedIterationId } from "./create-choice";
import { DraftOpenError } from "./draft-save-status";
import { getDraftFromParams } from "./evaluation-drafts-data";
import type { SearchParams } from "./period-list-filters";
import { isStandaloneCreateRequest } from "./standalone-create";
import { getStandaloneCreate } from "./standalone-create-data";
import { StandaloneCreateView } from "./standalone-create-view";

export { isStandaloneCreateRequest };

export async function StandaloneCreateContent({ params }: { params: SearchParams }) {
  const [result, opened] = await Promise.all([
    getStandaloneCreate(requestedIterationId(params)),
    getDraftFromParams(params, "standalone"),
  ]);
  if (!opened.ok) return <DraftOpenError message={opened.message} />;
  if (!result.ok) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <StatusMessage variant="error" appearance="box">
          {result.message}
        </StatusMessage>
      </div>
    );
  }
  return <StandaloneCreateView data={result.data} draft={opened.draft} />;
}
