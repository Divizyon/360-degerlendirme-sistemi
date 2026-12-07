# Uçtan uca (E2E) testler

Playwright ile tarayıcıda gerçek kullanıcı gibi çalışan testler. Plan: `docs/test.md` bölüm 4.

## İlk kurulum (bir kez)

```bash
npm install
npx playwright install chromium
```

`.env.local` dosyasına Supabase değerlerini ve test hesaplarını yaz (`.env.example` dosyasına bak):

| Değişken | Ne |
|---|---|
| `E2E_BASE_URL` | Test edilecek adres. Boşsa `http://localhost:3000`. PR önizleme linki de olur. |
| `E2E_PROGRAM_EMAIL` / `E2E_PROGRAM_PASSWORD` | Program ekibi yetkisi olan test hesabı |
| `E2E_PARTICIPANT_EMAIL` / `E2E_PARTICIPANT_PASSWORD` | Sıradan katılımcı hesabı (yoksa yetki testi atlanır) |

## Çalıştırma

```bash
npm run dev            # ayrı bir terminalde (localhost'ta test ediyorsan)
npm run test:e2e       # tüm E2E testleri
npx playwright test --ui          # testleri adım adım izleyerek çalıştır
npx playwright show-report        # son çalışmanın raporu
```

## Kurallar

- Dosya adı `*.e2e.ts` ile biter (Vitest `*.test.ts` dosyalarını çalıştırır, karışmasın).
- Her test adı hangi AC'yi denediğini yazar. Kırmızı test = karşılanmayan AC.
- Bilinen bir eksik yüzünden kırmızı kalan test, başında `BİLİNEN EKSİK` notu taşır.
- Testin oluşturduğu kayıtlar test sonunda silinir.
- Sabit bekleme (`waitForTimeout`) kullanılmaz.

## Testler

| Dosya | Task | Not |
|---|---|---|
| `donem-olustur.e2e.ts` | T1.1.1-01 Manuel dönem oluşturma | US 1.1.5 AC2 (varsayılan bitiş) ve AC4 (mevcut döneme bağlantı) şu an eksik olduğu için 2 test kırmızı |
