import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { getQuestionBank } from "@/features/question-bank/data";
import { QuestionBankList } from "@/features/question-bank/question-bank-list";
import { parseBankFilter } from "@/features/question-bank/schemas";

export const metadata: Metadata = {
  title: "Soru havuzu",
};

export default function QuestionBankPage({ searchParams }: PageProps<"/soru-havuzu">) {
  return (
    // URL parameters, the session and the database are read per request, so
    // with cacheComponents they stream in behind a Suspense boundary.
    <Suspense
      fallback={
        <MessageCard>
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        </MessageCard>
      }
    >
      <QuestionBankContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QuestionBankContent({
  searchParams,
}: {
  searchParams: PageProps<"/soru-havuzu">["searchParams"];
}) {
  const result = await getQuestionBank(parseBankFilter(await searchParams));

  if (!result.ok) {
    return (
      <MessageCard>
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      </MessageCard>
    );
  }

  return <QuestionBankList page={result.data} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
