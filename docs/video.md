# zen demo video

This kit uses only the loopback app and local demo database. Enable `ZEN_INLINE_EDITS`, `ZEN_TEXT_EDITS`, and `ZEN_CATALOGUE_QA` on the main capture server. Configure the existing seed accounts, Claude, and Vertex ADC. Keep Stripe disabled on the hold server and run a separate local Next.js instance configured for Stripe test mode for shot 06. Set `VIDEO_APP_URL` and `VIDEO_STRIPE_URL` to the respective loopback origins if they differ from 4428 and 4679. Never point the scripts at a deployed instance. Do not enable Playwright debug tracing during sign-in.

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

After editing `video/script.vi.md`, run `python video/voice.py` to recreate the HoaiMy WAV and SRT for every shot. To regenerate one shot, run `python video/voice.py 03-edits` with the desired shot ID. The voice uses +0% at natural speed. Set `EDGE_TTS` if the installed `edge-tts` CLI is outside `PATH`. The four MongoDB paragraphs start at 0, 15, 47, and 64 seconds within that shot, with the fusion card appearing at 25 seconds.

For the owner's voice, replace `video/.work/<shot-id>.wav` and update the matching per-shot `.srt` with cue times measured from that WAV's start. Keep each WAV within the shot's allotted time. Run `python video/assemble.py` with FFmpeg, Pillow and Noto Sans available. The assembler pads visuals and audio and normalizes the finished narration to approximately −16 LUFS. Waits longer than eight seconds are marked in the take's JSON and their middle is cut in assembly.

The outputs are `video/out/zen-demo.mp4`, `video/out/zen-demo.srt`, and `video/out/zen-demo-contact-sheet.jpg`. The review sheet samples one frame every five seconds. Review it at full size for private data and Vietnamese diacritics. Generated media and browser profiles are ignored by Git.
