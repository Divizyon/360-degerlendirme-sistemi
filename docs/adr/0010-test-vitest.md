# ADR-0010: Birim testler için Vitest

**Tarih:** 2026-11-25
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Test ve QA

## Durum
Kabul edildi. Uçtan uca test aracı: Playwright (2026-12-08)

## Bağlam
Program kuralına göre test edilmemiş iş PR'a giremez. En riskli yerler sonuç hesaplama, yetki kuralları ve dönem durum geçişleri.

## Karar
Birim testler Vitest ile yazılır ve her PR'da CI'da çalışır. Testler kodun yanında durur (ör. `features/period/period.test.ts`). Sonuç hesaplama `results/` içinde saf fonksiyon olarak yazılır, böylece testler veritabanına bağlanmadan çalışır. Öncelik sonuç hesaplama, yetki kuralları ve dönem durum geçişlerindedir.

Uçtan uca testler Playwright ile yazılır (Tech Lead onayı, 2026-12-08; gerekçe [test.md bölüm 4](../test.md#4-uçtan-uca-test-aracı)). Testler `tests/e2e/` klasöründe, `*.e2e.ts` adıyla durur ve şimdilik yerelde çalışır (`npm run test:e2e`). CI'a eklenmesi ayrı bir iştir; yeri ve sıklığı Tech Lead ve DevOps ile belirlenir. Kodu henüz yazılmamış bir AC'nin testi `test.fixme` ile işaretlenir, `dev`'e kırmızı test girmez.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Yalnızca elle test:** Her PR'da tekrarlanamaz, hata kaçar.
- **Uçtan uca testle başlamak:** Kurulumu ağır. Birim testler önce gelir; uçtan uca testler ekranlar oturdukça eklenir.
- **Cypress (uçtan uca):** Bir testte tek kullanıcıyla çalışır. 360'ın temel akışı birden fazla rol içerdiği için Playwright seçildi.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Hesaplama hataları PR aşamasında yakalanır.
- **Neyi zorlaştırıyor:** Her task için test yazma süresi gerekir.

## Sahibi
Tech Lead (Ahmet Özçelik) + QA (Hacer Dur)
