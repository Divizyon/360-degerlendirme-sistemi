import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PeriodForm } from "@/features/period/period-form";
import { getPeriodFormOptions } from "@/features/period/period-form-options";

export const metadata: Metadata = {
  title: "Yeni değerlendirme dönemi",
};

export default function NewPeriodPage() {
  return (
    <div className="flex justify-center">
      {/* The lists are read per request (session + database), so with
          cacheComponents they must stream in behind a Suspense boundary. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <NewPeriodContent />
      </Suspense>
    </div>
  );
}

async function NewPeriodContent() {
  const result = await getPeriodFormOptions();

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  const { sprints, teams } = result.data;
  if (sprints.length === 0 || teams.length === 0) {
    return (
      <MessageCard>
        <p className="text-sm text-muted-foreground">
          Dönem oluşturmak için önce sprint ve ekip tanımlanmalı.
        </p>
      </MessageCard>
    );
  }

  return <PeriodForm sprints={sprints} teams={teams} />;
}

/** Same width and heading as the form card, so the page does not jump between states. */
function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1>Yeni değerlendirme dönemi</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
