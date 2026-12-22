// /donemler/yeni?tur=envanter (047): puts the inventory question list (the
// inventory-questions feature) into the period feature's wizard. Kept in the app
// layer because a feature may not import another feature's data code (AGENTS.md §4).
// Both loaders check the program team role before reading anything.
import { ListChecksIcon } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { getQuestionSetPageData } from "@/features/inventory-questions/data";
import { questionSetHref, QUESTION_SET_PATH } from "@/features/inventory-questions/question-set";
import { QuestionSetView } from "@/features/inventory-questions/question-set-view";
import { requestedIterationId } from "@/features/period/create-choice";
import { DraftOpenError } from "@/features/period/draft-save-status";
import { getDraftFromParams } from "@/features/period/evaluation-drafts-data";
import { getInventoryCreate } from "@/features/period/inventory-create-data";
import { InventoryCreateScreen } from "@/features/period/inventory-create-view";
import type { SearchParams } from "@/features/period/period-list-filters";

export async function InventoryCreateContent({ params }: { params: SearchParams }) {
  const [result, opened] = await Promise.all([
    getInventoryCreate(requestedIterationId(params)),
    getDraftFromParams(params, "inventory"),
  ]);
  if (!opened.ok) return <DraftOpenError message={opened.message} />;
  if (!result.ok) return <ErrorBox message={result.message} />;

  const iteration = result.data.iteration;
  const questions = iteration === null ? null : await getQuestionSetPageData(iteration.id);
  if (questions !== null && !questions.ok) return <ErrorBox message={questions.message} />;

  const list = questions?.data.questions ?? [];
  return (
    <InventoryCreateScreen
      data={result.data}
      draft={opened.draft}
      questionCount={list.length}
      editQuestionsHref={iteration === null ? QUESTION_SET_PATH : questionSetHref(iteration.id)}
      questionsSlot={
        list.length > 0 ? (
          <QuestionSetView questions={list} />
        ) : (
          <EmptyState
            titleAs="h3"
            icon={<ListChecksIcon />}
            title="Envanter soruları tanımlanmadı"
            description="Bu dönem için envanter soru seti yok. “Soruları düzenle” ile soruları tanımlayın."
          />
        )
      }
    />
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="w-full max-w-4xl">
      <StatusMessage variant="error" appearance="box">
        {message}
      </StatusMessage>
    </div>
  );
}
