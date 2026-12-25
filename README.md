# FreeTiktokTTS

**Türkçe** | [English](README.en.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/cemo702/FreeTiktokTTS?include_prereleases)](https://github.com/cemo702/FreeTiktokTTS/releases)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FF813F?logo=buy-me-a-coffee&logoColor=white)](https://buymeacoffee.com/cemo7028)

**TikTok ve YouTube canlı yayın yorumlarını bilgisayarında çalışan Piper TTS ile okuyan ücretsiz masaüstü uygulaması.** Seslendirme için bulut hizmeti kullanmaz.

<p>
<em>Free TikTok and YouTube live chat reader with local Piper TTS voices.</em>
</p>

<p align="center">
  <img src="docs/screenshots/main.png" alt="FreeTiktokTTS ana ekran — canlı yorumlar kuyrukta, sesli okuma sürüyor" width="820">
</p>

## Ekran Görüntüleri

| Çekiliş — katılımcılar ve kazananlar | Settings — sesler, filtreler, geçmiş | Hakkında — güncelleme ve destek |
|:---:|:---:|:---:|
| ![Çekiliş sekmesi — süre, katılımcılar ve kazananlar](docs/screenshots/giveaway.png) | ![Settings sekmesi — sesler, filtreler, geçmiş ayarları](docs/screenshots/settings.png) | ![Hakkında sekmesi — sürüm, güncelleme ve bağış butonları](docs/screenshots/about.png) |

> Görsellerdeki yorumlar tanıtım amaçlı örnek verilerdir.

## Özellikler

- 🔊 **Lokal TTS** — [Piper](https://github.com/OHF-Voice/piper1-gpl) motoru, tamamen çevrimdışı; her yorum anında seslendirilir — bulut servisleri kadar hızlı, ama ses asla bilgisayarından çıkmaz
- 🌍 **Otomatik dil seçimi** — İngilizce başlayan/2+ İngilizce kelime içeren yorumlar İngilizce sesle, diğerleri Türkçe sesle okunur; iki motor yan yana sıcak kalır
- 🎁 **Olay desteği** — hediye, abone ve like olayları okunabilir
- 🧹 **Gelişmiş filtreler** — küfür maskeleme (mask/\*\*\*/beep/atla), spam ve tekrar koruması, kullanıcı soğutması, kara liste/beyaz liste, regex kuralları, link/etiket temizleme, Kiril alfabesiyle yazılan yorumları atlama
- 📋 **Kuyruk kontrolü** — sıralı okuma, temposu ayarlanabilir boşluklar, "hemen oku"/"atla" düğmeleri
- ⏯️ **Scroll Lock ile duraklat** — yayın sırasında yorum okumayı tek tuşla duraklat/devam ettir; uygulama arka planda veya odakta değilken de çalışır, yorumlar kuyruğa alınmaya devam eder, çekiliş/kazanan anonsları etkilenmez; arayüzdeki Duraklat düğmesi yedektir
- 🪟 **Yayın katmanı** — çekiliş öğelerini ve hediye animasyonlarını ayrı bir pencerede düzenleyip OBS veya TikTok LIVE Studio'da yayın üzerine yerleştir
- 💾 **Kalıcı yorum geçmişi** — tüm yorumlar (okunan + atlanan + sebepler) diske yazılır; Türkçe karakter duyarsız arama ile geriye dönük bulunur
- 🗣️ **Ses kataloğu** — Hugging Face'ten onlarca Piper sesi indirilebilir; İngilizce için ayrı ses seçilebilir
- 🔄 **Otomatik güncelleme** — yeni sürüm GitHub'a düşünce uygulama kendisi haber verir
- 🪶 **Hafif** — arayüz + motor ~500 MB RAM; geçmiş özelliği disk üstünde çalışır

## TikTok ve YouTube

**Yayın** sekmesindeki iki kaydırmalı anahtarla istediğiniz platformu **ON** konumuna getirin. İkisi de açıksa yorumlar aynı seslendirme kuyruğuna girer. **OFF** yalnızca o platformun bağlantısını keser ve bekleyen yorumlarını kaldırır. Scroll Lock her iki platformu birlikte duraklatır.

- **TikTok:** Kullanıcı adınızı yazıp TikTok’u açın. YouTube anahtarı gerekmez.
- **YouTube:** Kanal adına tıklayın. [Google Cloud’da YouTube Data API v3’ü etkinleştirin](https://console.cloud.google.com/apis/library/youtube.googleapis.com), **Kimlik bilgileri** bölümünde API anahtarı oluşturup kullanımını YouTube Data API v3 ile sınırlayın. **Settings → YouTube canlı sohbeti** bölümünde `@kanal` adını ve anahtarı kaydedin. Yayın sekmesine dönüp YouTube’u açın.

YouTube ilk bağlantıda eski mesajları atlar. Yayın yokken son videoları dakikada bir kontrol eder, ayrıca 20 dakikada bir canlı yayın araması yapar. [API kotası](https://developers.google.com/youtube/v3/determine_quota_cost) dolarsa bağlantı gecikebilir. YouTube kapalıyken istek gönderilmez. İzleyici sayacı TikTok’a aittir.

## Yayın katmanı

1. **Yayın Katmanı** sekmesinde gösterilecek öğeleri seçin ve dikey/yatay yerleşimi belirleyin.
2. **Pencereyi düzenle** ile şeffaf pencereyi açın; öğeleri sürükleyin, köşelerinden boyutlandırın, döndürün veya Alt tuşuyla kenarlarından kırpın. Öğeyi seçip 🔒 ile kilitleyin. Yayından önce **Yayın penceresini aç** ile düzenleme işaretlerini gizleyin.
3. OBS veya LIVE Studio'da Pencere Yakalama ile bu pencereyi seçin. Şeffaflık yakalama yöntemine göre değişebilir; gerçek yayın önizlemesinde kontrol edin.
4. OBS için **Tarayıcı bağlantısını kopyala** düğmesini kullanabilir, Tarayıcı Kaynağı ekleyip çözünürlüğü yayınınıza göre ayarlayabilirsiniz (ör. dikey 1080 × 1920). LIVE Studio'da yerel bağlantı desteği sürüme göre değişebilir. Uygulama açık kalmalıdır.
5. Hediye adını TikTok'taki adıyla girip GIF/PNG/WebP seçin; **Test et** ile deneyin. Hediye seslendirmesi kapalı olsa da efektler gösterilir.
6. **Kayar yazı ekle** ile metin ve isteğe bağlı tetikleyici hediye belirleyin. Önce/sonra kutularına farklı animasyonlar seçebilir ve sırayı **Test et** ile deneyebilirsiniz. `{gönderen}` gönderen kişinin adıyla değiştirilir.

Bağlantı yalnızca bu bilgisayarda çalışır ve özel bir erişim anahtarı içerir; paylaşmayın. 18765 numaralı yerel port kullanımda ise katman başlatılamaz.

## Kurulum

1. [**Releases**](https://github.com/cemo702/FreeTiktokTTS/releases) sayfasından en yeni `FreeTiktokTTS-Setup-x.y.z.exe` dosyasını indir
2. Kur — varsayılan ayarlarla (kullanıcı başına kurulum, yönetici hakkı gerekmez)
3. Uygulamayı açıp [TikTok veya YouTube bağlantısını](#tiktok-ve-youtube) ayarla.

> Windows ilk seferde SmartScreen uyarısı gösterebilir (imzasız kurulum): **"Daha fazla bilgi" → "Yine de çalıştır"** de. Uygulama açık kaynaklıdır; istersen [kaynak koddan kendin derleyebilirsin](#derleme-geliştiriciler-için).

Güncellemeler otomatik: uygulama açılışta kontrol eder, yeni sürüm varsa indirip yeniden başlatınca kurar.

## Sistem Gereksinimleri

- **İşletim sistemi:** Windows 10 / 11 (64-bit)
- **İşlemci:** herhangi bir modern çift çekirdek CPU yeterli — **GPU gerekmez**, seslendirme tamamen CPU'da çalışır
- **RAM:** 4 GB önerilir (uygulama + motor ~500 MB RAM kullanır)
- **Disk:** ~1 GB boş alan (uygulama ~600 MB + her ses modeli ~60 MB)
- **İnternet:** canlı yayın akışı için gerekir; **seslendirme tamamen yereldir** — yorum metni ve ses hiçbir bulut servisine gönderilmez

*Piper, onnxruntime'ın CPU çalışma zamanını kullanır; ekran kartı, CUDA veya özel sürücü gerekmez.*

## Derleme (geliştiriciler için)

```bash
git clone https://github.com/cemo702/FreeTiktokTTS.git
cd FreeTiktokTTS
npm install          # motor + ses modeli idempotent kurulur (setup-voice.mjs)
npm run setup:voice  # eksik kalmışsa tamamla (venv + model.onnx)
npm test             # 150+ test
npm run dist         # kurulum paketini üret (dist/)
```

Derleme gereksinimleri: Node.js 20+, Python 3.10+ (venv için), internet (ilk kurulumda model + pip paketleri).

## Yayınlama (bakımcılar için)

Sürüm yayınlamak için `npm run release` kullanın. Script testleri çalıştırır, kurulum paketini üretir ve yayından önce `latest.yml` ile `.blockmap` dosyalarını doğrular. Sürüm, dosya adı veya SHA-512 uyuşmazsa yayın yapmaz; böylece otomatik güncelleme "Güncelleme kontrol edilemedi" hatasına düşmez.

```bash
# 1) package.json sürümü + src/shared/changelog.js girdisini güncelle
# 2) Değişiklikleri commit et (çalışma ağacı temiz olmalı)
git add -A && git commit -m "Aciklama + 1.5.0"
# 3) main dalında, gh ile giriş yapmışken yayınla
npm run release
```

Yayın öncesi deneme: `npm run release -- --dry-run` (test + build + doğrulama yapar; etiket, push ve GitHub release oluşturmaz). Diğer seçenekler: `--skip-tests`, `--skip-build`, `--no-push`, `--no-desktop`, `--notes <dosya>`.

Script sürüm etiketini oluşturur, `main` dalını ve etiketi push eder, installer + `latest.yml` + `.blockmap` dosyalarını GitHub release'ine yükler, yüklemeyi doğrular ve installer'ı masaüstüne kopyalar.

## Yasal not

Bu proje TikTok, ByteDance, YouTube veya Google ile bağlantılı değildir. TikTok için kullanıcının girdiği yayıncı adı kullanılır. YouTube açıkken kanal, yayın ve sohbet bilgileri Google API’lerinden istenir. API anahtarı Windows’ta şifreli saklanır ve yalnızca Google’a gönderilir.

## Krediler

- [`tiktok-live-connector`](https://github.com/zerodytester/TikTok-Chat-Reader) — TikTok LIVE olay akışı (AGPL-3.0)
- [`piper1-gpl`](https://github.com/OHF-Voice/piper1-gpl) — hızlı, lokal nöral TTS
- [99eren99/piper-turkish-tts](https://huggingface.co/99eren99/piper-turkish-tts) — paketli Türkçe ses modeli
- [RHVoice / eSpeak NG](https://github.com/espeak-ng/espeak-ng) — fonem üretimi
- [Electron](https://www.electronjs.org/) — masaüstü çatısı

## Destek ol 💛

Bu uygulama ücretsizdir ve öyle kalacak. Geliştirmeyi desteklemek istersen:

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FF813F?style=for-the-badge&logo=buy-me-a-coffee&logoColor=white)](https://buymeacoffee.com/cemo7028)
[![PayPal](https://img.shields.io/badge/PayPal-Ba%C4%9F%C4%B1%C5%9F%20yap-00457C?style=for-the-badge&logo=paypal&logoColor=white)](https://www.paypal.com/donate/?hosted_button_id=L5CEV9BV2EBUG)

## Lisans

Bu proje [GNU Affero Genel Kamu Lisansı v3.0 (AGPL-3.0)](LICENSE) altında yayınlanır. Kısaca: kullan, değiştir, dağıt — ama türevi de aynı lisansla açık kalmak zorunda.

---
*Tam İngilizce sürüm: [README.en.md](README.en.md)*
