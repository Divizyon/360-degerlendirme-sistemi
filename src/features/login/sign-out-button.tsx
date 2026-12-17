"use client";

import type * as React from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/browser";

type SignOutButtonProps = Omit<React.ComponentProps<"button">, "type" | "children"> & {
  appearance?: "default" | "sidebar" | "sidebar-icon";
};

export function SignOutButton({
  appearance = "default",
  className,
  onClick,
  disabled,
  ...props
}: SignOutButtonProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/giris");
      router.refresh();
    } catch (error) {
      console.error("[SignOutButton]", error);
      setIsSigningOut(false);
    }
  }

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    onClick?.(event);
    if (!event.defaultPrevented) {
      void handleSignOut();
    }
  }

  const isDisabled = Boolean(disabled || isSigningOut);

  if (appearance === "sidebar") {
    return (
      <button
        type="button"
        disabled={isDisabled}
        aria-disabled={isDisabled || undefined}
        aria-busy={isSigningOut || undefined}
        onClick={handleClick}
        className={cn(
          "inline-flex min-h-11 w-full cursor-pointer items-center justify-start gap-3 rounded-[var(--radius-button)] px-3 text-sm font-medium text-[var(--sidebar-foreground)]/70 transition-colors hover:bg-[var(--sidebar-foreground)]/10 hover:text-[var(--sidebar-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] disabled:cursor-not-allowed disabled:opacity-45",
          className,
        )}
        {...props}
      >
        <LogOut className="size-4 shrink-0" aria-hidden="true" />
        <span>{isSigningOut ? "Çıkış yapılıyor…" : "Çıkış yap"}</span>
      </button>
    );
  }

  if (appearance === "sidebar-icon") {
    return (
      <button
        type="button"
        aria-label={isSigningOut ? "Çıkış yapılıyor…" : "Çıkış yap"}
        disabled={isDisabled}
        aria-disabled={isDisabled || undefined}
        aria-busy={isSigningOut || undefined}
        onClick={handleClick}
        className={cn(
          "inline-flex size-11 cursor-pointer items-center justify-center rounded-[var(--radius-button)] text-[var(--sidebar-foreground)]/70 transition-colors hover:bg-[var(--sidebar-foreground)]/10 hover:text-[var(--sidebar-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] disabled:cursor-not-allowed disabled:opacity-45",
          className,
        )}
        {...props}
      >
        <LogOut className="size-4 shrink-0" aria-hidden="true" />
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      loading={isSigningOut}
      loadingText="Çıkış yapılıyor…"
      disabled={isDisabled}
      onClick={handleClick}
      className={className}
      {...props}
    >
      Çıkış yap
    </Button>
  );
}
