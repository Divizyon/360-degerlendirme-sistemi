# ADR-0001: Uygulama çatısı olarak Next.js 16 (App Router) ve TypeScript

**Tarih:** 2026-11-26
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack

## Durum
Kabul edildi

## Bağlam
Ekipte kodu yapay zekâ araçları üretiyor. Bu araçlar yaygın ve iyi belgelenmiş stack'lerde daha tutarlı kod yazıyor. Ekranlar ve sunucu işleri için tek bir çatı gerekiyordu.

## Karar
360 tek bir Next.js 16 uygulaması olarak, App Router ile yazılır. `next.config.ts`'te `cacheComponents` açıktır. Dil TypeScript'tir, strict mod açıktır ve `any` lint hatasıdır. Node.js 26 LTS ve npm kullanılır, sürüm `.nvmrc` dosyasında sabittir.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Next.js Pages Router:** Eski yönlendirme yapısı. Server Component ve Server Action desteği App Router'da.
- **Düz JavaScript:** Tip hataları kod çalışmadan yakalanamaz. Yapay zekâ çıktısını kontrol etmek zorlaşır.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Arayüz ve sunucu aynı projede. Tip kontrolü CI'da hataları erken yakalar. Dört squad aynı Node sürümünde çalışır.
- **Neyi zorlaştırıyor:** Next.js 16'nın yeni yapılarını (ör. `proxy.ts`) öğrenmek gerekiyor. Aylık güvenlik sürümleri takip edilmeli (Dependabot). `cacheComponents` açık olduğu için istek anında okunan veri (oturum, çerez, veritabanı sorgusu) kullanan bileşenler bir `<Suspense>` sınırı içinde olmalıdır, yoksa derleme hata verir. Veri varsayılan olarak önbelleğe alınmaz; önbelleğe alınacak bölümler `"use cache"` ile açıkça işaretlenir.

## Sahibi
Tech Lead (Ahmet Özçelik)
