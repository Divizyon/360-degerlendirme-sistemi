"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AUTH_MESSAGES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";

import { verifySignedInRoleAction } from "./actions";
import { loginFormSchema, type LoginFormValues } from "./schemas";

type LoginFormProps = {
  nextPath: string;
  initialError?: string;
};

export function LoginForm({ nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(
    initialError ?? null,
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        const isInvalidCredentials =
          error.code === "invalid_credentials" || error.status === 400;
        setFormError(
          isInvalidCredentials
            ? AUTH_MESSAGES.invalidCredentials
            : AUTH_MESSAGES.signInFailed,
        );
        return;
      }

      const roleCheck = await verifySignedInRoleAction();
      if (!roleCheck.ok) {
        await supabase.auth.signOut();
        setFormError(roleCheck.message);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setFormError(AUTH_MESSAGES.signInFailed);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="font-heading text-2xl leading-[1.2] font-semibold text-foreground">
          Giriş yap
        </h1>
        <CardDescription>
          360° Değerlendirme hesabınıza e-posta ve şifrenizle giriş yapın.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-5">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-field)] border border-[var(--status-error-fg)]/30 bg-[color-mix(in_srgb,var(--status-error-fg),var(--bg-page)_92%)] px-3.5 py-3 text-sm font-medium text-[var(--status-error-fg)]"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <Field>
            <FieldLabel htmlFor="login-email">E-posta</FieldLabel>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="ad.soyad@divizyon.org"
              disabled={isSubmitting}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              {...register("email")}
            />
            <FieldError id="login-email-error">
              {errors.email?.message}
            </FieldError>
          </Field>

          <Field>
            <FieldLabel htmlFor="login-password">Şifre</FieldLabel>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              disabled={isSubmitting}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={
                errors.password ? "login-password-error" : undefined
              }
              {...register("password")}
            />
            <FieldError id="login-password-error">
              {errors.password?.message}
            </FieldError>
          </Field>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              className="w-full sm:w-auto"
              loading={isSubmitting}
              loadingText="Giriş yapılıyor…"
            >
              Giriş yap
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}
