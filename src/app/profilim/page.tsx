import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { SignOutButton } from "@/features/login/sign-out-button";
import { getProfilePageData } from "@/features/profile/data";
import { ProfileView } from "@/features/profile/profile-view";

export const metadata: Metadata = {
  title: "Profilim",
};

export default function ProfilePage() {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      {/* Oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  const result = await getProfilePageData();

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return <ProfileView data={result.data} signOutAction={<SignOutButton />} />;
}
