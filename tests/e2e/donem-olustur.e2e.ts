// T1.1.1-01 – Manuel değerlendirme dönemi oluşturma (US 1.1.1 / US 1.1.5)
// ClickUp: https://app.clickup.com/t/z8r3fe9hyd
//
// Her test bir kabul kriterine (AC) bağlıdır; test adı hangi AC'yi denediğini söyler.
// Kırmızı bir test = karşılanmayan bir AC. Bilinen eksikler testin başında yazılı.
import { expect, test, type Page } from "@playwright/test";

import {
  MSG,
  PARTICIPANT_STATE,
  PROGRAM_STATE,
  PeriodFormPage,
  addDays,
  dayFromToday,
  deletePeriod,
  findOpenPeriod,
  nextWeekday,
  programDb,
  turkeyToUtcIso,
} from "./helpers";

// Testin oluşturduğu dönemler test bitince silinir, dev veritabanı kirlenmesin.
const createdIds: string[] = [];

async function rememberCreated(sprintId: string, teamId: string) {
  const { db } = await programDb();
  const rows = await findOpenPeriod(db, sprintId, teamId);
  for (const row of rows) createdIds.push(row.id);
  return rows;
}

test.afterAll(async () => {
  if (createdIds.length === 0) return;
  const { db } = await programDb();
  for (const id of createdIds.splice(0)) await deletePeriod(db, id);
});

test.describe("Program ekibi", () => {
  test.use({ storageState: PROGRAM_STATE });

  let form: PeriodFormPage;
  test.beforeEach(async ({ page }) => {
    form = new PeriodFormPage(page);
    await form.open();
  });

  test("AC1: boş alanlarda uyarı çıkar, Oluştur butonu pasif kalır", async () => {
    await expect(form.submit()).toBeDisabled();

    // Her alana girip çık (kullanıcının Tab ile gezmesi gibi).
    for (const field of [form.sprint(), form.team(), form.start(), form.end()]) {
      await field.focus();
      await field.blur();
    }

    await expect(form.fieldError("sprintId")).toHaveText(MSG.sprintRequired);
    await expect(form.fieldError("teamId")).toHaveText(MSG.teamRequired);
    await expect(form.fieldError("startsAt")).toHaveText(MSG.startRequired);
    await expect(form.fieldError("endsAt")).toHaveText(MSG.endRequired);
    await expect(form.submit()).toBeDisabled();
  });

  test("AC1: tek bir alan boşken de Oluştur pasif kalır", async () => {
    const [sprintId] = await form.optionValues("sprint");
    const [teamId] = await form.optionValues("team");
    const startsAt = dayFromToday(3, "14:00");
    const endsAt = addDays(startsAt, 2, "23:59");

    // Ekip hariç her şey dolu.
    await form.fill({ sprintId, startsAt, endsAt });
    await expect(form.submit()).toBeDisabled();

    // Ekip de seçilince aktifleşir.
    await form.fill({ teamId });
    await expect(form.submit()).toBeEnabled();
  });

  test("AC3: bitiş başlangıçtan önceyse kayıt yapılmaz", async () => {
    const startsAt = dayFromToday(3, "14:00");
    await form.fill({
      sprintId: (await form.optionValues("sprint"))[0],
      teamId: (await form.optionValues("team"))[0],
      startsAt,
      endsAt: addDays(startsAt, -1),
    });

    await expect(form.fieldError("endsAt")).toHaveText(MSG.endAfterStart);
    await expect(form.submit()).toBeDisabled();
  });

  test("AC3: bitiş başlangıçla aynı andaysa kayıt yapılmaz", async () => {
    const startsAt = dayFromToday(3, "14:00");
    await form.fill({
      sprintId: (await form.optionValues("sprint"))[0],
      teamId: (await form.optionValues("team"))[0],
      startsAt,
      endsAt: startsAt,
    });

    await expect(form.fieldError("endsAt")).toHaveText(MSG.endAfterStart);
    await expect(form.submit()).toBeDisabled();
  });

  // BİLİNEN EKSİK (08.12.2026): Kodda varsayılan bitiş hesaplanmıyor.
  // test.fixme bu testi atlatır; dev'e kırmızı test girmez (Tech Lead kararı).
  // Özellik gelince "fixme" kaldırılır ve test normal çalışır.
  test.fixme("US 1.1.5 AC2: cuma başlangıçta varsayılan bitiş çarşamba 23:59 gelir", async () => {
    const friday = nextWeekday(5, "10:00");
    await form.fill({ startsAt: friday });

    // Cuma + 3 iş günü = pazartesi, salı, çarşamba → çarşamba 23:59.
    await expect(form.end()).toHaveValue(addDays(friday, 5, "23:59"));

    // Program ekibi varsayılanı değiştirebilmeli.
    const custom = addDays(friday, 4, "18:00");
    await form.end().fill(custom);
    await expect(form.end()).toHaveValue(custom);
  });

  test("AC5: dönem Taslak olarak kaydedilir, saat Türkiye saatine göre saklanır", async () => {
    const startsAt = dayFromToday(3, "14:00");
    const endsAt = addDays(startsAt, 5, "23:59");

    const { sprintId, teamId } = await form.createInFreeSlot(startsAt, endsAt);
    await expect(form.success()).toBeVisible();
    // Başarılı kayıttan sonra form temizlenir.
    await expect(form.sprint()).toHaveValue("");

    const rows = await rememberCreated(sprintId, teamId);
    expect(rows, "Bu sprint ve ekip için tam bir taslak dönem olmalı").toHaveLength(1);

    const [period] = rows;
    const { userId } = await programDb();
    expect(period.status).toBe("draft");
    expect(period.created_by).toBe(userId);
    // 14:00 Türkiye saati = 11:00 UTC. Veritabanı UTC saklar.
    expect(new Date(period.starts_at).toISOString()).toBe(turkeyToUtcIso(startsAt));
    expect(new Date(period.ends_at).toISOString()).toBe(turkeyToUtcIso(endsAt));
  });

  // Çakışmada "Mevcut dönemi gör" bağlantısı, dönem listesini o sprint ve ekiple
  // süzülmüş olarak açar (dönem detay sayfası henüz yok).
  test("AC4: aynı sprint ve ekip için ikinci dönem açılamaz, farklı ekip için açılır", async () => {
    const startsAt = dayFromToday(4, "09:00");
    const endsAt = addDays(startsAt, 5, "23:59");

    const { sprintId, teamId } = await form.createInFreeSlot(startsAt, endsAt);
    await rememberCreated(sprintId, teamId);

    // Aynı sprint + ekip ile tekrar dene.
    await form.open();
    await form.fill({ sprintId, teamId, startsAt, endsAt });
    await form.submit().click();
    await expect(form.alert()).toContainText(MSG.conflict);

    const { db } = await programDb();
    expect(await findOpenPeriod(db, sprintId, teamId), "İkinci kayıt oluşmamalı").toHaveLength(1);

    const existingLink = form.alert().getByRole("link", { name: "Mevcut dönemi gör" });
    await expect(existingLink, "Mevcut döneme bağlantı gösterilmeli").toBeVisible();
    await expect(existingLink).toHaveAttribute(
      "href",
      `/donemler?sprint=${sprintId}&team=${teamId}`,
    );

    // Aynı sprint, farklı ekip: engellenmemeli.
    const otherTeams = (await form.optionValues("team")).filter((t) => t !== teamId);
    test.skip(otherTeams.length === 0, "Dev veritabanında tek ekip var; farklı ekip denenemiyor.");

    let createdForOtherTeam = false;
    for (const otherTeam of otherTeams) {
      await form.open();
      await form.fill({ sprintId, teamId: otherTeam, startsAt, endsAt });
      await form.submit().click();
      await expect(form.success().or(form.alert())).toBeVisible();
      if (await form.success().isVisible()) {
        await rememberCreated(sprintId, otherTeam);
        createdForOtherTeam = true;
        break;
      }
    }
    expect(createdForOtherTeam, "Aynı sprintte başka bir ekip için dönem açılabilmeli").toBe(true);
  });
});

test.describe("Yetki (güvenlik)", () => {
  async function expectNoForm(page: Page, message: string) {
    await page.goto("/donemler/yeni");
    // Next.js'in boş route announcer'ı da role="alert" taşır; dolu olanı al.
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText(message);
    await expect(page.locator("#sprintId")).toHaveCount(0);
  }

  test.describe("katılımcı", () => {
    test.skip(!process.env.E2E_PARTICIPANT_EMAIL, "Katılımcı hesabı tanımlı değil (E2E_PARTICIPANT_*).");
    test.use({ storageState: PARTICIPANT_STATE });

    test("program ekibinde olmayan kullanıcı formu göremez", async ({ page }) => {
      await expectNoForm(page, MSG.forbidden);
    });
  });

  test.describe("oturum açmamış", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("giriş yapmamış kullanıcı formu göremez", async ({ page }) => {
      await expectNoForm(page, "Bu işlem için giriş yapmalısınız.");
    });
  });
});
