"use client";

// TEMPORARY: demo sign-in for POs, to be removed before the showcase.

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getHomePath } from "@/features/login/home-path";
import { ROLE_DISPLAY_LABELS } from "@/features/login/nav-items";
import { AUTH_MESSAGES, ROLES, type Role } from "@/lib/auth/roles";

import { demoLoginAction } from "./actions";

export function DemoLoginButtons() {
  const router = useRouter();
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signInAs(role: Role) {
    setError(null);
    setPendingRole(role);
    try {
      const result = await demoLoginAction(role);
      if (result.ok) {
        router.replace(getHomePath({ status: "ok", role: result.data.role }));
        router.refresh();
        // Buttons stay locked while the role's home page loads.
        return;
      }
      setError(result.message);
    } catch {
      setError(AUTH_MESSAGES.signInFailed);
    }
    setPendingRole(null);
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle as="h2">Demo giriş (deneme hesapları)</CardTitle>
        <CardDescription>
          Ürünü denemek için bir rol seçin. Kendi hesabınızla girmek için
          yukarıdaki formu kullanın.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {error && (
          <StatusMessage variant="error" appearance="box">
            {error}
          </StatusMessage>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((role) => (
            <Button
              key={role}
              type="button"
              variant="ghost"
              className="w-full"
              loading={pendingRole === role}
              loadingText="Giriş yapılıyor…"
              disabled={pendingRole !== null}
              onClick={() => signInAs(role)}
            >
              {ROLE_DISPLAY_LABELS[role]}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
