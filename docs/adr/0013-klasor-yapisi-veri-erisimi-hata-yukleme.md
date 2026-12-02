# ADR-0013: Klasör yapısı, veri erişimi, hata ve yükleme durumları

**Tarih:** 2026-11-29
**Hazırlayan:** Berrasu Özkul
**Karar veren:** Tech Lead (Ahmet Özçelik)
**Kaynak:** 360° Tech Stack ve Mimari → Sistem Mimarisi, Repo Mimarisi, API, Veritabanı · ADR-0002, ADR-0004, ADR-0005, ADR-0007, ADR-0010, ADR-0011

## Durum
Önerildi

## Bağlam
Kodu yapay zekâ araçları üretiyor. Araçların her seferinde aynı düzende kod üretmesi için üç sorunun cevabı sabit ve yazılı olmalı:

1. Klasörler modüle (epic'e) göre mi, katmana göre mi kurulacak?
2. Veri nasıl okunacak ve yazılacak?
3. Hata ve yükleme durumları kullanıcıya nasıl gösterilecek?

Bu ADR'de geçen epic'ler:

| Epic | Başlık | Klasör |
|---|---|---|
| Epic 1 | Değerlendirme Dönemi | `features/period/` |
| Epic 2 | Önceki Değerlendirmelerin Aktarımı | `features/import/` |
| Epic 3 | Sonuçlar | `features/results/` |

Bu ADR, daha önce kabul edilen kararların içinde kalır: ayrı backend yok (ADR-0002), 360 tek Next.js uygulaması (ADR-0004), yetki sunucuda ve RLS'de (ADR-0005), doğrulama Zod ile (ADR-0007), sonuçlar yalnızca toplu gösterilir (F3.2).

---

## Soru 1: Klasör yapısı

### Seçenekler

**A. Modüle göre (`src/features/<epic>/`)**
Her epic kendi klasöründe: `actions.ts`, `queries.ts`, `schemas.ts`, `components/`, testler.
- ✅ Bir epic'in bütün kodu tek yerde. Task'ı alan kişi tek klasörde çalışır.
- ✅ Epic 1: Değerlendirme Dönemi, Epic 2: Önceki Değerlendirmelerin Aktarımı ve Epic 3: Sonuçlar ayrı developer'lara dağıtılınca çakışma azalır.
- ✅ Yapay zekâ aracına "yalnızca `features/period/` içinde çalış" demek kolay.
- ❌ Ortak kodun yeri için kural gerekir, yoksa epic'ler arasında kopyalama başlar.

**B. Katmana göre (`src/actions/`, `src/queries/`, `src/schemas/`, `src/components/`)**
- ✅ Küçük projede basit ve tanıdık.
- ❌ Bir özellik dört klasöre dağılır, PR'lar her zaman aynı dosyalara dokunur.
- ❌ Epic sayısı arttıkça klasörler şişer, hangi dosyanın hangi epic'e ait olduğu kaybolur.

**C. Her şey `app/` içinde, sayfanın yanında**
- ✅ Next.js'in izin verdiği en kısa yol.
- ❌ Sayfalar kalınlaşır, iş kuralı ile ekran iç içe geçer.
- ❌ Sonuç hesaplamanın saf fonksiyon olarak test edilmesi zorlaşır (ADR-0010).

### Öneri: A — modüle göre
Repo Mimarisi sayfasındaki ağaç kullanılır:

```
src/
  app/                    sayfalar ve yerleşimler, ince kalır
    (auth)/               giriş ekranları
    (app)/layout.tsx      oturum ve rol kontrolü
  features/
    period/               Epic 1: Değerlendirme Dönemi
      actions.ts          Server Action'lar (yazma)
      queries.ts          veri okuma
      schemas.ts          Zod şemaları
      components/
      period.test.ts
    import/               Epic 2: Önceki Değerlendirmelerin Aktarımı
    results/              Epic 3: Sonuçlar · yalnızca toplu sonuç
  components/ui/          shadcn/ui bileşenleri
  lib/
    supabase/             server, browser ve admin client'lar
    auth/                 oturum ve rol kontrolü
    action-result.ts      ortak dönüş tipi (Soru 3)
  types/database.ts       üretilen tipler, elle değişmez
  proxy.ts                oturum yenileme
```

**İçe aktarma kuralları**

| Klasör | Neyi içe aktarabilir |
|---|---|
| `app/` | `features/`, `components/`, `lib/` |
| `features/<epic>/` | `components/`, `lib/`, `types/` · başka bir epic'i **içe aktarmaz** |
| `components/ui/` | yalnızca kendi içi |
| `lib/` | `types/` |

- İki epic aynı kodu kullanıyorsa kod kopyalanmaz, `lib/`'e taşınır.
- Bir epic'in başka bir epic'in verisini okuması gerekiyorsa (ör. Epic 3: Sonuçlar'ın aktif dönemi bilmesi), bu tür ortak okuma fonksiyonları (ör. `getActivePeriod`) `lib/`'e konur.
- Sayfa (`page.tsx`) yalnızca veri çağırır ve bileşeni gösterir; iş kuralı içermez.
- Yeni bir üst klasör Tech Lead onayı ister.
- Dosya ve fonksiyon adları İngilizce (ADR-0011).

---

## Soru 2: Veri erişimi

### Seçenekler

**A. Okuma Server Component'te, yazma Server Action'da; sorgular epic'in `queries.ts` dosyasında**
- ✅ Veri sunucuda kalır, tarayıcıya yalnızca ekran gider (F3.2).
- ✅ Ayrı API yazılmaz (ADR-0002).
- ✅ Her yazma işleminin yetki ve doğrulama adımları tek kalıpta.
- ❌ Her Server Action yetki kontrolünü kendisi yapmalı; unutulursa yalnızca RLS korur.

**B. Route Handler'larla iç REST API + tarayıcıda veri çekme (fetch / TanStack Query)**
- ✅ Klasik ve tanıdık istemci-sunucu ayrımı.
- ❌ ADR-0002'ye ters: fiilen ayrı bir API katmanı yazılır.
- ❌ Ek kütüphane, ek önbellek yönetimi, ek tip tanımı.

**C. Tarayıcıdan doğrudan Supabase (browser client + RLS)**
- ✅ En az kod.
- ❌ Hesaplama ve hassas veri tarayıcıya gelir. Sistem Mimarisi'ndeki ortak kurala ve F3.2'ye ters.
- ❌ Güvenliğin tamamı RLS'ye kalır, sunucu katmanı (ADR-0005) devre dışı.

### Öneri: A

| İş | Nerede | Client |
|---|---|---|
| Okuma | Server Component → `features/<epic>/queries.ts` | Server client |
| Yazma | `features/<epic>/actions.ts` içindeki Server Action | Server client |
| Dış sisteme açık uç | Route Handler, yalnızca gerekirse | Server client |
| Next.js dışı / zamanlanmış iş | Supabase Edge Function | — |
| Giriş / çıkış | Giriş ekranı | Browser client (yalnızca bu) |
| Sistem işi | Sunucu dosyası, `AGENTS.md`'de listeli | Admin client |

**Server Action kalıbı (her yazma işlemi bu sırayla):**
1. Oturum ve rol kontrolü (`lib/auth`, `getClaims()`). `getSession()` kullanılmaz.
2. Girdiyi Zod şemasıyla doğrula (`schemas.ts`).
3. Server client ile veritabanına yaz.
4. Etkilenen sayfayı yenile (`revalidatePath`).
5. `ActionResult` döndür (Soru 3).

**Kurallar**
- `queries.ts` ve `actions.ts` dosyaları `import "server-only"` ile başlar; yanlışlıkla tarayıcı koduna girerse build kırılır.
- Supabase'e bileşen içinden doğrudan sorgu yazılmaz; her sorgu `queries.ts` içinde, adlandırılmış bir fonksiyondur (ör. `getActivePeriod`, `getTeamCompletionRates`).
- Sonuç ekranlarına yalnızca sunucuda hesaplanmış toplu veri gider. Kimin kime hangi puanı verdiği tarayıcıya gelmez.
- Sonuç hesaplama `features/results/` içinde saf fonksiyondur; veritabanına bağlanmadan test edilir (ADR-0010).
- Kullanıcı isteğinde admin client ve secret key kullanılmaz (ADR-0005).
- Tipler `src/types/database.ts`'ten gelir, elle tip yazılmaz.

---

## Soru 3: Hata ve yükleme durumları

### 3a. Hatalar

**A. Beklenen hata döndürülür, beklenmeyen hata fırlatılır**
Server Action'lar ortak bir tip döndürür:
```ts
// lib/action-result.ts
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };
```
Beklenen durumlar (doğrulama hatası, yetki yok, "bu dönem zaten açık") `ok: false` ile döner. Beklenmeyen hatalar (veritabanı erişilemiyor, kod hatası) fırlatılır ve rota düzeyindeki `error.tsx` yakalar.
- ✅ Kullanıcı ne yapması gerektiğini anlatan Türkçe mesaj görür.
- ✅ Form hataları alanların altında gösterilebilir (Zod `fieldErrors`).
- ✅ Tip güvenli: çağıran taraf iki durumu da ele almak zorunda.
- ❌ Her action'da biraz tekrar eden kod; ortak yardımcı fonksiyonla azaltılır.

**B. Her hata fırlatılır, `error.tsx` yakalar**
- ✅ En az kod.
- ❌ Next.js üretimde sunucu hata mesajlarını gizler; kullanıcı "bu dönem zaten açık" yerine genel bir hata görür.
- ❌ Form alanı bazında hata gösterilemez, sayfanın tamamı hata ekranına düşer.

**C. Hataları yalnızca bildirim (toast) ile göstermek**
- ✅ Hızlı ve tutarlı görünüm.
- ❌ Bildirim kaybolur; kullanıcı hangi alanın yanlış olduğunu göremez. Sayfa yüklenirken oluşan hatalar için uygun değil.

**Öneri: A**
- Alan hatası → alanın altında (React Hook Form + Zod).
- İşlem sonucu (kaydedildi / olmadı) → shadcn Sonner bildirimi.
- Sayfa yüklenirken beklenmeyen hata → `error.tsx` ("Bir sorun oluştu" + "Tekrar dene" düğmesi).
- Bulunamayan kayıt → `notFound()` ve `not-found.tsx`.
- Oturum yok → giriş sayfasına yönlendirme (`(app)/layout.tsx`).
- Kullanıcıya Supabase hata metni, tablo adı veya teknik ayrıntı gösterilmez. Teknik ayrıntı sunucu loguna yazılır (Vercel logları).
- Mesajlar Türkçe; doğrulama mesajları şemanın içinde (ADR-0007).

### 3b. Yükleme durumları

**A. Sunucu tarafı akış: `loading.tsx` + `<Suspense>` + iskelet (Skeleton)**
- ✅ Veri sunucuda çekildiği için Soru 2'deki yapıyla doğal uyum.
- ✅ Sayfanın hazır bölümleri hemen görünür, yavaş bölüm (ör. sonuç grafiği) ayrıca yüklenir.
- ❌ Suspense sınırlarının nereye konacağına karar vermek gerekir.

**B. Tarayıcıda veri çekip `useState` + spinner**
- ✅ Tanıdık.
- ❌ Veri tarayıcıdan çekilmeli; Soru 2 öneri A ile çelişir.
- ❌ Sayfa önce boş gelir, sonra dolar; ekran zıplar.

**Öneri: A**
- Her rota grubunda `loading.tsx`, içeriğin şeklini taklit eden shadcn `Skeleton` ile.
- Yavaş bölümler (sonuç grafikleri, tamamlama oranları) kendi `<Suspense>` sınırında.
- Form gönderilirken düğme devre dışı kalır ve metni değişir ("Kaydediliyor…"); çift gönderim engellenir (`useActionState` / React Hook Form `isSubmitting`).
- Dosya aktarımında (Epic 2: Önceki Değerlendirmelerin Aktarımı) iki aşama ayrı gösterilir: "Yükleniyor" → "İşleniyor", ardından eşleşmeyen ve eksik kayıtların listesi (F2.4).
- Boş durum ayrı ekrandır, hata gibi gösterilmez (ör. "Henüz açılmış bir dönem yok" + "Dönem aç" düğmesi, yalnızca program ekibine).

---

## Önerilen karar (özet)
- **Klasör:** Modüle göre, `src/features/<epic>/`. Epic'ler birbirini içe aktarmaz, ortak kod `lib/`'de. Epic 3 (Sonuçlar)'ün aktif dönemi bilmesi gerekecek, bu tür ortak okuma fonksiyonları (ör. `getActivePeriod`) `lib/`'e konur.
- **Veri:** Okuma Server Component + `queries.ts`, yazma Server Action + `actions.ts`. Her action: yetki → Zod → yaz → revalidate → `ActionResult`. Tarayıcıdan veri sorgusu yok.
- **Hata:** Beklenen hata `ActionResult` ile döner (alan altı + bildirim), beklenmeyen hata `error.tsx`'e düşer. Teknik ayrıntı kullanıcıya gösterilmez.
- **Yükleme:** `loading.tsx` + `Suspense` + Skeleton; form düğmesi gönderimde kilitlenir.

Kabul edilirse bu kurallar `AGENTS.md`'ye taşınır ve Repo Mimarisi sayfasındaki "Klasör yapısı · Önerildi" kararı "Kabul" olur.

## Tech Lead kararı
_Tech Lead tarafından doldurulacak._

- [ ] Soru 1 — Klasör yapısı: ……
- [ ] Soru 2 — Veri erişimi: ……
- [ ] Soru 3 — Hata ve yükleme durumları: ……

Not / değişiklik: ……

## Sonuçlar
- **Neyi kolaylaştırıyor:** Her epic tek klasörde, her yazma işlemi aynı kalıpta. Yapay zekâ araçları tutarlı kod üretir, PR incelemesi kolaylaşır. Hassas veri tarayıcıya gitmez. Kullanıcı her durumda (yükleniyor, boş, hata, başarılı) ne olduğunu görür.
- **Neyi zorlaştırıyor:** Her Server Action'da yetki ve doğrulama adımı yazılmalı. Ortak kodu `lib/`'e taşıma disiplini gerekir. Suspense sınırları ve iskelet ekranlar ek arayüz işi demek.

## Açık kalanlar
- ~~Bir kişinin birden fazla rolü olursa (hem katılımcı hem mentor) `lib/auth` kontrolü nasıl çalışır?~~ **Kapandı (Tech Lead):** Bir kişi hem katılımcı hem mentor olamaz, her kişinin tek rolü olur. `lib/auth` kontrolü tek role göre yazılır. (ADR-0005'e işlendi)
- ~~Kalıcı hata takibi aracı (ör. Sentry) gerekli mi, yoksa Vercel logları S4 için yeterli mi?~~ **Kapandı (Tech Lead):** Kalıcı hata takibi için Vercel logları yeterli. Sentry şimdilik kullanılmaz.

## Sahibi
Tech Lead (Ahmet Özçelik)
