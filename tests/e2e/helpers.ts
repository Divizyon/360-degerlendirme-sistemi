// E2E testlerinin ortak yardımcıları: oturum dosyaları, Türkiye saatiyle tarih
// üretme, dönem formunu doldurma ve veritabanını kontrol etme.
import path from "node:path";

import { expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const AUTH_DIR = path.join(__dirname, ".auth");
export const PROGRAM_STATE = path.join(AUTH_DIR, "program.json");
export const PARTICIPANT_STATE = path.join(AUTH_DIR, "participant.json");

// Uygulamadaki mesajlar (src/features/period/schemas.ts ve create-period.ts).
// Biri değişirse test kırmızıya döner; bu bilerek böyle.
export const MSG = {
  sprintRequired: "Sprint seçimi zorunludur.",
  teamRequired: "Ekip seçimi zorunludur.",
  startRequired: "Başlangıç tarihi zorunludur.",
  endRequired: "Bitiş tarihi zorunludur.",
  endAfterStart: "Bitiş, başlangıçtan sonra olmalıdır.",
  created: "Dönem taslak olarak oluşturuldu.",
  conflict: "Bu sprint ve ekip için zaten taslak veya açık bir dönem var.",
  forbidden: "Bu işlem için yetkiniz yok.",
} as const;

/** Test verisi olarak kullanılacak sprint ve ekiplerin ad öneki (ortak.sprints, ortak.squads). */
export const TEST_DATA_PREFIX = process.env.E2E_TEST_DATA_PREFIX ?? "Seed";

// ---------- Tarihler (Türkiye saati, UTC+3, yaz saati yok) ----------

const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Türkiye saatinde "bugün"ün tarihi (saat bilgisi atılmış, UTC gece yarısı olarak). */
function todayInTurkey(): Date {
  const shifted = new Date(Date.now() + TR_OFFSET_MS);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

/** Bugünden `days` gün sonrası, Türkiye saatiyle "YYYY-MM-DDTHH:mm" (datetime-local alanı biçimi). */
export function dayFromToday(days: number, time: string): string {
  const day = new Date(todayInTurkey().getTime() + days * DAY_MS);
  return `${day.toISOString().slice(0, 10)}T${time}`;
}

/** Bugünden sonraki ilk `weekday` günü (0 pazar … 5 cuma), Türkiye saatiyle. */
export function nextWeekday(weekday: number, time: string): string {
  const today = todayInTurkey();
  const ahead = ((weekday - today.getUTCDay() + 7) % 7) || 7;
  return dayFromToday(ahead, time);
}

/** "YYYY-MM-DDTHH:mm" + gün sayısı → aynı biçimde yeni tarih. */
export function addDays(dateTimeLocal: string, days: number, time?: string): string {
  const [date, oldTime] = dateTimeLocal.split("T");
  const next = new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS);
  return `${next.toISOString().slice(0, 10)}T${time ?? oldTime}`;
}

/** Türkiye saatindeki "YYYY-MM-DDTHH:mm" değerinin UTC karşılığı (veritabanı böyle saklar). */
export function turkeyToUtcIso(dateTimeLocal: string): string {
  return new Date(`${dateTimeLocal}:00+03:00`).toISOString();
}

// ---------- Dönem formu ----------

export class PeriodFormPage {
  constructor(readonly page: Page) {}

  sprint = () => this.page.locator("#sprintId");
  team = () => this.page.locator("#teamId");
  start = () => this.page.locator("#startsAt");
  end = () => this.page.locator("#endsAt");
  submit = () => this.page.getByRole("button", { name: "Oluştur" });
  success = () => this.page.getByRole("status").filter({ hasText: MSG.created });
  // Next.js sayfaya boş bir role="alert" (route announcer) ekler; yalnızca dolu olanı al.
  alert = () => this.page.getByRole("alert").filter({ hasText: /\S/ });

  async open() {
    // 042: /donemler/yeni is now the choice screen; the wizard is ?tur=sprint.
    await this.page.goto("/donemler/yeni?tur=sprint");
    await expect(this.page.getByText("Yeni değerlendirme dönemi").first()).toBeVisible();
  }

  /**
   * Listedeki seçeneklerin değerleri; ilk boş "Sprint seçin" / "Ekip seçin" hariç.
   * Veritabanında adı "Seed" ile başlayan test sprintleri ve ekipleri varsa
   * yalnızca onlar kullanılır; gerçek squad'lara test dönemi açılmaz.
   */
  async optionValues(select: "sprint" | "team"): Promise<string[]> {
    const options = await (select === "sprint" ? this.sprint() : this.team())
      .locator("option")
      .evaluateAll((items) =>
        items.map((o) => ({ value: (o as HTMLOptionElement).value, label: o.textContent ?? "" })),
      );
    const real = options.filter((o) => o.value !== "");
    const seed = real.filter((o) => o.label.trim().startsWith(TEST_DATA_PREFIX));
    return (seed.length > 0 ? seed : real).map((o) => o.value);
  }

  async fill(values: { sprintId?: string; teamId?: string; startsAt?: string; endsAt?: string }) {
    if (values.sprintId !== undefined) await this.sprint().selectOption(values.sprintId);
    if (values.teamId !== undefined) await this.team().selectOption(values.teamId);
    if (values.startsAt !== undefined) await this.start().fill(values.startsAt);
    if (values.endsAt !== undefined) {
      await this.end().fill(values.endsAt);
      await this.end().blur();
    }
  }

  /** Bir alanın altındaki hata mesajı (formda id="<alan>-error"). */
  fieldError(field: "sprintId" | "teamId" | "startsAt" | "endsAt") {
    return this.page.locator(`#${field}-error`);
  }

  /**
   * Henüz açık dönemi olmayan bir sprint + ekip bulur ve dönemi oluşturur.
   * Ortak dev veritabanında önceki çalışmalardan kalan dönemler olabilir;
   * o yüzden çakışan kombinasyonlar atlanır.
   */
  async createInFreeSlot(startsAt: string, endsAt: string) {
    const sprints = await this.optionValues("sprint");
    const teams = await this.optionValues("team");

    for (const sprintId of sprints) {
      for (const teamId of teams) {
        await this.fill({ sprintId, teamId, startsAt, endsAt });
        await expect(this.submit()).toBeEnabled();
        await this.submit().click();

        const conflictAlert = this.alert().filter({ hasText: MSG.conflict });
        await expect(this.success().or(conflictAlert)).toBeVisible();
        if (await this.success().isVisible()) return { sprintId, teamId };

        // Çakışma: eski uyarı ekranda kalmasın diye sayfayı yeniden aç, sonrakini dene.
        await this.open();
      }
    }
    throw new Error("Boş sprint + ekip kalmadı: dev veritabanındaki eski taslak dönemleri temizleyin.");
  }
}

// ---------- Veritabanı kontrolü ----------

export type PeriodRow = {
  id: string;
  status: string;
  starts_at: string;
  ends_at: string;
  created_by: string | null;
  sprint_id: string | number | null;
  team_id?: string | number | null;
};

/** Program ekibi hesabıyla giriş yapmış bir Supabase istemcisi (RLS geçerli). */
export async function programDb(): Promise<{ db: SupabaseClient; userId: string }> {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data, error } = await db.auth.signInWithPassword({
    email: process.env.E2E_PROGRAM_EMAIL!,
    password: process.env.E2E_PROGRAM_PASSWORD!,
  });
  if (error || !data.user) throw new Error(`Veritabanı için giriş yapılamadı: ${error?.message}`);
  return { db, userId: data.user.id };
}

/** Sprint + ekip için taslak/açık dönemi okur. Aynı anda yalnızca bir tane olabilir. */
export async function findOpenPeriod(db: SupabaseClient, sprintId: string, teamId: string) {
  const { data, error } = await db
    .schema("deg360")
    .from("periods")
    .select("*")
    .eq("sprint_id", sprintId)
    .eq("team_id", teamId)
    .in("status", ["draft", "active"]);
  if (error) throw new Error(`periods tablosu okunamadı: ${error.message}`);
  return data as PeriodRow[];
}

/** Testin oluşturduğu dönemi siler; silinemezse yalnızca uyarı yazar. */
export async function deletePeriod(db: SupabaseClient, id: string) {
  const { error } = await db.schema("deg360").from("periods").delete().eq("id", id);
  if (error) console.warn(`[e2e] Test dönemi silinemedi (${id}): ${error.message}`);
}
