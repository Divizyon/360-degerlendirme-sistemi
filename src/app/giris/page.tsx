import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { LoginForm } from "@/features/login/login-form";
import { sanitizeNextPath } from "@/features/login/next-path";
import { requireRole } from "@/lib/auth/guard";
import { AUTH_MESSAGES, ROLES } from "@/lib/auth/roles";

export const metadata: Metadata = {
  title: "Giriş yap",
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <main className="flex flex-1 items-center justify-center py-6">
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
    </main>
  );
}

async function LoginContent({ searchParams }: LoginPageProps) {
  await connection();

  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);

  let initialError: string | undefined;
  let shouldRedirect = false;

  try {
    const auth = await requireRole(ROLES, { audit: { resource: "login" } });
    if (auth.ok) {
      shouldRedirect = true;
    } else if (auth.message === AUTH_MESSAGES.noRole) {
      initialError = AUTH_MESSAGES.noRole;
    }
  } catch (error) {
    console.error("[LoginContent]", error);
  }

  if (shouldRedirect) {
    redirect(nextPath);
  }

  return <LoginForm nextPath={nextPath} initialError={initialError} />;
}
