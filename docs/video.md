# zen demo video

## Wave 3: fixture only

Do not run the historical `--reshoot` command below for this hand-in: it is configured for live Claude/Vertex and external Stripe test checkout. Use an isolated, directly seeded `goc_e2e` replica set with `words` and `visual` READY, local provider fixtures and no external payment account. The buyer handoff in `e2e/buyer-handoff.spec.ts` exercises the relevant local path with the fixtures in `playwright.config.ts`; the legacy capture runner is not a drop-in replacement. The local checkout should visibly be marked as a simulation. Do not show credential entry, IDs from a payment provider or personal data. Use existing capture and assembly components only, with free `vi-VN-HoaiMyNeural` at `+0%` and matching Vietnamese subtitles.

## Historical capture procedure

From the project root, run the entire re-shoot with the local demo MongoDB and its Search indexes running. Configure the three seed account passwords, Claude, Vertex ADC and a Stripe test key as for the app.

```sh
video/capture.sh --reshoot --out video/out/reshoot
```

The re-shoot builds current source once in a temporary project with its own dependency tree. Turbopack cannot resolve a `node_modules` symlink that leaves the project root. In the capture reproduction, that failure left the Next.js build manifest missing and the page returned HTTP 500. Both loopback production servers use the fresh build, with Stripe disabled on the hold server and enabled on the second server. Set `VIDEO_APP_PORT` and `VIDEO_STRIPE_PORT` if 4428 or 4679 are occupied. The runner checks MongoDB Search readiness and fails any take with a browser HTTP error. It writes the build, server and capture logs alongside the MP4, SRT and contact sheet.

The default Studio and catalogue routes are `/` and `/catalogue`. To film an alternate Studio or catalogue, pass `--studio-route /dir-a` or `--catalogue-route /dir-b/catalogue` with routes that support the recorded interactions. Login, seller and admin use the main home route. When running an individual shot against already-running servers, set `VIDEO_APP_URL`, `VIDEO_STRIPE_URL`, `VIDEO_STUDIO_ROUTE` and `VIDEO_CATALOGUE_ROUTE` as needed. Enable `ZEN_INLINE_EDITS`, `ZEN_TEXT_EDITS` and `ZEN_CATALOGUE_QA` on those servers. Keep Playwright debug tracing off during sign-in.

Run from the project root. Each command creates a fresh persistent Chromium profile, authenticates the seeded account in an unrecorded context, records the shot at 1920×1080, saves click coordinates and AI wait durations, and removes the profile. One session per seeded account should run at a time. Re-record any affected shot after changing UI selectors.

| Timeline | Take | Command |
|---|---|---|
| 0:00–0:22 | Title and guest sample | `video/capture.sh 01-title` |
| 0:22–1:05 | AI photo labels and hybrid matches | `video/capture.sh 02-photo` |
| 1:05–1:58 | Pins, budget, inline and text edits | `video/capture.sh 03-edits` |
| 1:58–2:28 | Catalogue Q&A and citations | `video/capture.sh 04-catalogue` |
| 2:28–2:58 | Local hold and cancel | `video/capture.sh 05-hold` |
| 2:58–3:20 | Stripe test-mode checkout entry | `video/capture.sh 06-stripe` |
| 3:20–4:50 | MongoDB proof | `node --env-file=.env video/mongo/run.mjs` |
| 4:50–5:17 | Seller catalogue, stock and lines | `video/capture.sh 07-seller` |
| 5:17–5:43 | Admin orders, revenue and AI cost | `video/capture.sh 08-admin` |
| 5:43–6:00 | Recap | Generated in assembly |

The MongoDB take renders selected mongosh output as clean cards. It uses the current Search indexes, an existing document vector for the hybrid example and a temporary demo SKU for the hold/cancel transaction. The vector and URI stay off-screen. The fixture is removed after the reading. The Stripe take ends at the local test checkout button and leaves the hosted session and billing details outside the recording.

The re-shoot reuses the HoaiMy WAV and SRT when the cached subtitle text matches the script, ignoring whitespace. It synthesizes missing or changed narration. To refresh the cache independently, run `python video/voice.py` or pass one shot ID such as `03-edits`. The voice uses +0% at natural speed. Set `EDGE_TTS` if the installed `edge-tts` CLI is outside `PATH`. The four MongoDB paragraphs start at 0, 15, 47, and 64 seconds within that shot, with the fusion card appearing at 25 seconds.

For the owner's voice, replace `video/.work/<shot-id>.wav` and update the matching per-shot `.srt` with cue times measured from that WAV's start. Keep each WAV within the shot's allotted time. Run `python video/assemble.py` with FFmpeg, Pillow and Noto Sans available. The assembler pads visuals and audio and normalizes the finished narration to approximately −16 LUFS. Waits longer than eight seconds are marked in the take's JSON and their middle is cut in assembly.

Standalone assembly writes `video/out/zen-demo.mp4`, `video/out/zen-demo.srt`, and `video/out/zen-demo-contact-sheet.jpg`. The review sheet samples one frame every five seconds. Review it at full size for private data and Vietnamese diacritics. Generated media and browser profiles are ignored by Git.
