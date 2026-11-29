# ADR-0002: Ayrı backend yok, sunucu işleri Next.js içinde

**Tarih:** 2026-11-27
**Karar veren:** Teknik Liderlik (Teknik Altyapı Kararları)
**Kaynak:** 360° Tech Stack ve Mimari → Sistem Mimarisi

## Durum
Kabul edildi

## Bağlam
Ekip küçük ve süre kısa. Yazılacak ve işletilecek parça sayısı az olmalı. Hassas işler (hesaplama, dosya aktarımı, yetki kontrolü) tarayıcıda çalışmamalı.

## Karar
Ayrı bir backend servisi yazılmaz. Sunucu işleri Next.js sunucu tarafında (Server Component, Server Action, gerekirse Route Handler) çalışır. Next.js dışında çalışması gereken işler için Supabase Edge Function kullanılır. Hesaplama ve dosya aktarımı tarayıcıda yapılmaz.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Ayrı backend (ayrı API servisi):** Ek repo, ek deploy ve ek bakım demek. "Az parça" ilkesine ters.
- **İşleri tarayıcıda yapmak:** Tarayıcıya giden veri gösterilmese bile görülebilir. Gizlilik kuralı (F3.2) bozulur.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Tek uygulama, tek deploy. Hassas veri tarayıcıya gitmez.
- **Neyi zorlaştırıyor:** Uzun süren işler için Edge Function gerekir. Her Server Action'ın yetki kontrolünü kendisi yapması gerekir.

## Sahibi
Tech Lead (Ahmet Özçelik)

> Not: Verinin hangi yapıyla okunup yazılacağı ayrıntısı "Klasör yapısı, veri erişimi, hata ve yükleme durumları" ADR'sinde ele alınır.
