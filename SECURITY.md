# Güvenlik

360° Değerlendirme kişisel ve hassas veri işler: katılımcıların puanları, yorumları ve anonim değerlendirmeler. Repo herkese açıktır. Bu yüzden bir güvenlik sorununu fark eden herkes aşağıdaki adımları izler.

## Güvenlik açığı nasıl bildirilir?

- **Herkese açık issue, PR yorumu ya da genel kanal mesajı yazma.** Açığı herkes görür.
- **Tech Lead'e (Ahmet Özçelik) Slack'ten doğrudan mesaj at.** Ne gördüğünü, nasıl tekrarlanacağını ve hangi sayfada ya da dosyada olduğunu yaz.
- Gerçek kişi verisi ya da gizli anahtar değeri mesaja yazılmaz; yalnızca nerede olduğu söylenir.
- Açığı doğrulamak için gerçek kişi verisiyle deneme yapma. Yalnızca test hesaplarıyla dene.

Örnek açıklar: bir kullanıcının görmemesi gereken sonucu görmesi, anonim bir değerlendirmede değerlendiricinin anlaşılması, giriş yapmadan bir sayfaya ya da Server Action'a erişilmesi, tarayıcıda gizli bir değerin görünmesi.

## Gizli anahtar sızarsa ne yapılır?

Gizli anahtar: Supabase secret / service role key, Vercel ya da GitHub token'ı, şifre. Bu değerler RLS'yi atlayabilir ya da dağıtımı değiştirebilir.

1. **Hemen Tech Lead'e haber ver.** Anahtarı yenileme yetkisi geliştiricide değildir; Tech Lead anahtarı kimin yenileyeceğini belirler ve yönlendirir.
2. **Anahtar yenilenir.** Eski anahtar iptal edilir, artık çalışmaz.
3. **Yeni anahtar yalnızca Vercel ortam değişkenlerine ve GitHub Secrets'a girilir.** Repoya, `.env.example`'a, koda, PR'a, ClickUp'a ya da yapay zekâ aracına yazılmaz.
4. **Kayıt düşülür.** Ne sızdı, ne zaman fark edildi, ne zaman yenilendi; Tech Lead ilgili ClickUp task'ına not eder.

> Anahtarı commit'ten silmek ya da dosyayı geri almak **yeterli değildir**. Değer Git geçmişinde kalır ve repo herkese açık olduğu için kopyalanmış olabilir. Sızan her anahtar, yenilenene kadar ele geçirilmiş sayılır.

## Önleyici kurallar

- Oturum kontrolü `getClaims()` ile, yetki kontrolü sunucuda yapılır; her Server Action ilk adımda oturum ve rolü denetler. Butonu gizlemek yetki değildir.
- Admin client (RLS'yi atlayan bağlantı) yalnızca `AGENTS.md`'deki listede yazan işlerde kullanılır.
- `.env*` dosyaları commit'lenmez. Gizli değere `NEXT_PUBLIC_` öneki verilmez.

## Otomatik korumalar

- **Secret scanning ve push protection** açık: GitHub, gizli anahtar içeren push'u durdurur.
- **Dependabot güvenlik güncellemeleri** açık: açığı olan bir paket için düzeltme PR'ı açılır.
- **CI'da gizli anahtar taraması**: tarayıcıya giden pakette gizli anahtar ya da onu okuyan kod varsa `ci` kırmızı yanar ([`.github/scripts/check-client-secrets.mjs`](.github/scripts/check-client-secrets.mjs)).

Ayrıntı: [`docs/devops.md`](docs/devops.md) → Şifreler ve anahtarlar.
