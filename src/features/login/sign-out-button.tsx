"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/browser";

export function SignOutButton() {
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

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      loading={isSigningOut}
      loadingText="Çıkış yapılıyor…"
      onClick={handleSignOut}
    >
      Çıkış yap
    </Button>
  );
}
