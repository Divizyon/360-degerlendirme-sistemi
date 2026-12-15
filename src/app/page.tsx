import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { getHomePath } from "@/features/login/home-path";
import { getCurrentRole } from "@/lib/auth/guard";

// "/" has no content of its own: it sends each person to their first page.
export default function Home() {
  return (
    // The session is read per request, so with cacheComponents it runs behind Suspense.
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yükleniyor…
        </p>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}

async function HomeRedirect(): Promise<never> {
  await connection();
  redirect(getHomePath(await getCurrentRole()));
}
