import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PeriodForm } from "@/features/period/period-form";
import { getPeriodForEdit } from "@/features/period/period-edit-data";
import { PERIOD_LIST_PATH } from "@/features/period/period-list-filters";

export const metadata: Metadata = {
  title: "Dönemi düzenle",
};

export default function EditPeriodPage({ params }: PageProps<"/donemler/[periodId]/duzenle">) {
  return (
    <div className="flex justify-center">
      {/* The id (address bar) and the data (session + database) are read per
          request, so with cacheComponents they stream in behind Suspense. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <EditPeriodContent params={params} />
      </Suspense>
    </div>
  );
}

async function EditPeriodContent({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  const result = await getPeriodForEdit(periodId);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
        <BackToListLink />
      </MessageCard>
    );
  }

  const { period, sprints, teams } = result.data;
  if (sprints.length === 0 || teams.length === 0) {
    return (
      <MessageCard>
        <p className="text-sm text-muted-foreground">
          Dönemi düzenlemek için önce sprint ve ekip tanımlanmalı.
        </p>
        <BackToListLink />
      </MessageCard>
    );
  }

  return <PeriodForm sprints={sprints} teams={teams} period={period} />;
}

function BackToListLink() {
  return (
    <Link href={PERIOD_LIST_PATH} className="mt-3 inline-block text-sm font-medium underline">
      Dönemlere dön
    </Link>
  );
}

/** Same width and heading as the form card, so the page does not jump between states. */
function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1>Dönemi düzenle</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
