import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { BankQuestionForm } from "@/features/question-bank/bank-question-form";
import { getNewBankQuestion } from "@/features/question-bank/data";
import { QUESTION_BANK_PATH } from "@/features/question-bank/schemas";

export const metadata: Metadata = {
  title: "Yeni soru",
};

export default function NewBankQuestionPage() {
  return (
    <div>
      {/* The session and the database are read per request, so with
          cacheComponents they stream in behind a Suspense boundary. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <NewBankQuestionContent />
      </Suspense>
    </div>
  );
}

async function NewBankQuestionContent() {
  // Checks the create permission on the bank before reading anything.
  const result = await getNewBankQuestion();

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
        <Link href={QUESTION_BANK_PATH} className={buttonVariants({ variant: "link" })}>
          Soru havuzuna dön
        </Link>
      </MessageCard>
    );
  }

  return <BankQuestionForm question={null} competencies={result.data.competencies} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="mx-auto w-full max-w-4xl">
      <CardContent className="flex flex-col items-start gap-2">{children}</CardContent>
    </Card>
  );
}
