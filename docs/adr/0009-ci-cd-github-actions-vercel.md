# ADR-0009: CI için GitHub Actions, dağıtım için Vercel

**Tarih:** 2026-11-26
**Karar veren:** DevOps (Taha Mehmet Barut); Vercel takımı program ekibinde
**Kaynak:** 360° Tech Stack ve Mimari → CI/CD Pipeline, Deploy, Ortamlar

## Durum
Kabul edildi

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

## Güncelleme (2026-12-10): geri alma yöntemi
Demoda hatalı bir yayın olursa iki adım birlikte yapılır:

1. **Hızlı geri alma:** Program ekibi Vercel'de **Instant Rollback** ile demoyu bir önceki yayına döndürür. Tech Lead ve DevOps viewer olduğu için bu adımı program ekibi yapar.
2. **Kalıcı geri alma:** Hatalı commit `dev`'de `git revert` ile geri alınır, PR açılır, sonra `dev` → `main` release PR'ı birleşir.

Yalnızca 1. adım yetmez: hatalı kod dalda kalır ve bir sonraki release'te demoya geri gelir. Yalnızca 2. adım yavaştır: CI ve release bitene kadar demo bozuk kalır. Hata küçükse ve demo o sırada gösterilmiyorsa Tech Lead 1. adımı atlayıp doğrudan düzeltmeyi release etmeye karar verebilir.

Kod geri alınınca veritabanı geri alınmaz. Bu yüzden veritabanı değişiklikleri bir önceki sürümün koduyla da çalışacak şekilde yapılır; veritabanında geri alma gerekirse `divizyon-veri`'de yeni bir migration yazılır. Adımlar: [`docs/devops.md`](../devops.md) → Geri alma. Yöntem Günlük projesiyle aynıdır.

## Güncelleme (2026-12-13): demo veritabanı
Karar bölümündeki "Demo `demo` veritabanına bağlanır" cümlesi geçerli değil. Ayrı bir demo veritabanı yok: dört projenin ortak kullandığı tek bir Supabase var, 360'ın tabloları orada `deg360` şemasında. Test ve demo aynı veritabanını kullanır; demoda yapılan değişiklik test ortamına da yansır. Ortamlar: [`docs/devops.md`](../devops.md) → Ortamlar.

## Sahibi
DevOps (Taha Mehmet Barut)
