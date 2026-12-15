import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getQuestionImportOptions } from "@/features/question-import/load-options";
import { QuestionImportForm } from "@/features/question-import/question-import-form";

export const metadata: Metadata = {
  title: "Toplu soru yükleme",
};

export default function QuestionImportPage() {
  return (
    <div className="flex justify-center">
      {/* The lists depend on the signed-in person, so with cacheComponents
          they stream in behind a Suspense boundary. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <QuestionImportContent />
      </Suspense>
    </div>
  );
}

async function QuestionImportContent() {
  const result = await getQuestionImportOptions();

  if (!result.ok) {
    return (
      <MessageCard>
        <h1 className="mb-2 font-semibold">Toplu soru yükleme</h1>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  return (
    <QuestionImportForm
      periods={result.data.periods}
      exampleCompetency={result.data.exampleCompetency}
    />
  );
}

/** Same width as the form card, so the page does not jump between states. */
function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-xl">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
