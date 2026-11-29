# ADR-0009: CI için GitHub Actions, dağıtım için Vercel

**Tarih:** 2026-11-26
**Karar veren:** DevOps (Taha Mehmet Barut); Vercel takımı program ekibinde
**Kaynak:** 360° Tech Stack ve Mimari → CI/CD Pipeline, Deploy, Ortamlar

## Durum
Kabul edildi (geri alma yöntemi önerildi, onay bekliyor)

## Bağlam
Kodu yapay zekâ ürettiği için hataların insan yerine araçla yakalanması gerekiyor. Sunucu yönetecek kimse yok. Demo ortamı her zaman güncel olmalı.

## Karar
Her PR'da GitHub Actions şu sırayla çalışır: `npm ci` → lint → typecheck → build → test (Vitest). Dört squad için ortak standarttır. Dağıtım Vercel'dedir: her PR önizleme linki alır, `main` otomatik olarak demoya çıkar. Ortamlar: Yerel ve Önizleme `dev` veritabanına, Demo `demo` veritabanına bağlanır. Secret key geliştiriciye verilmez, yalnızca Vercel ve GitHub Secrets'ta durur; `.env.local` Git'e girmez.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Kendi sunucumuzda yayın:** Sunucu yönetimi gerekir, ekipte bunun için kimse yok.
- **Elle kontrol / elle dağıtım:** Hata kaçar, demo güncel kalmaz.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Kırmızı PR birleşemez. Her PR'ın çalışan hâli önizlemede görülür.
- **Neyi zorlaştırıyor:** Tech Lead ve DevOps Vercel'de viewer olduğu için acil geri almayı program ekibi yapar.

## Sahibi
DevOps (Taha Mehmet Barut)
