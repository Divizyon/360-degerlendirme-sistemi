// Playwright uçtan uca (E2E) test ayarları. Bkz. docs/test.md bölüm 4.
//
// Testler tests/e2e/ altında, adları *.e2e.ts ile biter. Vitest yalnızca
// *.test.ts / *.spec.ts dosyalarını çalıştırdığı için iki araç karışmaz.
//
// Çalıştırma:
//   npx playwright install chromium      (ilk seferde bir kez)
//   npm run test:e2e                     (E2E_BASE_URL yoksa localhost:3000)
import { defineConfig, devices } from "@playwright/test";

// Supabase adresi, anahtar ve test hesapları .env.local dosyasından okunur.
// Dosya yoksa (örneğin CI) değerler ortam değişkenlerinden gelir.
try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local yok: ortam değişkenleri kullanılır.
}

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.e2e.ts",
  // Testler ortak dev veritabanına yazıyor; aynı anda çalışırlarsa
  // aynı sprint ve ekibi seçip birbirini bozabilirler.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Önce giriş yapılır ve oturumlar tests/e2e/.auth/ altına kaydedilir.
    { name: "giris", testMatch: "**/auth.setup.ts" },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["giris"],
    },
  ],
});
