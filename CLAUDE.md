@AGENTS.md

# Claude Code'a özel notlar

Proje kuralları yukarıdaki `AGENTS.md` dosyasındadır. Burada yalnızca Claude Code'a özel eklemeler var.

- Kullanıcıyla Türkçe konuş. Kodda adlandırma İngilizce (bkz. AGENTS.md → Kod kuralları).
- Ekipte kodu yapay zekâ yazıyor; açıklamaları sade tut, teknik terimi ilk kullandığında bir cümleyle açıkla.
- Büyük işi küçük adımlara böl. Her adımdan sonra `npm run lint && npm run typecheck && npm test` çalıştır, sonucu söyle.
- Birden çok dosyayı değiştirdiysen bitirirken değişen dosyaların listesini ve her birinde ne yaptığını yaz. Bu, PR'daki "AI notu" bölümüne girer.
- Silme, migration/SQL ve yeni paket kurma komutlarından önce dur ve onay iste.
- Arayüz yazmadan önce `docs/design/design-rules.md` dosyasını oku.
