# Studio UI judging

The owner set a target of 10/10 in design, usability, creativity and content, with a maximum of eight rounds. The builder is GPT-6.2 Sol gservices. Independent judging uses GPT-6.3 Astra gservices in read-only mode.

| Round | Design | Usability | Creativity | Content | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | 7.4 | 6.1 | 8.0 | 5.8 | `test-results/judging/round-1/` |
| 2 | 8.1 | 7.6 | 8.3 | 7.7 | `test-results/judging/round-2/` |

The evidence covers Vietnamese home, scene review, matched scene, sign-in, cart, held order, seller, administrator, empty cart and sign-in error at 1440 px light, 1440 px dark and 390 px light. Each screening run also writes its axe results as `axe.json`.

## Round 1

Astra identified overlap from the companion on small screens, a payment configuration message in buyer-facing UI, and a mismatch between the captured budget and checkout totals. It also found cramped English recognition fields, missing links between numbered photo labels and results, bright background content outside mobile modal viewport captures, repetitive seller thumbnails, weak error recovery, and dashboards that took too long to scan on mobile.

The next capture uses the same budget in the matched scene and checkout, a viewport capture for mobile dialogs and the six new catalog illustrations. The app gives the desktop companion its own gutter, uses a visible lower-sheet treatment on smaller screens, labels reservation before checkout, shows the reservation deadline and offers a way back to Studio. Review supports localized descriptions, multiline editing and numbered navigation. Thirty round-one screenshots also had zero automated axe violations.


## Round 2

The second judge used the three attached contact sheets and reported that the shopping flow was clearer. It flagged small controls and metadata, a loss of photographic immersion after upload, unclear substitution language, seller thumbnails on dark surfaces and weak hierarchy across transactional and admin screens. The 30 captured states had zero axe violations. The judge run that read image files through the shell exhausted its context. A fresh run with direct attachments returned the recorded scores. The owner then requested a ready-made asset and paused further judging until the replacement is chosen. The 10/10 target is still open.
