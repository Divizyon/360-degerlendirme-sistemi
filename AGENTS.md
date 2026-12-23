<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 360° Değerlendirme — Yapay zekâ araçları için proje kuralları

Bu dosyayı kod yazan her yapay zekâ aracı (Claude Code, Cursor, Codex, Copilot…) okur. Kararların gerekçesi `docs/adr/` klasöründedir. Bu dosya ile bir ADR çelişirse ADR geçerlidir; çelişkiyi PR'da belirt.

## 1. Proje

Divizyon gelişim programındaki katılımcıların gelişimini her sprint sonunda altı ilişkiden (öz, akran, mentor → üye, üye → mentor, program ekibi → üye, üye → program ekibi) toplayan, rol bazlı bir web uygulaması. Yalnızca web; mobil uygulama yok.

Kişisel ve hassas veri işlenir. Anonim ilişkilerde (akran, üye → mentor, üye → program ekibi) kimin kime hangi puanı verdiği hiçbir ekranda ve hiçbir veride anlaşılmamalıdır. Öz, mentor ve program yürütücüsü değerlendirmesi anonim değildir (6. bölüm, Anonimlik).

## 2. Stack

| Katman | Seçim | ADR |
|---|---|---|
| Uygulama | Next.js 16, App Router (`cacheComponents` açık) | 0001 |
| Dil | TypeScript, strict mod; `any` lint hatası | 0001 |
| Çalışma ortamı | Node.js 26 (`.nvmrc`), npm | 0001 |
| Sunucu işleri | Next.js içinde: Server Component, Server Action, gerekirse Route Handler. Ayrı backend yok. Next.js dışında çalışması gereken işler için Supabase Edge Function | 0002 |
| Veri, giriş, dosya | Supabase: PostgreSQL, Auth, Storage. `supabase-js` + `@supabase/ssr`, ORM yok | 0003 |
| Yetki | Sunucuda RBAC + veritabanında RLS | 0005 |
| Arayüz | Tailwind CSS v4 + shadcn/ui (Base UI, lucide-react). Açık ve koyu tema | 0006 |
| Grafik | shadcn Chart (Recharts v3), tamamlama oranı için Progress | 0006 |
| Form ve doğrulama | React Hook Form 7 + Zod 4 | 0007 |
| Test | Vitest (birim), Playwright (uçtan uca) | 0010 |
| CI / dağıtım | GitHub Actions + Vercel | 0009 |
| Dosya aktarımı | CSV: `papaparse`, Excel: `read-excel-file`. Önce Storage, sonra sunucu | 0012 |

Tablodakilerin hepsi kurulu. Grafik bileşeni `src/components/ui/chart.tsx`'tedir. Yeni paket eklemek için 8. bölümdeki kurala uy.

## 3. Komutlar

İlk kurulumda `.env.example` dosyasını `.env.local` olarak kopyala; değerleri DevOps'tan al.

```bash
npm install          # bağımlılıkları kur
npm run dev          # geliştirme sunucusu, http://localhost:3000
npm run lint         # ESLint
npm run typecheck    # next typegen && tsc --noEmit
npm run build        # üretim derlemesi
npm test             # Vitest, bir kez çalışır
npm run test:e2e     # Playwright uçtan uca testler (kurulum: tests/e2e/README.md)
npm run db:types     # src/types/database.ts dosyasını Supabase CLI ile yeniden üretir
```

PR açmadan önce CI'daki sırayı lokalde çalıştır: `npm run lint && npm run typecheck && npm run build && npm test`. Biri kırmızıysa iş bitmemiştir.

## 4. Klasör yapısı

Klasör yapısı, veri erişimi, hata ve yükleme durumları ADR-0013'te kabul edildi (12 Aralık). Ayrıntı ve gerekçe ADR'nin "Kabul edilen karar" bölümündedir.

```
src/
  app/              # sayfalar ve layout'lar (App Router); rotalar düz ve Türkçe (/donemler, /aktarim/akran)
  components/ui/    # shadcn/ui bileşenleri (npx shadcn add ile eklenir)
  features/<iş>/    # bir işin bileşenleri, şeması, veri okuma/yazma kodu ve testleri
  lib/              # ikiden fazla feature'ın kullandığı ortak kod
  lib/auth/         # oturum ve rol kontrolü (getClaims, guard)
  lib/import/       # dosya aktarımının ortak kodu (ADR-0012)
  lib/supabase/     # Supabase bağlantısı: server.ts (sunucu), browser.ts (tarayıcı), proxy.ts (oturum yenileme)
  types/database.ts # Supabase CLI ile üretilir (npm run db:types), elle düzenlenmez
  proxy.ts          # her istekten önce çalışır, oturumu yeniler
tests/e2e/          # Playwright testleri (*.e2e.ts), kurallar README.md'de
docs/
  adr/              # mimari karar kayıtları
  design/           # arayüz kuralları (design-rules.md)
  devops.md         # dal, PR, ortam, commit kuralları
  test.md           # test planı ve QA akışı
```

**Feature klasörü.** Klasörler epic'e göre değil, işe göre açılır (ör. `peer-import`, `score-levels`, `results`). Bir user story ya da birbirine çok bağlı birkaç story bir klasördür. İçinde:

- `actions.ts`: yazma, Server Action'lar (`"use server"`).
- `schemas.ts`: Zod şemaları.
- `data.ts` ya da `load-*.ts`: okuma; `import "server-only"` ile başlar. `queries.ts` adı kullanılmaz.
- Supabase'e bağlanan kod saf iş kuralından ayrı dosyada durur (`supabase-deps.ts`, `*-supabase.ts`).
- Bileşenler klasörün içinde durur; `components/` alt klasörü zorunlu değildir.

**İçe aktarma kuralları.**

- Import'larda `@/` kısayolunu kullan (`@/lib/utils`).
- Bir feature, başka bir feature'ın yalnızca `schemas.ts` dosyasını, tiplerini ve saf (veritabanına bağlanmayan) fonksiyonlarını içe aktarabilir. Başka feature'ın `actions.ts` ve veri okuma/yazma dosyaları içe aktarılmaz.
- `lib/`, `features/`'tan bir şey içe aktarmaz. `components/ui/` yalnızca kendi içinden içe aktarır.

**Veri erişimi, hata ve yükleme.**

- Okuma Server Component'te, feature'ın veri dosyasındaki adlandırılmış fonksiyonla yapılır; yazma `actions.ts` içindeki Server Action'la. Ayrı API yazılmaz.
- Her Server Action şu sırayı izler: oturum ve rol kontrolü (`lib/auth`) → Zod doğrulaması → server client ile yazma → `revalidatePath` → `ActionResult` (`src/lib/action-result.ts`).
- Browser client yalnızca giriş/çıkış ekranında ve Storage'a imzalı URL ile dosya yüklemede kullanılır.
- Beklenen hata `ActionResult` (`ok: false`, Türkçe mesaj, isteğe bağlı `fieldErrors`) ile döner; beklenmeyen hata fırlatılır. Kullanıcıya teknik ayrıntı gösterilmez.
- Bulunamayan kayıt `notFound()` ile gösterilir. Boş durum hata gibi değil, `EmptyState` ile gösterilir.

**Diğer.**

- Test dosyası, test ettiği dosyanın yanında durur: `schemas.ts` → `schemas.test.ts`. Neyin test edileceği `docs/test.md`'dedir.
- Yeni üst düzey klasör açma. Gerekiyorsa PR'da sor.

## 5. Kod kuralları

- **Adlandırma İngilizce** (dosya, fonksiyon, değişken). Kullanıcıya görünen metinler ve hata mesajları **Türkçe**. Veritabanı şema adları Türkçe kalır (`deg360`, `ortak`); tablo ve kolon adları İngilizcedir. Bkz. ADR-0011 ve aşağıdaki sözlük.
- **Hassas iş tarayıcıda yapılmaz.** Puan/sonuç hesaplama, dosya aktarımı ve yetki kontrolü yalnızca sunucuda çalışır. Tarayıcıya giden veri gizlense bile görülebilir.
- **Her Server Action ilk adımda oturum ve rol kontrolü yapar.** Server Action dışarıdan çağrılabilir; butonu gizlemek yetki değildir.
- **Her kişinin tek rolü vardır.** Bir kişi hem katılımcı hem mentor olamaz. Yetki kontrolü tek role göre yazılır (ADR-0005).
- **Oturum kontrolünde `getClaims()` kullan, `getSession()` kullanma.**
- Oturum yenileme `proxy.ts` içinde yapılır (Next.js 16'da `middleware.ts`'nin yeni adı). `middleware.ts` oluşturma.
- **`cacheComponents` açık** (ADR-0001). Veri varsayılan olarak önbelleğe alınmaz; önbelleğe alınacak bölümü `"use cache"` ile işaretle. `dynamic`, `revalidate`, `fetchCache` gibi route ayarlarını kullanma. İstek anında okunan veri (oturum, çerez, veritabanı sorgusu) kullanan bileşen `<Suspense>` içinde olmalı, yoksa derleme hata verir.
- **Dosya aktarımı tek akışla yapılır.** Dosya önce Storage'daki özel bucket'a yüklenir, sonra sunucuda okunur. Okuma, satır doğrulama ve hata listesi `src/lib/import/` içindeki ortak koddan gelir; epic içinde yeniden yazılmaz. Her yükleme `deg360.imports`'a, satır sorunları `import_rows`'a yazılır (ADR-0012).
- **Doğrulama Zod ile.** Aynı şema hem formda hem sunucuda kullanılır. Hata mesajları şemanın içinde, Türkçe yazılır.
- **Sonuç hesaplama saf fonksiyon** olarak yazılır (veritabanına bağlanmaz) ve testi zorunludur.
- Arayüz için önce shadcn/ui bileşeni ara, yoksa yaz. Arayüz yazmadan önce `docs/design/design-rules.md` okunur. Renk ve boşluk yalnızca `globals.css` token'larıyla verilir, ham hex yazılmaz.

## 6. Veritabanı kuralları

- 360 yalnızca kendi şemasına (`deg360`) yazar. Ortak veri (kişi, ekip, mentor, sprint) `ortak` şemasından **okunur** (ör. `ortak.users`); ayrı katılımcı listesi tutulmaz.
- Supabase dört squad'ın ortak veritabanıdır. `ortak` şemasına dokunan her değişiklik Tech Lead kararıyla yapılır.
- **Bu repoda migration yazılmaz.** Tablo değişikliği `divizyon-veri` reposunda ayrı PR ile yapılır. Veritabanına dokunan iş = iki PR (önce `divizyon-veri`, sonra bu repo).
- `divizyon-veri`'de bir tablo değişikliği birleşince `src/types/database.ts` Supabase CLI ile yeniden üretilir. Elle düzeltilmez.
- Ham yanıt tablosu RLS ile kapalıdır; sonuçlar yalnızca toplu okunur.
- **Admin client** (secret / service role key ile kurulan Supabase bağlantısı) RLS'yi atlar ve her veriyi görür. Varsayılan her zaman normal client'tır (publishable key + kullanıcının oturumu).
  - Admin client yalnızca aşağıdaki listede yazan işlerde kullanılır. Listede olmayan bir yerde kullanma; RLS hatası alırsan admin client'a geçerek "çözme", dur ve sor.
  - Yalnızca sunucu kodunda çalışır. Tarayıcıya giden bir dosyaya (Client Component) import edilmez. Anahtarı ortam değişkeninden okur; `NEXT_PUBLIC_` önekiyle adlandırılmaz.
  - Kullanıcının isteğiyle çalışan işlerde (Server Action, Route Handler, sayfa) admin client kullanılmaz; yalnızca sistem işlerinde kullanılır (ADR-0005). Normal client ile yapılamayan bir iş varsa dur ve sor.
  - Listeye ekleme yalnızca Tech Lead onayıyla olur. Ekleyen PR'da şunu yazar: hangi iş, neden normal client yetmiyor, hangi tabloya dokunuyor.
  - **Admin client kullanılan işler:**
    - _Henüz yok._
- Program İzleme bizim tablolarımızı değil, yalnızca `pizle_360_*` görünümlerini okur (`pizle_360_v1`, `_iliski_v1`, `_seviye_v1`, `_tur_v1`, `_donem_v1`). Alanları sözleşmedir: `divizyon-veri` → `docs/izleme/pizle_360_v1-sozlesme.md`.
  - **Sürüm kuralı:** `_v1`'in kolonları silinmez, adı ve tipi değişmez. **Sona kolon eklemek kırıcı değildir**, `_v1`'e eklenir. Kırıcı değişiklik yalnızca yeni bir `_v2` ile yapılır.
  - Görünümler bu repoda oluşturulmaz ya da değiştirilmez; değişiklik `divizyon-veri`'de PR ile yapılır. Program İzleme'nin açtığı görünüm PR'larını 360 review eder (Rev. 17).
  - Görünümün doğru veri vermesi için 360 uygulamasının yazması gereken tablolar varsa (ör. `participant_results`, `period_results`) o iş bu repoda yapılır. Sözleşmede olmayan bir alan ya da kural gerekirse dur ve Tech Lead'e sor.
- **İlişki adları veritabanındaki gibi kullanılır.** Kod `rater_type` değerlerini aynen kullanır (`self`, `teammate`, `mentor`, `member_to_mentor`, `program_team`, `member_to_program_team`; bkz. `src/lib/rater-types.ts`). "Program yürütücüsü" = `program_team`; direktörlük rolü değildir.
- **Genel puan türleri (`evaluation_type`) ile ilişkiler (`rater_type`) farklı şeylerdir.** Altı puan türü: `self`, `teammate`, `mentor`, `baseline_inventory`, `end_inventory`, `technical`.
- **Görev (`assignments`) durumları** (veritabanı değeri · arayüzde görünen ad, PO kararı 14 Aralık): `pending` Bekliyor · `draft` Devam ediyor (3/8 soru) · `completed` Tamamlandı · `not_completed` Süresi geçti. Teknik değerler değişmez, yalnızca arayüzdeki ad budur; rozet renkleri `docs/design/design-rules.md` §6'dadır. `not_completed` dönem kapanınca yazılır; dönemin `ends_at` zamanı geçmiş ve görev `pending`/`draft` ise dönem açıkken de arayüzde "Süresi geçti" gösterilir (PO, 17 Aralık; `visibleAssignmentStatus`, `src/lib/status-labels.ts`). Görev tablosuna doğrudan yazılmaz; katılımcı formu şu fonksiyonlarla çalışır: `open_assignment`, `submit_response`, `submit_assignment`, `get_my_responses`, `get_my_comments`. Atama kaydı `insert_assignments` ile yapılır. Kaldırılan atama (`removed_at` dolu) puana, yoruma ve tamamlanma oranına girmez.
- **Anonimlik (PO kararı, 6 Aralık; 22 Aralık'ta güncellendi):** Değerlendirici sayısı şartı yoktur. Akrandaki en az 3 değerlendirici şartı 22 Aralık'ta herkes için kaldırıldı (PO); hiçbir ilişkide ve hiçbir rolde sonuç, değerlendirici sayısı az diye gizlenmez. `participant_results.hidden_by_threshold` kolonu durur ama sonuç hesaplaması (`src/features/results/result-rows.ts`) ona `true` yazmaz; yeni kodda bu kolona ya da 3 sayısına göre filtre yazılmaz. Anonim ilişkilerde (akran, üye → mentor, üye → program ekibi) değerlendiricinin kimliği yine hiçbir ekranda gösterilmez. Öz değerlendirme ile mentorun ve program yürütücüsünün katılımcıya yaptığı değerlendirme anonim değildir; birden fazla mentor ayrı, adıyla gösterilir (`participant_results.rater_id`). Sonuçlar dönem yayımlanınca görünür. Yetkili program ekibi sonuçları ve değerlendirici kimliklerini görebilir.
- **Reddedilen erişim** `deg360.audit_log`'a `log_access_denied` ile yazılır; tablo yalnızca eklemeye açıktır.
- **Aktarım dosyaları** Storage'daki `deg360-imports` bucket'ına `<kind>/<import_id>.<uzantı>` yoluyla yüklenir. Aynı dosya (`file_hash`) aynı döneme ikinci kez aktarılamaz. Bitiş envanteri başlangıç envanteriyle aynı yoldan gelir.
- **`score_levels.rater_type`:** Boş ise genel aralık listesi, dolu ise ilgili role özel aralık listesidir; rolün kendi satırı varsa seviye hesabı onlardan yapılır.
- **Seviye listeleri (`iteration_levels`, Efe 21–22 Aralık):** Seviye adları ve puan aralıkları iterasyon (dönem grubu) başına `deg360.iteration_levels` tablosunda tutulur. `scope` kolonu iki ayrı liste ayırır: `program` (seçili sprintin genel puanından programın seviyesi) ve `person` (kişinin puanından kişinin seviyesi). Her iterasyonda kişi listesi varsayılan dört seviyeyle gelir (Başlangıç 1–1,99 · Gelişmekte 2–2,99 · Yetkin 3–3,99 · İleri 4–5). Liste yalnızca `save_iteration_levels(p_iteration_id, p_levels, p_expected_updated_at, p_scope)` ile kaydedilir; ad tekliği, aralık çakışması ve eşzamanlı düzenleme kontrolü kapsam başına yapılır. Program ekibi düzenler, direktör yalnızca okur. Düzenleme ekranları: **Program seviyesi belirleme** (`/program-seviyesi`) ve **Kişi seviyesi belirleme** (`/program-seviyesi/kisi`); ikisine de Sonuçlar sayfasından gidilir ve "Sonuçlara dön" ile dönülür. Seviye artık elle seçilmez: dönem başına seviye girme ekranı kaldırıldı, seviye puandan listeye göre hesaplanır. Tablo değişikliği `divizyon-veri` PR'ıyla gelir.
- **`program_levels`:** Eski, dönem başına elle seçilen seviye tablosu. 360 artık buraya yazmaz ve buradan okumaz. Program İzleme için tablo ve `pizle_360_program_seviye_v1` görünümü yerinde kalır (`_v1` sözleşmesi değişmez); kaldırma ya da `_v2` kararı Tech Lead'indir.
- Veritabanı kararlarının tamamı: https://claude.ai/artifact/6JWiMUAK4TABYzWGgJ6QRa. Orada olmayan bir veritabanı sorusunu Tech Lead'e sor.

## 7. Git ve PR akışı

Ayrıntı: `docs/devops.md`.

```
feature/US-x.y.z ─squash→ dev ─merge commit→ main
(lokal · önizleme)        (test ortamı)       (demo)
```

- Dalını **`dev`'den** aç, PR'ını **`dev`'e** aç. `main`'e PR açma; `main`'e yalnızca `dev`'den release PR'ı gider (`sira` kontrolü bunu denetler).
- **Bir user story = bir dal = bir PR.** Story'nin altındaki task'ların hepsi aynı dalda yapılır; her task ayrı commit olur. Squash merge ile `dev`'de tek commit'e dönüşür.
- Dal adı: `<tür>/US-<story-numarası>-<kisa-ad>` → `feature/`, `fix/`, `chore/`. Örn. `feature/US-1.2.6-bulk-question-import`. Story'ye bağlı olmayan işte (kurulum, doküman) ClickUp task kimliği kullanılır: `chore/CU-<task-kimliği>-<kisa-ad>`. Task'a da bağlı olmayan küçük düzeltmeler kalıcı bakım task'ına bağlanır: `fix/CU-z8r3febjb0-<kisa-ad>`. Kısa ad İngilizce, küçük harf, tireli.
- PR başlığında story numarası geçer: `feat: US 1.2.6 toplu soru yükleme`.
- Dal adı, PR başlığı ve commit'lerdeki `CU-` kimliği `adlandirma` kontrolüyle denetlenir; uymayan PR kırmızı kalır ve birleştirilemez.
- Her task commit'inin gövdesine o task'ın ClickUp kimliği yazılır (`CU-z8r3fe9hyq`); ClickUp commit'i bu kimlikle task'a bağlar.
- PR açıklamasının "Task" bölümüne user story'nin numarası ve adı, altındaki task'ların linkleri yazılır.
- PR başlığı ve commit: Conventional Commits, **tür İngilizce, açıklama Türkçe**, küçük harfle başlar, sonda nokta yok. Örn. `feat: dönem açma formu`.
- PR açıklaması `.github/pull_request_template.md` ile doldurulur; **AI notu** bölümü boş bırakılmaz.
- `main`'e ve korumalı dallara doğrudan push yapılmaz, force push yapılmaz.
- Birleştirmeyi (squash merge) yalnızca Tech Lead yapar. 5 PR birikince yayın zamanını bildiren bir issue otomatik açılır; dev → main PR'ını DevOps oradaki bağlantıyla açar (`docs/devops.md` → Yayın bildirimi).

## 8. Yasaklar — ajan burada durur ve insana sorar

- `.env*` dosyalarını okuma, yazdırma, commit'leme. Gizli anahtar (Supabase secret / service role key, şifre, token) koda, prompt'a, PR'a yazılmaz. `NEXT_PUBLIC_` önekli değer gizli sayılmaz; gizli değere bu önek verilmez.
- Gerçek kişi verisi kullanma; yalnızca örnek ve test verisi.
- Dosya silme, toplu yeniden adlandırma ve migration/SQL çalıştırma öncesinde dur ve onay iste.
- Yeni paket eklemeden önce sor: gerçekten var mı, bakımı sürüyor mu, lisansı uygun mu, projede benzeri var mı?
- Görevle ilgisi olmayan dosyayı değiştirme. Yapıya uymayan ikinci bir katman (ayrı API servisi, ORM, state kütüphanesi) kurma.
- Testi, lint kuralını veya CI adımını kapatarak/atlatarak "geçirme".
- Emin olmadığın Next.js 16 API'si için tahmin yürütme; `node_modules/next/dist/docs/` içine bak.

## 9. Terim sözlüğü (Türkçe → kodda)

| Türkçe | Kodda |
|---|---|
| Dönem | `period` |
| Soru | `question` |
| Yanıt | `response` |
| Sonuç | `result` |
| Değerlendirme | `evaluation` |
| Öz değerlendirme | `selfEvaluation` |
| Akran değerlendirmesi | `peerEvaluation` |
| Katılımcı | `participant` |
| Mentor | `mentor` |
| Program ekibi (kabul kriterlerinde “program yürütücüsü”) | `programTeam` (veritabanında `program_team`) |
| Yetkinlik | `competency` |
| Atama | `assignment` |
| Dönem durumu | `periodStatus` |
| Değerlendirme türü (akran, mentor, envanter…) | `evaluationType` (kimliği `typeId`); değerleri `deg360.evaluation_type` ile aynı |
| Ağırlık | `weight` |
| Yetkinlik ağırlığı (yetkinliğin öz, akran ve mentor tür puanındaki payı) | `competencyWeight` (veritabanında `period_competency_weights`) |
| Genel puan | `overallScore` |
| Sprint toplam puanı | `sprintTotal` |
| Dönem kapsamı (dönemde değerlendirilen katılımcı listesi) | `periodScope` (veritabanında `period_participants`; çıkarma silmez, `removed_at` yazar) |
| Aktarım (CSV/Excel) | `import` |
| Başlangıç envanteri | `baselineInventory` |
| Envanter soru seti (iterasyon başına bir kez tanımlanır) | `questionSet` (veritabanında `inventory_question_sets`) |
| Gelişim farkı (bitiş − başlangıç envanteri, form bölümü bazında) | `gap` (veritabanında `inventory_gap`) |
| Değerlendirme ilişkisi (öz, akran, mentor → üye…) | `raterType` (veritabanında `rater_type`; altı değer ve etiketleri `src/lib/rater-types.ts`). Kodda alan adı olarak `relation` da geçer; değerleri aynıdır |
| Öz değerlendirme farkı (öz puan − akran ve mentorun ağırlıklı ortalaması) | `selfGap` |
| Kör nokta / Gizli güç (öz farkı etiketleri) | `blindSpot` / `hiddenStrength` |
| Ekip | `team` |
| Sprint | `sprint` |
| Yolculuk (katılımcının bütün yayımlanmış sprintlerdeki puanları) | `journey` |
| Karne (tek sprintin yazdırılan özeti) | `reportCard` |
| Seviye (puan aralığı) | `scoreLevel` (veritabanında `score_levels`; tür listesi `rater_type`, genel liste `rater_type` boş) |
| Seviye listesi (program / kişi) | `iterationLevels` (veritabanında `iteration_levels`; kapsam `scope`: `program`, `person`; kodda `LevelScope`) |
| Program düzeyi seviye | `programLevel` (seçili sprintin puanı, `scope = program` listesine göre; eski `program_levels` tablosu yalnız Program İzleme için) |
| Kişi seviyesi | kişinin puanının `scope = person` listesindeki yeri (kodda `LevelScope` = `"person"`) |
| Program geneli puanlar (yayımlanmış ekiplerin katılımcı ortalaması) | `programScores` |

Yeni bir kavram eklediğinde bu tabloya da ekle.

## 10. Karar bekleyenler — bunlar için kendin seçim yapma

Formatlayıcı. Tasarımdaki açık notlar için bkz. [`docs/design/design-rules.md`](docs/design/design-rules.md) §10.

Uçtan uca test aracı karara bağlandı: Playwright ([ADR-0010](docs/adr/0010-test-vitest.md)). Testler `tests/e2e/` klasöründe, `*.e2e.ts` adıyla yazılır; kurallar `tests/e2e/README.md` içinde.

Bu konulardan birine dokunan bir iş gelirse PR'da "karar bekliyor" diye not düş ve Tech Lead'e sor.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
