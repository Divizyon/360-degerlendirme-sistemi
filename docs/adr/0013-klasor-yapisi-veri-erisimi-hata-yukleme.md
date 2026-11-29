# ADR-0013: Klasör yapısı, veri erişimi, hata ve yükleme durumları

**Tarih:** 2026-11-29
**Karar veren:** Tech Lead (onay bekliyor)
**Hazırlayan:** [adın]
**Kaynak:** 360° Tech Stack ve Mimari → Sistem Mimarisi, Repo Mimarisi, API, Veritabanı · ADR-0002, ADR-0005, ADR-0007, ADR-0010

## Durum
Önerildi

## Bağlam
ADR-0002 ayrı backend olmadığını, sunucu işlerinin Next.js içinde çalışacağını söylüyor, ama verinin hangi dosyada, hangi yapıyla okunup yazılacağını söylemiyor. Kodu yapay zekâ araçları ürettiği için klasör düzeni, veri erişimi, hata ve yükleme ekranları yazılı bir kurala bağlanmazsa her task farklı bir düzende gelir. Ayrıca gizlilik kuralı (F3.2) gereği ham yanıtların tarayıcıya hiç ulaşmaması, beklenen hataların kullanıcıya Türkçe ve anlaşılır gösterilmesi gerekiyor. 2. iterasyonda (30 Kasım–5 Aralık) ilk üç epic'in geliştirilmesi başlamadan bu kuralların belli olması gerekiyor.

## Karar

### 1. Klasör yapısı: özelliğe göre
Her epic `src/features/<epic>/` altında kendi klasöründedir: `period/` (E1), `import/` (E2), `results/` (E3). Bir epic klasörünün içi her zaman aynıdır:

```
features/period/
  actions.ts        Server Action'lar ("use server"), yalnızca yazma
  queries.ts        veri okuma ("server-only"), yalnızca okuma
  schemas.ts        Zod şemaları ve şemadan üretilen tipler
  components/       bu epic'in bileşenleri
  period.test.ts    Vitest, kodun yanında
```

- `app/` ince kalır: sayfa yalnızca `queries.ts`'ten veriyi çeker ve epic bileşenine verir. Sayfada iş kuralı yazılmaz.
- Bir epic başka bir epic'i içe aktarmaz. İki epic aynı kodu kullanıyorsa kod `lib/` ya da `components/`'a taşınır.
- Paylaşılan parçalar: `components/ui/` (shadcn), `lib/supabase/` (server, browser, admin client), `lib/auth/` (oturum ve rol kontrolü), `lib/action-result.ts` (Server Action dönüş tipi), `types/database.ts` (üretilen tipler, elle değişmez).
- Yeni bir üst klasör eklemek Tech Lead onayı ister.

### 2. Veri erişimi: okuma Server Component'te, yazma Server Action'da
**Okuma**
- Veri yalnızca `features/<epic>/queries.ts` içindeki fonksiyonlarla okunur ve bu fonksiyonlar Server Component'ten çağrılır. Dosyanın ilk satırı `import "server-only"` olur, böylece tarayıcı koduna yanlışlıkla girerse build kırılır.
- Sorgular kullanıcının oturumuyla çalışan server client'ı kullanır (RLS uygulanır). Admin client kullanıcı isteğinde kullanılmaz (ADR-0005).
- `select("*")` kullanılmaz, yalnızca ekranın ihtiyacı olan alanlar seçilir. Sonuç ekranlarına yalnızca sunucuda hesaplanmış toplu veri gider (F3.2).
- Client Component veri çekmez, veriyi prop olarak alır. Browser client yalnızca giriş ve çıkış ekranında kullanılır.
- Kişiye özel veri kullanıcılar arasında önbelleğe alınmaz.

**Yazma**
- Her yazma işlemi `features/<epic>/actions.ts` içinde bir Server Action'dır. Her Server Action aynı sırayla çalışır:
  1. Oturum ve rol kontrolü (`lib/auth`), gerekirse kişi/ekip sahipliği.
  2. Girdinin Zod şemasıyla doğrulanması (`schemas.ts`).
  3. Veritabanına yazma.
  4. Etkilenen sayfanın yenilenmesi (`revalidatePath`).
  5. `ActionResult` döndürülmesi.
- İç veri için Route Handler yazılmaz. Route Handler yalnızca dış sisteme HTTP uç noktası gerekirse kullanılır (ADR-0002).

```ts
// lib/action-result.ts
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
```

### 3. Hata durumları: beklenen hata döner, beklenmeyen hata fırlatılır
| Durum | Ne yapılır | Kullanıcı ne görür |
|-------|------------|--------------------|
| Doğrulama hatası (Zod) | `{ ok: false, fieldErrors }` döner | Alanın altında Türkçe mesaj (React Hook Form) |
| İş kuralı hatası (ör. kapalı döneme değerlendirme gönderme) | `{ ok: false, error }` döner | Toast (shadcn Sonner) ya da form üstünde mesaj |
| Oturum yok | `redirect("/login")` | Giriş ekranı |
| Rol veya sahiplik yetmiyor | `notFound()` | Bulunamadı sayfası. Kaydın var olduğu da belli olmaz |
| Kayıt yok | `notFound()` | `not-found.tsx` |
| Beklenmeyen hata (Supabase, ağ) | Fırlatılır, sunucuda loglanır | `error.tsx`: "Bir şeyler ters gitti" ve "Tekrar dene" düğmesi |

- Supabase'in ham hata mesajı kullanıcıya gösterilmez, Türkçe bir mesaja çevrilir. Asıl hata sunucuda `console.error` ile loglanır (Vercel logları). Loga kişi verisi yazılmaz.
- `app/(app)/error.tsx` uygulama içindeki hataları, `app/global-error.tsx` yerleşimin kendisindeki hataları yakalar.
- Server Action beklenen hatalar için `throw` kullanmaz. Next.js canlı ortamda fırlatılan hatanın mesajını gizlediği için kullanıcı yalnızca genel bir hata görür.

### 4. Yükleme durumları
| Yer | Yöntem |
|-----|--------|
| Sayfa açılırken | Route segmentinde `loading.tsx`, sayfanın düzenine benzeyen shadcn `Skeleton` |
| Sayfanın yavaş bölümü (ör. sonuç grafikleri) | O bölüm `<Suspense>` ile sarılır, geri kalan sayfa beklemeden açılır |
| Form gönderilirken | `useTransition` ile `isPending`. Düğme devre dışı, metni "Kaydediliyor…". Çift gönderim engellenir |
| Dosya aktarımı (E2) | Aşamalar ayrı gösterilir: Yükleniyor → İşleniyor → Tamamlandı ya da hatalı satırlar listesi (F2.4) |
| Boş veri | Yükleme durumundan ayrı bir boş durum metni (ör. "Henüz açılmış bir dönem yok.") |

### 5. AGENTS.md'ye eklenecek kurallar
Onaylanırsa aşağıdaki kurallar `AGENTS.md`'ye taşınır:
- Okuma yalnızca `queries.ts`'te, yazma yalnızca `actions.ts`'te.
- Her Server Action: yetki → Zod → yazma → `revalidatePath` → `ActionResult`.
- Client Component'te veri çekme ve `useEffect` ile fetch yok.
- `select("*")` yok. Sonuç ekranlarına yalnızca toplu veri.
- Beklenen hata döner, beklenmeyen hata fırlatılır. Ham Supabase hatası kullanıcıya gösterilmez.
- Her yeni sayfada `loading.tsx` ve her listede boş durum metni bulunur.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Türe göre klasörleme (`components/`, `hooks/`, `services/`):** Bir epic'in kodu birçok klasöre dağılır. Task'lar epic bazlı olduğu için bir PR'ın dokunduğu yer büyür.
- **Her şeyi `app/` içinde sayfanın yanına koymak:** Sayfalar kalınlaşır, iki sayfanın kullandığı sorgu kopyalanır.
- **Tarayıcıda veri çekme (TanStack Query / SWR + browser client):** Veri tarayıcıya gider, ekranda gösterilmese bile görülebilir (F3.2). Ek kütüphane ve ikinci bir önbellek demek.
- **İç veri için Route Handler (kendi API'miz):** ADR-0002'deki "ayrı API yok" kararına ters. Server Component ve Server Action aynı işi ek katman olmadan yapıyor.
- **Ayrı repository/service katmanı:** Küçük ekip ve kısa süre için fazla katman. `queries.ts` ve `actions.ts` bu ayrımı zaten sağlıyor.
- **Server Action'da bütün hataları fırlatmak:** Alan bazlı hata gösterilemez. Canlı ortamda mesaj gizlendiği için kullanıcı ne yanlış olduğunu anlamaz.
- **Hata için ayrı kütüphane (ör. neverthrow):** Ek bağımlılık. Basit bir `ActionResult` tipi yetiyor.
- **Yükleme için yalnızca `useState` ile spinner:** Her bileşen kendi yöntemini yazar, ekranlar tutarsızlaşır. `loading.tsx` ve `Suspense` Next.js'in kendi yapısı.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Yapay zekâ araçları her task'ta aynı düzende kod üretir, PR incelemek kolaylaşır. Hassas veri tarayıcıya gitmez. Kullanıcı her hatada ne olduğunu Türkçe görür, ekran beyaz kalmaz. Sorgular ve hesaplamalar ayrı dosyalarda olduğu için test etmek kolay.
- **Neyi zorlaştırıyor:** Her epic için aynı dosya iskeletini kurmak gerekir. Her Server Action yetki ve doğrulama adımlarını kendisi yazar, unutulursa yalnızca RLS korur. Rolü yetmeyen kullanıcıya "yetkiniz yok" yerine "bulunamadı" gösterilmesi bazı durumlarda kafa karıştırabilir. Her sayfa için ayrıca `loading.tsx` ve boş durum yazılmalı.

## Sahibi
Tech Lead (Ahmet Özçelik)

> Açık kalanlar: Bir kişinin birden fazla rolü olabilir mi (ör. hem katılımcı hem mentor)? Cevap `lib/auth` içindeki rol kontrolünün biçimini etkiler. Klasör yapısı Tech Stack dokümanında "Önerildi" durumunda; bu ADR onaylanınca birlikte "Kabul" olur.
