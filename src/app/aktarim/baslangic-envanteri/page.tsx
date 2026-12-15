import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { BaselineInventoryUploadForm } from "@/features/baseline-inventory-import/upload-form";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Başlangıç envanteri aktarımı",
};

export default function BaselineInventoryImportPage() {
  return (
    <div className="flex justify-center">
      {/* Oturum istek anında okunur; cacheComponents açıkken Suspense içinde olmalı. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <BaselineInventoryImportContent />
      </Suspense>
    </div>
  );
}

async function BaselineInventoryImportContent() {
  await connection();
  // Ekranı gizlemek yetki değildir; Server Action da ayrıca kontrol eder.
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {auth.message}
        </StatusMessage>
      </MessageCard>
    );
  }
  return <BaselineInventoryUploadForm />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-2xl">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
