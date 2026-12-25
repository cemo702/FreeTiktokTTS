# FreeTiktokTTS

[Türkçe](README.md) | **English**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/cemo702/FreeTiktokTTS?include_prereleases)](https://github.com/cemo702/FreeTiktokTTS/releases)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FF813F?logo=buy-me-a-coffee&logoColor=white)](https://buymeacoffee.com/cemo7028)

**A free desktop app that reads TikTok and YouTube live chat aloud with local Piper TTS voices.** Speech synthesis runs entirely on your computer.

<p align="center">
  <img src="docs/screenshots/main.png" alt="FreeTiktokTTS main screen — live comments in the queue, speech in progress" width="820">
</p>

## Screenshots

| Giveaway — participants and winners | Settings — voices, filters, history | About — updates & support |
|:---:|:---:|:---:|
| ![Giveaway tab — duration, participants and winners](docs/screenshots/giveaway.png) | ![Settings tab — voices, filters and history settings](docs/screenshots/settings.png) | ![About tab — version, update and donate buttons](docs/screenshots/about.png) |

> Comments shown in the screenshots are demo data.

## Features

- 🔊 **Local TTS** — the [Piper](https://github.com/OHF-Voice/piper1-gpl) engine runs fully offline; every comment is voiced instantly — as fast as cloud services, but your audio never leaves your computer
- 🌍 **Automatic language detection** — comments starting with an English word or containing 2+ English words are read with the English voice; everything else is read in Turkish. Both engines stay warm side by side
- 🎁 **Event support** — gifts, subscribes and likes can be announced
- 🧹 **Advanced filters** — profanity masking (mask/\*\*\*/beep/skip), spam & repeat protection, per-user cooldown, blocklist/allowlist, regex rules, link/tag cleanup, skipping Cyrillic-script comments
- 📋 **Queue control** — ordered reading with adjustable pacing gaps, "read now" / "skip" buttons
- ⏯️ **Scroll Lock pause** — pause/resume comment reading with one key during a stream, even when the app is in the background or unfocused; comments keep queueing and giveaway/winner announcements are unaffected; the Pause button in the UI is a fallback
- 🪟 **Stream overlay** — arrange giveaway elements and gift animations in a separate window for OBS or TikTok LIVE Studio
- 💾 **Persistent comment history** — every comment (read and skipped, with reasons) is written to disk and searchable afterwards, with diacritics-insensitive search
- 🗣️ **Voice catalog** — dozens of Piper voices downloadable from Hugging Face; a separate voice can be picked for English
- 🔄 **Auto-update** — the app checks GitHub on launch and installs new releases on restart
- 🪶 **Lightweight** — UI + engine use ~500 MB of RAM; history runs off disk

## TikTok and YouTube

Use the two **ON/OFF** switches in the live tab. Turn on both to read comments in a shared queue. Turning one off disconnects that source and removes its pending comments. Scroll Lock pauses both together.

- **TikTok:** Enter the username and switch TikTok on. No YouTube key is needed.
- **YouTube:** Click the channel name. [Enable YouTube Data API v3 in Google Cloud](https://console.cloud.google.com/apis/library/youtube.googleapis.com), create an API key under **Credentials** and restrict it to YouTube Data API v3. Save your `@handle` and key under **Settings → YouTube live chat**. Return to the live tab and switch YouTube on.

YouTube skips earlier messages on connection. While waiting for a stream, the app checks recent uploads once a minute and searches for live videos every 20 minutes. [API quota limits](https://developers.google.com/youtube/v3/determine_quota_cost) can delay connection. No YouTube requests are sent while the switch is off. The viewer count is for TikTok.

## Stream overlay

1. In **Stream Overlay**, select the visible elements and a portrait or landscape layout.
2. Open the transparent **Edit window** and drag elements into place, resize using corners, rotate, or hold Alt and drag an edge to crop. Select an element and use 🔒 to lock it. Switch to **Open live window** before streaming to hide editing outlines.
3. In OBS or LIVE Studio, add Window Capture and select the overlay window. Transparency depends on the capture method; verify it in your live preview.
4. Alternatively, copy the browser source URL and add it as an OBS Browser Source with your desired resolution (e.g. 1080 × 1920 portrait). LIVE Studio support for local links may vary. Keep the application open.
5. Enter the gift name exactly as TikTok shows it, choose a GIF/PNG/WebP, and use **Test**. Gift effects work even when gift speech is disabled.
6. Add a scrolling message with an optional gift trigger. Assign different animations before and after the message and use **Test** to preview the sequence. `{gönderen}` is replaced by the sender's name.

The URL works only on this computer and contains a private access token; do not share it. The overlay cannot start if local port 18765 is already in use.

## Install

1. Download the latest `FreeTiktokTTS-Setup-x.y.z.exe` from [**Releases**](https://github.com/cemo702/FreeTiktokTTS/releases)
2. Run the installer (per-user install, no admin rights required)
3. Open the app and [set up TikTok or YouTube](#tiktok-and-youtube).

> Windows may show a SmartScreen warning on first run (unsigned installer): click **"More info" → "Run anyway"**. The app is open source — you can also [build it yourself](#building-for-developers).

Updates are automatic: the app checks on launch and installs the new version when restarted.

## System Requirements

- **OS:** Windows 10 / 11 (64-bit)
- **CPU:** any modern dual-core is enough — **no GPU required**, synthesis runs entirely on the CPU
- **RAM:** 4 GB recommended (app + engine use ~500 MB)
- **Disk:** ~1 GB free space (app ~600 MB + ~60 MB per voice model)
- **Internet:** required for the live stream feed; **synthesis is fully local** — comment text and audio are never sent to any cloud service

*Piper uses onnxruntime's CPU runtime; no graphics card, CUDA or special drivers are needed.*

## Building (for developers)

```bash
git clone https://github.com/cemo702/FreeTiktokTTS.git
cd FreeTiktokTTS
npm install          # engine + voice model installed idempotently (setup-voice.mjs)
npm run setup:voice  # completes anything missing (venv + model.onnx)
npm test             # 150+ tests
npm run dist         # produces the installer (dist/)
```

Build requirements: Node.js 20+, Python 3.10+ (for the venv), internet access (first run downloads the model + pip packages).

## Releasing (for maintainers)

Use `npm run release` to publish a version. The script runs the tests, builds the installer and verifies `latest.yml` and the `.blockmap` before publishing. If the version, file name or SHA-512 does not match, it refuses to publish, so automatic updates never hit the "Update check failed" error.

```bash
# 1) bump package.json and add the src/shared/changelog.js entry
# 2) commit the changes (the working tree must be clean)
git add -A && git commit -m "Description + 1.5.0"
# 3) on the main branch, signed in with gh, publish
npm run release
```

Dry run: `npm run release -- --dry-run` (tests + build + verification; no tag, push or GitHub release). Other options: `--skip-tests`, `--skip-build`, `--no-push`, `--no-desktop`, `--notes <file>`.

The script creates the version tag, pushes `main` and the tag, uploads the installer + `latest.yml` + `.blockmap` to the GitHub release, verifies the upload and copies the installer to your desktop.

## Legal note

This project is independent of TikTok, ByteDance, YouTube and Google. TikTok connections use the streamer username you enter. When YouTube is on, the app requests channel, stream and chat data from Google APIs. The API key is stored encrypted on Windows and sent only to Google.

## Credits

- [`tiktok-live-connector`](https://github.com/zerodytester/TikTok-Chat-Reader) — TikTok LIVE event stream (AGPL-3.0)
- [`piper1-gpl`](https://github.com/OHF-Voice/piper1-gpl) — fast, local neural TTS
- [99eren99/piper-turkish-tts](https://huggingface.co/99eren99/piper-turkish-tts) — bundled Turkish voice model
- [eSpeak NG](https://github.com/espeak-ng/espeak-ng) — phoneme generation
- [Electron](https://www.electronjs.org/) — desktop shell

## Support 💛

The app is free and always will be. If you'd like to support development:

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FF813F?style=for-the-badge&logo=buy-me-a-coffee&logoColor=white)](https://buymeacoffee.com/cemo7028)
[![PayPal](https://img.shields.io/badge/PayPal-Donate-00457C?style=for-the-badge&logo=paypal&logoColor=white)](https://www.paypal.com/donate/?hosted_button_id=L5CEV9BV2EBUG)

## License

Released under the [GNU Affero General Public License v3.0 (AGPL-3.0)](LICENSE). In short: use it, change it, share it — but derivatives must stay under the same license.
