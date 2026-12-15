import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { BankQuestionForm } from "@/features/question-bank/bank-question-form";
import { getBankQuestionForEdit } from "@/features/question-bank/data";
import { QUESTION_BANK_PATH } from "@/features/question-bank/schemas";

export const metadata: Metadata = {
  title: "Soruyu düzenle",
};

export default function EditBankQuestionPage({
  params,
}: PageProps<"/soru-havuzu/[questionId]/duzenle">) {
  return (
    <div className="flex justify-center">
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
        <EditBankQuestionContent params={params} />
      </Suspense>
    </div>
  );
}

async function EditBankQuestionContent({
  params,
}: {
  params: PageProps<"/soru-havuzu/[questionId]/duzenle">["params"];
}) {
  const { questionId } = await params;
  const result = await getBankQuestionForEdit(questionId);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
        <Link href={QUESTION_BANK_PATH} className={buttonVariants({ variant: "link" })}>
          Soru havuzuna dön
        </Link>
      </MessageCard>
    );
  }

  return <BankQuestionForm {...result.data} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-2xl">
      <CardContent className="flex flex-col items-start gap-2">{children}</CardContent>
    </Card>
  );
}
