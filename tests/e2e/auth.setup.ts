// Testlerden önce bir kez çalışır: test hesaplarıyla Supabase'e giriş yapar ve
// oturum çerezlerini tests/e2e/.auth/ altına kaydeder. Uygulamada henüz giriş
// sayfası olmadığı için giriş, uygulamanın kendi kullandığı @supabase/ssr ile
// yapılır; böylece çerezlerin adı ve biçimi uygulamanın beklediğiyle aynıdır.
//
// Gerekli değişkenler (.env.local):
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
//   E2E_PROGRAM_EMAIL, E2E_PROGRAM_PASSWORD          program ekibi hesabı
//   E2E_PARTICIPANT_EMAIL, E2E_PARTICIPANT_PASSWORD  sıradan katılımcı (isteğe bağlı)
import { mkdir, writeFile } from "node:fs/promises";

import { test as setup, expect } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";

import { AUTH_DIR, PARTICIPANT_STATE, PROGRAM_STATE } from "./helpers";

type CookieToSet = {
  name: string;
  value: string;
  options: { path?: string; maxAge?: number; sameSite?: string | boolean; httpOnly?: boolean };
};

async function signInAndSave(email: string, password: string, file: string, baseURL: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  expect(url, "NEXT_PUBLIC_SUPABASE_URL .env.local içinde yok").toBeTruthy();
  expect(key, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY .env.local içinde yok").toBeTruthy();

  const jar = new Map<string, CookieToSet>();
  const supabase = createServerClient(url!, key!, {
    cookies: {
      getAll: () => [...jar.values()].map(({ name, value }) => ({ name, value })),
      setAll: (cookies: CookieToSet[]) => {
        for (const cookie of cookies) jar.set(cookie.name, cookie);
      },
    },
  });

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  expect(error, `${email} ile giriş yapılamadı: ${error?.message}`).toBeNull();

  const site = new URL(baseURL);
  const now = Math.floor(Date.now() / 1000);
  const cookies = [...jar.values()]
    .filter(({ value }) => value !== "")
    .map(({ name, value, options }) => ({
      name,
      value,
      domain: site.hostname,
      path: options.path ?? "/",
      expires: options.maxAge ? now + options.maxAge : -1,
      httpOnly: options.httpOnly ?? false,
      secure: site.protocol === "https:",
      sameSite: "Lax" as const,
    }));
  expect(cookies.length, "Giriş sonrası oturum çerezi oluşmadı").toBeGreaterThan(0);

  await mkdir(AUTH_DIR, { recursive: true });
  await writeFile(file, JSON.stringify({ cookies, origins: [] }, null, 2));
}

setup("program ekibi hesabıyla giriş", async ({ baseURL }) => {
  const email = process.env.E2E_PROGRAM_EMAIL;
  const password = process.env.E2E_PROGRAM_PASSWORD;
  expect(email && password, "E2E_PROGRAM_EMAIL ve E2E_PROGRAM_PASSWORD gerekli").toBeTruthy();
  await signInAndSave(email!, password!, PROGRAM_STATE, baseURL!);
});

setup("katılımcı hesabıyla giriş", async ({ baseURL }) => {
  const email = process.env.E2E_PARTICIPANT_EMAIL;
  const password = process.env.E2E_PARTICIPANT_PASSWORD;
  if (!email || !password) {
    // Hesap yoksa boş bir oturum dosyası yazılır; yetki testi kendini atlar.
    await mkdir(AUTH_DIR, { recursive: true });
    await writeFile(PARTICIPANT_STATE, JSON.stringify({ cookies: [], origins: [] }));
    setup.skip(true, "Katılımcı hesabı tanımlı değil; yetki testi atlanacak.");
  }
  await signInAndSave(email!, password!, PARTICIPANT_STATE, baseURL!);
});
