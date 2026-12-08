# ADR-0009: CI için GitHub Actions, dağıtım için Vercel

**Tarih:** 2026-11-26
**Karar veren:** DevOps (Taha Mehmet Barut); Vercel takımı program ekibinde
**Kaynak:** 360° Tech Stack ve Mimari → CI/CD Pipeline, Deploy, Ortamlar

## Durum
Kabul edildi (geri alma yöntemi önerildi, onay bekliyor)

## Bağlam
Kodu yapay zekâ ürettiği için hataların insan yerine araçla yakalanması gerekiyor. Sunucu yönetecek kimse yok. Demo ortamı her zaman güncel olmalı.

## Karar
Her PR'da GitHub Actions şu sırayla çalışır: `npm ci` → lint → typecheck → build → test (Vitest). Dört squad için ortak standarttır. Dağıtım Vercel'dedir: yalnızca `dev` ve `main` deploy alır (`vercel.json`), `main` otomatik olarak demoya çıkar. Feature dalları ve PR'lar kendiliğinden önizleme açmaz. Ortamlar: Yerel ve Önizleme `dev` veritabanına, Demo `demo` veritabanına bağlanır. Secret key geliştiriciye verilmez, yalnızca Vercel ve GitHub Secrets'ta durur; `.env.local` Git'e girmez.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Kendi sunucumuzda yayın:** Sunucu yönetimi gerekir, ekipte bunun için kimse yok.
- **Elle kontrol / elle dağıtım:** Hata kaçar, demo güncel kalmaz.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Kırmızı PR birleşemez. `dev`'e giren her değişiklik test ortamında görülür.
- **Neyi zorlaştırıyor:** Tech Lead ve DevOps Vercel'de viewer olduğu için acil geri almayı program ekibi yapar.

## Güncelleme (2026-12-08)
Vercel takımı Hobby planında; dört proje günde toplam 100 deploy hakkını paylaşıyor. Her dalın her push'u deploy aldığı için kota doluyordu ("Deployment rate limited"). Bu yüzden `vercel.json` ile deploy yalnızca `dev` ve `main`'e açıldı. PR önizlemesi gerekirse etiketle tetiklenen ayrı bir akış eklenecek (örnek: Marketplace #70).

## Sahibi
DevOps (Taha Mehmet Barut)
