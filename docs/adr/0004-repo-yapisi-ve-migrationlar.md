# ADR-0004: Ayrı ürün reposu, migration'lar divizyon-veri'de

**Tarih:** 2026-11-27
**Karar veren:** Teknik Liderlik
**Kaynak:** 360° Tech Stack ve Mimari → Repo Mimarisi, Veritabanı

## Durum
Kabul edildi

## Bağlam
Dört ürün ortak veritabanını paylaşıyor. Veritabanı değişikliklerinin tek yerden, kontrollü yapılması gerekiyor. Repoların birbirine kod bağımlılığı olmaması isteniyor.

## Karar
Her ürünün kendi reposu var (polyrepo). 360 tek bir Next.js uygulamasıdır, monorepo değildir. Repolar birbirinin kodunu içe aktarmaz, ortak paket yoktur. Bütün migration'lar `divizyon-veri` reposunda PR ile yapılır; 360 reposunda migration klasörü yoktur. Veritabanına dokunan bir iş iki PR demektir: önce migration (`divizyon-veri`), sonra onu kullanan kod (360 reposu). Repolar program GitHub organizasyonunda, public ve MIT lisanslıdır.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Tüm ürünler için tek monorepo:** Squad'lar birbirinin işini etkiler, yetki ayırmak zorlaşır.
- **Ortak kod paketi:** CI ve Vercel build'i için paket token'ı gerekir, sürüm takibi ek iş.
- **Migration'ları her ürün reposunda tutmak:** Aynı veritabanını değiştiren dağınık migration'lar çakışır.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Repolar bağımsız. Veritabanı değişiklikleri tek yerde ve sıralı.
- **Neyi zorlaştırıyor:** Veritabanı işi iki PR ister. Her migration'dan sonra `src/types/database.ts` yeniden üretilmeli.

## Sahibi
Ortak katman ekibi (`divizyon-veri`), Tech Lead (360 reposu)
