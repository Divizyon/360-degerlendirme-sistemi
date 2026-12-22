// Sunucu tarafı veri kodunun ortak Supabase yardımcıları (360#205 madde 4): tembel client, hata sarmalama
// ve günlük. Normal sunucu client'ı kullanılır; RLS ve veritabanı fonksiyonlarının kontrolleri geçerlidir.
// lib, features'tan import etmez.
import "server-only";

import { createClient } from "./server";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Supabase hatasını `code` korunarak sarar (sunucu günlüğünde görünsün). */
export class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

/** İstek başına tek client: ilk çağrıda kurulur, sonra aynısı döner. */
export function lazyClient() {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

/** Yalnızca sunucu günlüğü; tarayıcıya gitmez. */
export function logTo(label: string) {
  return (error: unknown) => console.error(`[${label}]`, error);
}
