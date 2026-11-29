# Mimari Karar Kayıtları (ADR)

Bu klasör 360° Değerlendirme projesinde alınan önemli teknik kararları tutar. Her kayıt kararı, bağlamını, değerlendirilen seçenekleri ve kararın sonuçlarını yazar. Review'da bir kararın gerekçesi buradan gösterilir.

## Yeni ADR nasıl eklenir?
1. `0000-template.md` dosyasını kopyala.
2. Sıradaki numarayla adlandır: `0013-kisa-baslik.md`
3. Başlıkları doldur, durumu "Önerildi" yap.
4. PR aç ve Tech Lead'e review için gönder. Tech Lead onaylayınca durum "Kabul edildi" olur.

## Bir karar değişirse
Eski ADR silinmez. Yeni bir ADR yazılır ve eskisinin durumu "Yerini aldı: ADR-XXXX" olarak güncellenir.

## Kayıtlar
| No | Başlık | Durum |
|----|--------|-------|
| [0001](0001-uygulama-catisi-nextjs-typescript.md) | Next.js 16 (App Router) ve TypeScript | Kabul edildi |
| [0002](0002-ayri-backend-yok.md) | Ayrı backend yok, sunucu işleri Next.js içinde | Kabul edildi |
| [0003](0003-supabase-veritabani-giris-dosya.md) | Veritabanı, giriş ve dosya için ortak Supabase | Kabul edildi |
| [0004](0004-repo-yapisi-ve-migrationlar.md) | Ayrı ürün reposu, migration'lar divizyon-veri'de | Kabul edildi |
| [0005](0005-yetkilendirme-rbac-rls.md) | Yetkilendirme: sunucuda RBAC, veritabanında RLS | Kabul edildi |
| [0006](0006-arayuz-tailwind-shadcn.md) | Arayüz: Tailwind CSS v4 ve shadcn/ui | Kabul edildi (font ve renkler karar bekliyor) |
| [0007](0007-form-ve-dogrulama-zod.md) | Form ve doğrulama: Zod 4 ve React Hook Form 7 | Kabul edildi |
| [0008](0008-branch-ve-merge-kurallari.md) | GitHub Flow, korumalı main ve squash merge | Kabul edildi (commit dili ve PR reviewer'ları karar bekliyor) |
| [0009](0009-ci-cd-github-actions-vercel.md) | CI: GitHub Actions, dağıtım: Vercel | Kabul edildi (geri alma yöntemi önerildi, onay bekliyor) |
| [0010](0010-test-vitest.md) | Birim testler için Vitest | Kabul edildi (uçtan uca test aracı karar bekliyor) |
| [0011](0011-kod-ici-adlandirma-ingilizce.md) | Kod içi adlandırma İngilizce | Kabul edildi |
| [0012](0012-dosya-aktarimi-csv-excel.md) | CSV ve Excel aktarımı Storage üzerinden | Kısmen kabul edildi |
| [0013](0013-klasor-yapisi-veri-erisimi-hata-yukleme.md) | Klasör yapısı, veri erişimi, hata ve yükleme durumları | Önerildi |

## Karar bekleyenler
Bu konular karar verildikçe yeni ADR olarak eklenecek:
- `users` şemasının alanları (ortak katman ekibi)
- `pizle_*_v1` görünümlerinin alanları (Tech Lead'ler)
- Dosya aktarımı için okuma kütüphanesi (Tech Lead)
- Font ve renkler (Tech Lead'ler)
- Commit dili (Tech Lead + ekip)
- Uçtan uca test aracı (Tech Lead + QA)
- Formatlayıcı (Tech Lead)
- PR reviewer'ları (Tech Lead)
- Geri alma (rollback) yöntemi ve demo adresi (DevOps)

## Kaynaklar
- 360° Tech Stack ve Mimari dokümanı
- 01-Ortak-Kararlar, 03-360-Degerlendirme
- Divizyon Sprint ve Yazılım Üretim Standartları
