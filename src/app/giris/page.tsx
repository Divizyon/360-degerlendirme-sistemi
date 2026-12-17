import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { DemoLoginSection } from "@/features/demo-login/demo-login-section";
import { LoginForm } from "@/features/login/login-form";
import { sanitizeNextPath } from "@/features/login/next-path";
import { getCurrentRole } from "@/lib/auth/guard";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

export const metadata: Metadata = {
  title: "Giriş yap",
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <div className="flex flex-1 items-center justify-center py-6">
      {/* Per-request session and query params stream inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <Card className="w-full max-w-md">
            <CardContent>
              <p role="status" className="text-sm text-muted-foreground">
                Yükleniyor…
              </p>
            </CardContent>
          </Card>
        }
      >
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function LoginContent({ searchParams }: LoginPageProps) {
  await connection();

  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);

  let initialError: string | undefined;
  let shouldRedirect = false;

  // Only decides what to show; getCurrentRole does not write to audit_log.
  // The logged check runs once, in verifySignedInRoleAction after sign-in.
  try {
    const current = await getCurrentRole();
    if (current.status === "ok") {
      shouldRedirect = true;
    } else if (current.status === "no-role") {
      initialError = AUTH_MESSAGES.noRole;
    }
  } catch (error) {
    console.error("[LoginContent]", error);
  }

  if (shouldRedirect) {
    redirect(nextPath);
  }

  return (
    <div className="flex w-full max-w-md flex-col gap-5">
      <LoginForm nextPath={nextPath} initialError={initialError} />
      {/* TEMPORARY: demo sign-in, remove before the showcase. */}
      <DemoLoginSection />
    </div>
  );
}
