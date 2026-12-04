/**
 * Surum gecmisi: Hakkinda sekmesinde gosterilir (en yeniden eskiye).
 *
 * Yeni surum cikarken bu listenin EN USTUNE bir girdi eklenir.
 * test/changelog.test.js, en ust girdinin surumunu package.json surumuyle
 * eslesmeye zorlar: surumu artirip changelog girdisi eklemeyi unutursan
 * test patlar.
 *
 * Girdi bicimi:
 *   { version: 'x.y.z', date: 'YYYY-MM-DD', tr: ['madde', ...], en: ['item', ...] }
 */
export const CHANGELOG = [
  {
    version: '1.5.0',
    date: '2026-12-04',
    tr: [
      'Scroll Lock ile yorum okuma tek tuşla duraklatılıp devam ettiriliyor; uygulama arka planda veya odakta değilken de çalışır',
      'Duraklatma anında çalan yorum anında kesilir ve devam edince baştan okunur; yorumlar arka planda kuyruğa alınmaya devam eder',
      'Duraklatma yalnızca yorumları kapsar; çekiliş ve kazanan anonsları etkilenmez',
      'Arayüze Duraklat/Devam düğmesi ve duraklatma rozeti eklendi; Scroll Lock kaydedilemezse düğme kullanılabilir',
      'Kiril alfabesiyle yazılan yorumlar tamamen atlanıyor; Türkçe sesin bunları “a, b, i” diye okuması engelleniyor'
    ],
    en: [
      'Pause and resume comment reading with a single Scroll Lock press; it works even when the app is in the background or unfocused',
      'The currently playing comment stops instantly and is replayed from the start on resume; comments keep queueing in the background',
      'Pausing affects comments only; giveaway and winner announcements are unaffected',
      'Added a Pause/Resume button and a paused badge to the UI; the button is a fallback if Scroll Lock cannot be registered',
      'Comments written in the Cyrillic alphabet are skipped entirely, preventing the Turkish voice from reading them as “a, b, i”'
    ]
  },
  {
    version: '1.4.1',
    date: '2026-12-01',
    tr: [
      'TikTok sohbetindeki @etiketler artık hiç okunmuyor: mesajdaki mentionUsers/atUser alanlarından gelen tam adlarla eşleşen çok kelimeli ve emoji içeren kullanıcı adları da tamamen temizleniyor',
      'Etiket okuma varsayılanı “Etiketi okuma” (strip) oldu; ayarlardaki dört seçenek korunuyor',
      'Çekiliş sekmesi ekran görüntüsü README’ye eklendi',
      'Yayınlama script’i eklendi: test + derleme sonrası latest.yml, SHA-512 ve .blockmap doğrulanıyor; eksik veya uyuşmazsa yayın durduruluyor, böylece otomatik güncelleme hatası oluşmuyor'
    ],
    en: [
      'TikTok chat @mentions are no longer read at all: exact names from the message mentionUsers/atUser fields remove multi-word and emoji nicknames completely',
      'The default mention mode is now “Do not read” (strip); all four options remain in Settings',
      'Added a Giveaway tab screenshot to the README',
      'Added a release script: after tests + build it verifies latest.yml, SHA-512 and the .blockmap; publishing stops when anything is missing or mismatched, so the auto-update error cannot recur'
    ]
  },
  {
    version: '1.4.0',
    date: '2026-11-30',
    tr: [
      'Çekiliş sekmesi eklendi: yayında yorumlara tek başına “katıl” yazan her farklı kullanıcı otomatik toplanıyor; süre bitince kazananlar eşit şansla ve tekrarsız seçiliyor',
      'Çekiliş süresi 1–600 dakika arasında ayarlanıyor; sayaç çalışırken de değiştirilebiliyor, girilen süre geçen süreden kısa veya eşitse çekim anında yapılıyor',
      '1–10 kazanan seçilebiliyor; başlangıç, son anonslar ve kazananlar sesli duyuruluyor, katılım yorumları normal TTS ile okunmuyor',
      'Çekiliş durumu kalıcı: uygulama kapanıp açılsa da sayaç devam ediyor, süre kapalıyken bittiyse açılışta çekim yapılıyor',
      'Canlı sekmede kompakt çekiliş sayacı; katılımcı listesi, kazananları tekrar okuma ve sıfırlama eklendi'
    ],
    en: [
      'Added a Giveaway tab: every unique user who types “katıl” on its own in the live chat is collected automatically; when time is up, winners are picked at equal odds without duplicates',
      'Giveaway duration can be set from 1 to 600 minutes; it can be changed while the countdown runs, and if the entered duration is less than or equal to the elapsed time the draw happens immediately',
      'Choose 1–10 winners; the start, final countdowns and winners are announced by voice, while join comments are not read by the normal TTS',
      'Giveaway state is persistent: the countdown continues after the app is closed and reopened, and if time ran out while closed the draw happens at startup',
      'Compact giveaway counter on the Live tab, plus a participant list, re-reading the winners and resetting'
    ]
  },
  {
    version: '1.3.3',
    date: '2026-11-25',
    tr: [
      'Bağlantı canlı görünüp hiç olay gelmediğinde (sessiz soket) uygulama 90 sn içinde kendiliğinden yeniden bağlanıyor; yayın açıldığında Durdur+Başlat gerekmiyor',
      'Bağlantı kurulumu 45 sn içinde tamamlanmazsa sonsuza kadar asılı kalmak yerine yeniden deneniyor',
      'TTS motoru yanıt vermezse 20 sn sonra istek iptal edilip motor yeniden başlatılıyor; tek bir takılma tüm okumayı kilitlemiyor',
      'Ses motoru açılışta kurulamazsa uygulama kilitlenmiyor; ilk tıklamada ve periyodik olarak yeniden deneniyor'
    ],
    en: [
      'When a connection looks live but no events arrive (silent socket), the app reconnects by itself within 90 seconds; no manual Stop+Start needed when the stream goes live',
      'If connection setup does not finish within 45 seconds, it retries instead of hanging forever',
      'If the TTS engine stops responding, the request is cancelled after 20 seconds and the engine is restarted; a single stall no longer locks all reading',
      'If the audio engine cannot start, the app no longer locks up; it retries on the first click and periodically'
    ]
  },
  {
    version: '1.3.2',
    date: '2026-10-28',
    tr: [
      'Otomatik bağlanma düzeltildi: kapanmayan bir soket yeniden deneme döngüsünü kilitleyip uygulamayı sessiz bırakabiliyordu; yayın açıldığında artık kendiliğinden bağlanıp okumaya başlıyor'
    ],
    en: [
      'Fixed automatic connection: a socket that never finished closing could block the reconnect loop and leave the app silent; it now connects and starts reading by itself when the stream goes live'
    ]
  },
  {
    version: '1.3.1',
    date: '2026-10-25',
    tr: [
      'Sürüm geçmişi sağ kolona taşındı: artık Güncellemeler kartının içinde, güncelleme durumunun altında listeleniyor; uzayan geçmiş kartın içinde kayıyor'
    ],
    en: [
      'Version history moved to the right column: now listed inside the Updates card below the update status; long histories scroll within the card'
    ]
  },
  {
    version: '1.3.0',
    date: '2026-10-24',
    tr: [
      'Hakkında sekmesinde sürüm geçmişi (changelog) eklendi',
      'Hakkında: Güncellemeler kartı sağda panelin dibine kadar uzuyor; Hakkında kartı bağış bölümünün altına taşındı',
      'Settings: Ses yönetimi kartı boy olarak kısaltıldı; Arayüz/Interface bölümü sol kolonda ses yönetiminin altına alındı; Piper kataloğu sağ kolonu dolduruyor'
    ],
    en: [
      'Added version history (changelog) in the About tab',
      'About: Updates card now stretches to the bottom on the right; About card moved below the donation section',
      'Settings: Voice manager card compacted; Interface section moved below it in the left column; Piper catalog fills the right column'
    ]
  },
  {
    version: '1.2.3',
    date: '2026-10-24',
    tr: [
      'Yayın kapanınca eski yorumların tekrar okunması giderildi',
      'Yorumlar TikTok mesaj numarasına göre tekilleştiriliyor (yeniden bağlanmada gelen tekrar paketleri okunmaz)',
      'Yayın bitince birikmiş kuyruk temizlenir, "Durdur" kuyruğu boşaltır',
      'Yeniden bağlanma denemeleri arasında eski bağlantılar düzgün kapatılıyor (hayalet olaylar bitti)'
    ],
    en: [
      'Fixed old comments being re-read after the live stream ended',
      'Comments are deduplicated by TikTok message ID (replayed packets on reconnect are ignored)',
      'Pending queue is cleared when the stream ends; "Stop" also clears the queue',
      'Old connections are properly closed between reconnect attempts (no more ghost events)'
    ]
  },
  {
    version: '1.2.2',
    date: '2026-10-23',
    tr: [
      'Settings ve Hakkında sekmelerinde sağdaki ölü boşluk kaldırıldı (iki kolonlu kart yerleşimi)'
    ],
    en: [
      'Removed the dead space on the right of the Settings and About tabs (two-column card grid)'
    ]
  },
  {
    version: '1.2.1',
    date: '2026-10-19',
    tr: [
      'Hakkında, Settings sekmesinden ayrı kendi sekmesi oldu',
      'Büyük bağış butonları: Buy me a coffee ve PayPal'
    ],
    en: [
      'About became its own tab, separate from Settings',
      'Large donation buttons: Buy me a coffee and PayPal'
    ]
  },
  {
    version: '1.2.0',
    date: '2026-10-19',
    tr: [
      'Açık kaynak ilk sürüm (AGPL-3.0 lisansı)',
      'Otomatik güncelleme: yeni sürümler uygulama içinden kurulur',
      'Türkçe ve İngilizce README, Hakkında kartı'
    ],
    en: [
      'First open-source release (AGPL-3.0 license)',
      'Automatic updates: new versions install from within the app',
      'Turkish and English README, About card'
    ]
  }
];

export default CHANGELOG;
