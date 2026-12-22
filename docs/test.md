# Test Planı · 360° Değerlendirme

| | |
|---|---|
| **Squad** | Squad 02 |
| **İterasyon** | 2. iterasyon · 30 Kasım – 5 Aralık 2026 |
| **Hedef** | İlk 3 epic, 1. prototip (S4 · demo ürün) |
| **Hazırlayan** | QA |
| **Durum** | Taslak · Tech Lead onayı bekliyor |

Bu doküman bu iterasyonda neyin test edileceğini, neyin test edilmeyeceğini, hangi araçların kullanılacağını ve test sürecinin nasıl işleyeceğini yazar.

**Temel kurallar:**

- Test etmediğin, doğrulamadığın senaryo PR'a girmez. Developer PR açmadan önce kendi senaryosunu test eder ve nasıl test ettiğini PR açıklamasına yazar.
- Gerekli testler tamamlanmadan PR birleştirilmez.
- Bir story'nin bütün kabul kriterleri (AC) geçmeden story "Done" sayılmaz.

---

## 1. Neyi test ediyoruz

### Kapsam

| Epic | Story'ler | Öncelik |
|---|---|---|
| E1 · Değerlendirme Dönemi | DEG-1.1 – DEG-1.19 | `Zorunlu` story'lerin hepsi |
| E2 · Önceki Değerlendirmelerin Aktarımı | DEG-2.1 – DEG-2.9 | `Zorunlu` story'lerin hepsi |
| E3 · Sonuçlar | DEG-3.1 – DEG-3.19 | `Zorunlu` story'lerin hepsi |

`Olmalı` öncelikli story'ler bu iterasyonda geliştirilirse onlar da test edilir.

### Temel akış

Her Kalite Oturumu'nda baştan sona elle çalıştırılır. Bu akışın çalışması, prototipin temel işlevlerinin çalıştığını doğrular.

1. Program ekibi dönem oluşturur, soruları ekler, atamaları kontrol eder ve dönemi başlatır.
2. Katılımcı ve mentor kendilerine atanan formları doldurup gönderir.
3. Program ekibi dönemi kapatır, sonuçları onaylar ve yayımlar.
4. Katılımcı kendi sonucunu görür.

### Öncelikli alanlar

Hata çıkarsa etkisi en büyük olan alanlar önce ve en ayrıntılı test edilir:

| Alan | Neden önemli | Örnek kontrol |
|---|---|---|
| **Anonimlik ve yetki** | Kimin kime hangi puanı verdiği ortaya çıkarsa ürün güvenilirliğini kaybeder. | Katılımcı adresi değiştirerek başkasının sonucunu açamıyor (DEG-3.8). Tarayıcıya giden veride değerlendirici kimliği yok (DEG-3.6). |
| **Sonuç hesaplama** | Yanlış puan doğrudan katılımcıya yansır. | "Değerlendiremiyorum" ortalamaya girmiyor ve sıfır sayılmıyor (DEG-3.1). Akranda 3'ten az form varsa puan gösterilmiyor (DEG-3.7). |
| **Dönem durum geçişleri** | Yanlış geçiş, açık bir dönemin bozulmasına ya da yayımlanmamış sonucun görünmesine yol açar. | Taslak dönem doğrudan yayımlanamıyor (DEG-3.5). Açık dönemde soru değiştirilemiyor (DEG-1.10). |
| **Tarih ve süre kuralları** | Hatalı hesap formu erken kapatır ya da süre sınırını deler. | Bitiş 3 iş günü sonra 23:59 (DEG-1.2). Uzatma en fazla 2 iş günü (DEG-1.16). Bitişten sonra gönderim reddediliyor (DEG-1.18). |
| **Veri aktarımı** | Hatalı ya da mükerrer aktarılan geçmiş veri, karşılaştırmaları ve gelişim farkını bozar. | Aynı dosya iki kez yüklenince mükerrer kayıt oluşmuyor (DEG-2.1, 2.3). Eşleşmeyen e-posta ve ölçek dışı puan (ör. 7) satır numarası ve nedeniyle listeleniyor, hesaplamaya girmiyor (DEG-2.7). Aktarılan kayıtlarda da anonimlik kuralları geçerli (DEG-2.3 AC4). |

### Test türleri

| Tür | Sorduğu soru | Kim | Nasıl |
|---|---|---|---|
| **Birim (unit)** | Kodun küçük bir parçası doğru mu? Örnek: iş günü ekleme fonksiyonu. | Developer | Vitest, her PR'da otomatik |
| **İş mantığı (logic)** | İş kuralı doğru uygulanıyor mu? Örnek: ortalama hesabı, durum geçişleri. | Senaryo: QA. Kod: Developer | Vitest + elle |
| **Uçtan uca (E2E)** | Kullanıcı işini baştan sona yapabiliyor mu? | QA | Bu iterasyonda elle, yazılı senaryolarla |
| **Temel güvenlik** | Yetkisi olmayan biri erişebiliyor ya da veri sızıyor mu? | QA | Elle kontrol listesi, tarayıcı geliştirici araçları |
| **Regresyon** | Yeni değişiklik daha önce çalışan bir şeyi bozdu mu? | QA | Bölüm 7 |

### Rol ve yetki matrisi

Yetki testleri bu tabloya göre yapılır. Değerler user story'lerden alınmıştır. Product Owner onayı bekliyor.

| İşlem | Program ekibi | Katılımcı | Mentor | Program yürütücüsü | Kaynak |
|---|---|---|---|---|---|
| Dönem oluşturma, düzenleme, silme | ✅ | ❌ | ❌ | ❌ | DEG-1.2, 1.4 |
| Soru ve atama yönetimi | ✅ | ❌ | ❌ | ❌ | DEG-1.5 – 1.13 |
| Dönemi başlatma, uzatma, kapatma | ✅ | ❌ | ❌ | ❌ | DEG-1.15 – 1.17 |
| Kendine atanan görevleri görme ve formu doldurma | — | ✅ | ✅ | ❓ | DEG-1.14, 1.19 |
| Başkasının görevini görme | ❌ | ❌ | ❌ | ❌ | DEG-1.14 AC1 |
| Aktarım (envanter, Google Forms) | ✅ | ❌ | ❌ | ❌ | DEG-2.1 – 2.9 |
| Sonuçları onaylama ve yayımlama | ✅ | ❌ | ❌ | ❌ | DEG-3.4, 3.5 |
| Kendi yayımlanmış sonucunu görme | — | ✅ | — | — | DEG-3.8, 3.9 |
| Kendi aldığı geri bildirimi görme | ✅ | ❌ | ✅ | ✅ | US 6.2.1 |
| Başka bir katılımcının sonucunu görme | ✅ | ❌ | ❌ | ❌ | DEG-3.8 |
| Sorumlu olduğu ekibin toplu sonuçlarını görme | ✅ | ❌ | ✅ | ❌ | US 6.1.1, US 6.3.1 |
| Tamamlama takibi ve hatırlatma | ✅ | ❌ | ❌ | ❌ | DEG-3.14 – 3.18 |
| Form doldurma süresini görme | ✅ | ❌ | ❌ | ❌ | DEG-3.19 |

✅ yapabilir · ❌ yapamaz, istek sunucuda da reddedilmeli · — bu rol için geçerli değil · ❓ netleşmedi (bölüm 10)

### Ortam

- **Test ortamı:** Demo ortamı (`main` → demo). Gerekirse PR önizleme linki.
- **Tarayıcı:** Masaüstü Chrome.
- **Test verisi:** Yalnızca örnek ve sentetik veri. Her rol için ayrı test hesabı: program ekibi, katılımcı, mentor, program yürütücüsü.

---

## 2. Bu iterasyonda neyi test etmiyoruz

| Test edilmeyen | Neden |
|---|---|
| `Sonraki` öncelikli story'ler (DEG-3.13 gelişim grafiği) | Bu iterasyonun kapsamında değil. |
| Direktörlük görünümleri ve süreç (sprint) değerlendirmesi | Kapsam dışına alındı (Sonraki). Mentor ekip sonuçları görünümü (`/ekip-sonuclarim`, US 6.1.1) ile mentor ve program yürütücüsü geri bildirimler ekranı (`/geri-bildirimler`, US 6.2.1) eklendi. |
| Program İzleme'ye giden veri (`pizle_360_*` görünümleri) | Görünümler `divizyon-veri`'de ve orada SQL testleriyle denetleniyor. Alanlar sözleşmede (`docs/izleme/pizle_360_v1-sozlesme.md`). 360 yalnızca görünümlerin okuduğu tablolara doğru veriyi yazdığını kendi testleriyle kontrol eder. |
| Ortak giriş ve `users` şeması | Ortak katman ekibinin sorumluluğunda. 360 yalnızca kendi ekranlarında girişin çalıştığını kontrol eder. |
| Otomatik uçtan uca testler ve CI'da E2E | Ekranlar bu iterasyonda sürekli değişecek. Önce elle test edilir, araç bölüm 4'teki plana göre eklenir. |
| Chrome dışındaki tarayıcılar ve mobil görünüm | Prototip aşamasında öncelik temel akışın çalışması. |
| Yük ve performans testi | Prototipte kullanıcı sayısı az. |
| Kapsamlı sızma testi (profesyonel pen test) | Uzmanlık gerektirir. Bu iterasyonda yalnızca temel yetki ve anonimlik kontrolleri yapılır. |
| Erişilebilirlik denetimi | Ortak tasarım kuralları henüz yazılmadı. |

---

## 3. Birim test aracı: Vitest

**Durum:** Kabul (Tech Stack kararı)

| | |
|---|---|
| **Ne için** | Hesaplama ve kural mantığı taşıyan küçük fonksiyonlar |
| **Kim yazar** | Developer, kodla aynı PR'da. QA hangi durumların denenmesi gerektiğini önerir. |
| **Ne zaman çalışır** | Her PR'da GitHub Actions'ta (`npm ci` → lint → typecheck → build → **test**). Kırmızı test varsa PR birleşmez. |
| **Komut** | `npm test` |

**Neden Vitest:** TypeScript ile ek ayar gerekmeden çalışır, çok hızlıdır ve Next.js projelerinde yaygın kullanılır.

### Birim test yazılması önerilen fonksiyonlar

| Fonksiyon | Denenecek durumlar | Story |
|---|---|---|
| İş günü ekleme | Pazartesi + 3 = Perşembe · Cuma + 3 = Çarşamba | DEG-1.2 |
| Uzatma sınırı | İlk bitiş Perşembe → en geç Pazartesi 23:59 · parça parça uzatmada toplam sınır | DEG-1.16 |
| Yetkinlik ortalaması | "Değerlendiremiyorum" hesaba girmez · önce ölçüt, sonra yetkinlik ortalaması · tüm cevaplar "Değerlendiremiyorum" ise sonuç yok (0 değil) | DEG-3.1 |
| Akran dağılımı | 5 ve daha az kişide herkes herkesi değerlendirir · daha büyük ekipte herkes 4 verir, 4 alır | DEG-1.12 |
| Değerlendirici sayısı (eşik yok, PO 22 Aralık) | 1 form → puan var · 2 form → puan var · 0 form → puan yok (0 değil) · anonim ilişkide değerlendirici adı hiçbir durumda görünmez | DEG-3.7 |
| Kör nokta / gizli güç | Fark +1,0 ve +0,9 · −1,0 ve −0,9 | DEG-3.2 |
| Durum geçişi | İzin verilen geçişler kabul, diğerleri red (ör. Taslak → Yayımlandı) | DEG-1.3, DEG-3.4, DEG-3.5 |
| Aktarım satırı doğrulama | Eksik e-posta · 0 ve 6 puan (ölçek dışı) · bilinmeyen yetkinlik · boş satır | DEG-2.1, DEG-2.7 |
| Gelişim farkı | +0,5 → "İlerleme" · +0,4 → etiket yok · eksik veri → "Karşılaştırılamaz" (0 sayılmaz) | DEG-2.4 |
| Atamaları oluştur: açılış günü kuralı | Taslak dönemde üye ve mentorlar `coalesce(started_at, starts_at)` günü (Türkiye saati) ekipte olanlardan seçilir · o günden önce ayrılan ve sonra katılan atanmaz · o gün ekipte üye yoksa hata mesajı | CU-z8r3fedfn5 |

---

## 4. Uçtan uca test aracı

**Durum:** Karar verildi: Playwright (Tech Lead onayı, 2026-12-08). Bkz. [ADR-0010](adr/0010-test-vitest.md).

### Gerekli mi?

Evet, ama bu iterasyonda değil. S4 beklentisi temel akış için yazılı test senaryosu ve pipeline'da birkaç otomatik testtir. Bunu elle çalıştırılan kritik set ve Vitest birim testleri karşılar. Uçtan uca araç, ekranlar oturduktan sonra her değişiklikte temel akışı elle tekrar test etme yükünü (regresyon) azaltmak için gerekir. 360'ın temel akışı dört adım ve birden fazla rol içerdiği için elle tekrarlamak her seferinde zaman alır.

### Seçenekler

| Ölçüt | **Playwright** | **Cypress** |
|---|---|---|
| Tarayıcı desteği | Chrome, Firefox ve Safari motoru (WebKit) | Chrome ve Firefox. Safari desteği deneysel. |
| Birden fazla kullanıcı | Aynı testte birden fazla oturum açılabilir. Örnek: program ekibi dönemi başlatır, katılımcı aynı test içinde formu doldurur. | Bir testte tek kullanıcı. Rol değiştirmek için çıkış yapıp yeniden giriş yapmak gerekir. |
| Başlangıç kolaylığı | `codegen`: Tarayıcıda tıklananlar otomatik olarak teste dönüşür. Düşük kod bilgisiyle başlanabilir. | Studio özelliğiyle benzer kayıt imkânı var (deneysel). |
| Next.js ile kullanım | Next.js dokümantasyonunda kurulum rehberi var. | Next.js dokümantasyonunda kurulum rehberi var. |
| CI | GitHub Actions dosyası kurulumda hazır gelir. | GitHub Actions ile çalışır, ayar gerekir. |
| Maliyet | Ücretsiz, açık kaynak | Araç ücretsiz. Bulut panel (Cypress Cloud) ücretli. |
| Öğrenme | Orta. Görsel arayüz (`--ui`) ile kolaylaşır. | Kolay. Görsel arayüzü güçlü. |

### Karar: Playwright

1. **Birden fazla kullanıcıyla çalışabilmesi.** 360'ın temel akışı tek kullanıcıyla bitmiyor: program ekibi dönemi başlatıyor, katılımcılar formu dolduruyor, program ekibi yayımlıyor, katılımcı sonucu görüyor. Playwright bu akışı tek testte çalıştırabiliyor.
2. **Düşük kod bilgisiyle başlanabilmesi.** Senaryolar `codegen` ile kaydedilip temizlenebilir. Takımda kodu yapay zekâ araçları ürettiği için yazılı senaryodan teste geçmek kolay.
3. **Ücretsiz ve takımın düzenine uygun.** GitHub Actions ile çalışır, ek maliyet yok.

### Plan

| Ne zaman | Ne yapılır |
|---|---|
| **Bu iterasyon** | Uçtan uca testler yazılı senaryolarla elle yapılır. Playwright yerelde kuruldu; test hesabıyla giriş ve T1.1.1 testleri `tests/e2e/` klasöründe (#65). |
| **Ekranlar oturunca** | Temel akış ve en kritik 3-5 senaryo Playwright ile otomatikleşir. Testler 360 reposunda `tests/e2e/` klasörüne konur. |
| **Sonraki aşama** | Playwright testleri CI'a eklenir: her PR'da ya da `main`'e birleşince çalışır. Yeri ve sıklığı Tech Lead ve DevOps ile belirlenir. |

**Kurallar:**

- Test hesaplarının bilgileri koda yazılmaz. `.env` dosyasında tutulur, Git'e girmez.
- Sabit bekleme (`waitForTimeout`) kullanılmaz. Playwright'ın kendi beklemesi kullanılır.
- Developer'lardan önemli butonlara ve alanlara `data-testid` eklemeleri istenir. Bu, testlerin tasarım değişikliklerinden etkilenmesini azaltır.

---

## 5. QA çalışma akışı

### Bir story'nin test süreci

1. **Story yazılınca:** QA kabul kriterlerini okur, belirsiz yerleri Product Owner'a sorar ve test case'leri geliştirme bitmeden yazar.
2. **Geliştirme bitince:** Developer PR açar. PR açıklamasında hangi senaryoyu nasıl test ettiğini yazar (PR şablonu). Otomatik kontroller (lint, typecheck, build, Vitest) geçer.
3. **QA testi:** QA story'nin test case'lerini PR önizleme linkinde ya da demo ortamında çalıştırır.
4. **Sonuç:**
   - Bütün test case'ler geçtiyse QA, ClickUp task'ına "QA onaylandı" yorumu yazar.
   - Bir test case kaldıysa QA hata kaydı açar (bölüm 6) ve task'a bağlar. Story geliştirmeye geri döner.
5. **Tekrar test (retest):** Düzeltme gelince QA kalan test case'i tekrar çalıştırır ve çevresindeki akışlarda kısa bir regresyon yapar (bölüm 7).
6. **Done:** Bütün AC'ler geçmiş ve açık Blocker ya da Critical hata kalmamışsa story "Done" olur.

### Test başlangıç ve bitiş kriterleri

| Test başlar, eğer… | Test biter, eğer… |
|---|---|
| Story geliştirilmiş ve PR'ı açılmışsa | Story'nin bütün AC'leri geçmişse |
| Otomatik kontroller (CI) geçiyorsa | Açık Blocker veya Critical hata kalmamışsa |
| Test ortamı ve test hesapları hazırsa | Temel akış baştan sona çalışıyorsa |
| Kabul kriterleri netse ya da açık sorular cevaplanmışsa | Test sonuçları kaydedilmişse (bölüm 8) |

### İterasyon çıkış kriteri

1\. prototip, 5 Aralık'ta şu koşullarla tamamlanmış sayılır:

- Temel akış (bölüm 1) demo ortamında baştan sona hatasız tamamlanıyor.
- Açık Blocker ve Critical hata yok.
- Geliştirilen bütün `Zorunlu` story'ler test edildi. Açık Major hatalar ekipçe bilerek ertelendi ve listelendi.
- Rol ve yetki matrisindeki ❌ işaretli erişimler denendi, hepsi reddediliyor.
- İterasyon sonu QA özeti (bölüm 8) paylaşıldı.

### Kalite Oturumu

Kalite Oturumu'nda QA **kritik seti** (`docs/qa/test-cases.md`, 28 test case, ⭐ ile işaretli) demo ortamında baştan sona çalıştırır, sonucu bölüm 8'deki kayda işler. Kritik set temel akışı ve öncelikli alanları kapsar.

- **Ne zaman:** En az iterasyonda bir kez, Review'dan önce. Önerilen: Haftada iki kez, ayrıca her büyük özellik `main`'e birleştikten sonra. Sıklık ekipçe kesinleşecek (bölüm 10).
- **Çıktı:** Test çalıştırma kaydı ve bulunan hataların ClickUp kayıtları.

### Test case formatı

Story bazlı test case'ler ayrı bir dosyada tutulur: `docs/qa/test-cases.md`. Her AC en az bir test case ile kontrol edilir. Her test case şu alanları taşır:

| Alan | Örnek |
|---|---|
| Test ID | TC-3.7-01 |
| Story / AC | DEG-3.7 AC2 |
| Başlık | Akranda 1 form varken puan gösterilir, değerlendirici adı gösterilmez |
| Öncelik | Kritik |
| Ön koşul | Yayımlanmış dönem. Katılımcının akran ilişkisinde 1 gönderilmiş form var. |
| Adımlar | 1. Katılımcı hesabıyla giriş yap 2. Sonuçlarım sayfasını aç 3. Akran sütununa bak |
| Beklenen sonuç | Akran puanı görünür; değerlendiricinin adı hiçbir yerde görünmez. |
| Gerçekleşen sonuç | Test sırasında doldurulur |
| Sonuç | Geçti / Kaldı / Bloke / Koşulmadı · tarih · test eden kişi. Örnek: `Geçti · 02.12 · Hacer` |

**Her story için test case yazarken:**

- **Olumlu senaryo:** Doğru girdiyle çalışıyor mu?
- **Olumsuz senaryo:** Boş alan, hatalı değer, yetkisiz kullanıcı denendiğinde engelliyor ve anlaşılır bir uyarı gösteriyor mu?
- **Sınır değer:** Tam sınırdaki değer denenir. Örnek: TC-3.7-02 aynı testi 0 formla yapar ve puan yerine "—" göründüğünü (0 yazmadığını) kontrol eder.
- **Yetki:** Bölüm 1'deki matriste ❌ olan her rol için erişim, buton gizli olsa bile adres değiştirilerek de denenir.

---

## 6. Hata kaydı

### Nereye

Hatalar **ClickUp**'ta kaydedilir ve ilgili story'nin task'ına bağlanır. Slack'te ya da sözlü bildirilen hata kaydedilmiş sayılmaz.

### Şablon

```
Başlık:      [DEG-3.7] Akran puanının yanında değerlendiricinin adı görünüyor
Story / AC:  DEG-3.7 AC2
Test case:   TC-3.7-01
Önem:        Critical
Ortam:       Demo · Chrome · commit a1b2c3d

Ön koşul:    Yayımlanmış dönem, katılımcının 1 akran formu gönderilmiş

Nasıl üretilir:
  1. Katılımcı hesabıyla giriş yap
  2. Sonuçlarım sayfasını aç
  3. Akran sütununa bak

Beklenen:    Akran puanı görünür, değerlendiricinin adı görünmez
Gerçekleşen: Akran puanının yanında değerlendiricinin adı görünüyor

Kanıt:       Ekran görüntüsü / video, varsa konsol ve network kaydı
```

**Kurallar:**

- Developer, QA'e soru sormadan hatayı tekrar üretebilmelidir.
- Bir hata, bir kayıt. İki ayrı sorun aynı kayda yazılmaz.
- Yeni hata açmadan önce aynı hatanın kaydı var mı diye aranır.
- Ekran görüntülerinde gerçek kişi verisi bulunmaz.

### Önem seviyeleri

Önem (severity) hatanın etkisini gösterir ve QA belirler. Ne kadar çabuk düzeltileceğine (öncelik) Product Owner ve Tech Lead karar verir.

| Seviye | Anlamı | 360 örneği |
|---|---|---|
| **Blocker** | Test edilemiyor, akış tamamen duruyor. | Giriş yapılamıyor. Dönem başlatılamıyor. |
| **Critical** | Anonimlik veya yetki ihlali, veri kaybı. | Katılımcı başkasının sonucunu görüyor. Değerlendirici kimliği tarayıcıya gidiyor. |
| **Major** | Bir AC karşılanmıyor, önemli işlev yanlış çalışıyor. | Puan yanlış hesaplanıyor. Süre sınırı aşılabiliyor. |
| **Minor** | Küçük işlev sorunu, geçici çözümü var. | Uyarı mesajı yanlış alanın altında çıkıyor. |
| **Trivial** | Görsel ya da metin sorunu. | Yazım hatası, buton hizası bozuk. |

Bu seviyeler ekipçe onaylanacak.

---

## 7. Regresyon testi

Bir hata düzeltildiğinde ya da yeni özellik eklendiğinde, daha önce çalışan bir şeyin bozulup bozulmadığı kontrol edilir.

- **Her Kalite Oturumu'nda:** Temel akış (bölüm 1) baştan sona çalıştırılır. Bu, iterasyonun regresyon testidir.
- **Bir düzeltmeden sonra:** Düzeltilen yerle bağlantılı akışlar da kontrol edilir. Örnek: Puan hesaplaması düzeltildiyse yalnızca hesaplama değil, sonuçların yayımlanması ve katılımcının sonuç ekranı da kontrol edilir.
- **Demo öncesi:** Kritik set tekrar çalıştırılır. Kritik setten Blocker ya da Critical bir test kalırsa demo yapılmaz.

Otomatik regresyon, Playwright testleri eklendikçe genişler (bölüm 4).

---

## 8. Test takibi ve raporlama

### Test çalıştırma kaydı

Her test çalıştırması `docs/qa/test-cases.md` dosyasındaki tabloya ya da ClickUp'a işlenir: tarih, ortam, test case, sonuç, hata kaydı, test eden kişi.

### İterasyon sonu QA özeti

İterasyon sonunda Review'dan önce ekiple paylaşılır:

```
İterasyon 2 · QA özeti
- Test case: toplam / geçti / kaldı / bloke / koşulmadı
- Story: test edilen / QA onaylı / bekleyen
- Açık hatalar: Blocker · Critical · Major · Minor · Trivial sayıları
- Temel akış: çalışıyor / çalışmıyor (son çalıştırma tarihi)
- Bilinen riskler ve ertelenen hatalar
- Cevap bekleyen sorular
```

---

## 9. Sonraki adımlar

| İş | Sahip |
|---|---|
| `docs/qa/test-cases.md`: Zorunlu story'ler için test case'ler ve kritik set (hazırlandı, ekranlar gelince adımlar güncellenecek) | QA |
| Kritik set için test hesapları ve aktarım dosyaları | QA + DevOps / ortak katman ekibi |
| Rol ve yetki matrisinin onayı | Product Owner |
| Önem seviyelerinin ve QA onay sürecinin ekipçe onayı | Tech Lead + QA |
| ~~Playwright yerel kurulumu ve ilk deneme testi~~ Yapıldı (#65) | QA |
| Playwright testlerini CI'a eklemek (ekranlar oturunca) | Tech Lead + DevOps |

---

## 10. Açık sorular

1. ~~Uçtan uca test aracı için Playwright önerisi onaylanıyor mu? (Tech Lead)~~ Onaylandı: Playwright (2026-12-08).
2. Demo ortamının adresi ne, test hesaplarını kim açacak? (DevOps, ortak katman ekibi)
3. Resmi tatiller iş günü sayılıyor mu? (DEG-1.1, 1.2, 1.16 · Product Owner)
4. Aynı gün içinde farklı saatlerde başlayan ve biten dönem kaydedilebilir mi? (DEG-1.2 AC3 · Product Owner)
5. Bir kişinin birden fazla rolü olabilir mi? Yetki testleri buna göre değişir. (Tech Lead)
6. Program yürütücüsü de değerlendirme formu dolduruyor mu? DEG-1.13 bu ilişkiyi tanımlıyor ama DEG-1.14'ün rolleri arasında program yürütücüsü yok. (Product Owner)
7. QA onayı ClickUp'ta nasıl işaretlenecek: ayrı bir durum sütunuyla mı, yorumla mı? (Tech Lead + Product Owner)
8. Kalite Oturumu ne sıklıkla yapılacak? (Tech Lead + QA)
