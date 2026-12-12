# Katkı rehberi

Bu sayfa bir işi baştan sona nasıl yapacağını kısaca anlatır. Kuralların ayrıntısı ve gerekçesi:

- [`docs/devops.md`](docs/devops.md): dallar, PR, ortamlar, commit mesajı
- [`AGENTS.md`](AGENTS.md): kod kuralları, klasör yapısı, veritabanı kuralları (yapay zekâ araçları da bunu okur)
- [`docs/design/design-rules.md`](docs/design/design-rules.md): arayüz kuralları
- [`docs/test.md`](docs/test.md): neyin, nasıl test edileceği
- [`SECURITY.md`](SECURITY.md): güvenlik açığı ya da sızan anahtar

## Editör

Dosyalar LF satır sonu, 2 boşluk girinti ve UTF-8 ile kaydedilir ([`.editorconfig`](.editorconfig)). VS Code'da önerilen **EditorConfig** eklentisini kur; Cursor ve WebStorm ayarı kendiliğinden okur.

## Adım adım

```bash
git switch dev && git pull origin dev
git switch -c feature/US-1.2.6-bulk-question-import
# ... kodla, her task'ı ayrı commit'le ...
npm run lint && npm run typecheck && npm run build && npm test
git pull origin dev        # dev'deki yenilikleri al, çakışma varsa lokalde çöz
git push -u origin feature/US-1.2.6-bulk-question-import
```

1. **Dal `dev`'den açılır.** Adı: `feature|fix|chore/US-x.y.z-kisa-ad`. Story'ye bağlı olmayan işte `chore/CU-<task-kimliği>-kisa-ad`. Ne story'ye ne task'a bağlı küçük düzeltmelerde bakım task'ı kullanılır: `fix/CU-z8r3febjb0-kisa-ad`.
2. **Her task ayrı commit olur.** Commit gövdesine task'ın ClickUp kimliği yazılır (`CU-...`).
3. **Push etmeden önce kontrolleri lokalde çalıştır.** CI aynı komutları çalıştırır; lokalde yeşilse CI'da da yeşil olur.
4. **PR `dev`'e açılır.** Başlık: `feat: US 1.2.6 toplu soru yükleme` (tür İngilizce, açıklama Türkçe, küçük harfle başlar, sonda nokta yok). Açıklama şablonla gelir; **AI notu** boş bırakılmaz.
5. **İnceleyici otomatik eklenir** ([`.github/CODEOWNERS`](.github/CODEOWNERS)). Onay ve birleştirme Tech Lead'dedir; birleşince dal silinir.

Bir user story = bir dal = bir PR. Veritabanına dokunan iş iki PR'dır: önce `divizyon-veri`'de migration, sonra bu repoda kod.

## Kontroller ve kırmızıysa ne yapılır

| Kontrol | Ne bakar | Kırmızıysa |
|---|---|---|
| `ci` | `npm ci` → lint → typecheck → build → gizli anahtar taraması → test | PR'daki kırmızı kontrolün **Details** bağlantısından logu aç, ilk hatayı bul. Aynı komutu lokalde çalıştır (ör. `npm run typecheck`), düzelt, **aynı dala** push et. Yeni PR açma. |
| `adlandirma` | Dal adı, PR başlığı, commit'lerde `CU-` kimliği | Başlık yanlışsa PR başlığını düzenle, kontrol kendiliğinden yeniden çalışır. Commit'te kimlik eksikse `git commit --amend` ya da `git rebase -i` ile ekle, `git push --force-with-lease` ile gönder. Dal adı yanlışsa doğru adla yeni dal aç, push et, eski PR'ı kapatıp yenisini aç. |
| `codeql` | Koddaki güvenlik açıkları | Bulgu PR'da ilgili satıra not olarak düşer. Notu oku, açığı kapat; yanlış alarm olduğunu düşünüyorsan Tech Lead'e sor. |
| `bagimlilik-incelemesi` | Eklenen paket sürümünde bilinen yüksek/kritik açık | Paketi açığı kapatılmış sürümle değiştir; yoksa Tech Lead'e sor. |
| `sira` | `main`'e yalnızca `dev`'den PR | PR'ı `dev`'e aç. |
| `review` | Yapay zekâ incelemesi, yorum bırakır | Zorunlu değildir, PR'ı engellemez. Yorumları oku, haklıysa düzelt. |

- Gizli anahtar taraması kırmızıysa tarayıcıya giden bir dosya gizli anahtarı okuyor demektir. Anahtarı okuyan kodu sunucu dosyasına taşı; çözemezsen Tech Lead'e sor.
- Senin değişikliğinle ilgisiz görünen bir hata varsa (ör. `dev`'deki son `ci` çalışması da kırmızı) Tech Lead'e yaz.
- Kontrolü kapatarak, testi silerek ya da atlatarak "geçirme".
