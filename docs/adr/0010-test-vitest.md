# ADR-0010: Birim testler için Vitest

**Tarih:** 2026-11-25
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Test ve QA

## Durum
Kabul edildi (uçtan uca test aracı karar bekliyor)

## Bağlam
Program kuralına göre test edilmemiş iş PR'a giremez. En riskli yerler sonuç hesaplama, yetki kuralları ve dönem durum geçişleri.

## Karar
Birim testler Vitest ile yazılır ve her PR'da CI'da çalışır. Testler kodun yanında durur (ör. `features/period/period.test.ts`). Sonuç hesaplama `results/` içinde saf fonksiyon olarak yazılır, böylece testler veritabanına bağlanmadan çalışır. Öncelik sonuç hesaplama, yetki kuralları ve dönem durum geçişlerindedir. Uçtan uca test aracı henüz seçilmedi.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Yalnızca elle test:** Her PR'da tekrarlanamaz, hata kaçar.
- **Uçtan uca testle başlamak:** Kurulumu ağır. Gerekip gerekmediğine Tech Lead ve QA karar verecek.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Hesaplama hataları PR aşamasında yakalanır.
- **Neyi zorlaştırıyor:** Her task için test yazma süresi gerekir.

## Sahibi
Tech Lead (Ahmet Özçelik) + QA (Hacer Dur)
