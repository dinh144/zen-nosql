# Living marks and assistant avatars

Research checked on 13 December 2026 for zen Studio. The design target is a one-colour identifier readable in a 16 px tab, with a companion that makes the state of the photo-to-set workflow visible. The owner chooses the silhouette and colour from the [option boards](brand/options/README.md).

## Findings

1. Give the companion a consistent body and let the gaze move first. A blink or a glance signals attention without pulling the viewer away from prices, photo labels, or keyboard focus. Open Bot Avatar and gb-avatars demonstrate this with custom silhouettes and independent eye pose.
2. Distinguish the work by rhythm. Slow breathing, a directional reading sweep, a sustained slider lean, a quick completion rebound, and a long sleeping pause convey different actions without relying on colour. Voice Mode, thinking-orbs, Rive mascots, and Bloub make this separation visible.
3. Separate the recognisable silhouette from the rendering surface. Use the same original path for SVG, small platform icons, and the companion. Run springs only where interaction demands them and use the renderer's static mode when motion is reduced.

## Renderer shortlist

The ranking weights original silhouette and custom poses, desktop gaze, accessibility and React integration first, then recency and package size. Sizes are npm's published unpacked sizes for the packages checked. Actual client transfer requires a build measurement.

| Rank | Candidate and date | States, motion and materials | Integration, reuse and limits |
| --- | --- | --- | --- |
| 1 | [Open Bot Avatar](https://github.com/DominikScholz/open-bot-avatar), 0.5.2 released 26 Nov 2026 | Idle, thinking, working, waiting, blocked and done. Custom pose functions, happy mood, blink, wandering or pointed gaze, inferred volume. Flat Canvas and CSS 3D scene. Optional fluffy and glass are WebGL2 materials. Static SVG. | MIT, zero dependencies, 1.30 MB unpacked. Validated SVG-path and eye-position contract. Mount in a Next client component, destroy on cleanup, render static on the server. Custom poses and material API are experimental, so pin the tested version. Its pointer option turns the face. A separate transform spring would move the companion through space. All six option boards were rendered with the actual library. |
| 2 | [gb-avatars](https://github.com/TysikGG/gb-avatars), updated 9 Nov 2026, independently found in GitHub search | SVG-based volume, real-time eye tracking and physics. | MIT, repo 870 KB, no pinned npm artifact measured. React component is a closer runtime fit than a Vue port. Verify custom shape and status control before choosing it for production. |
| 3 | [bot-avatars](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/bot-avatars), 0.2.2 checked after 2 Oct 2026 publication | Canvas React character, blink and glances, squash, hop and flip, plastic and fur. Package README documents idle, working and sleeping and approaching-pointer gaze. | MIT, no runtime dependencies, 381 KB unpacked. The paid Studio unlocks deeper tuning and commercial export terms for its presets. The public README shows sleeping, pointer following and jump props, so a blanket claim that these APIs require Pro is unsupported. Native ports are relevant for later Android work. Verify custom path and paid Studio boundaries against the exact package and license. [Studio terms](https://github.com/Jakubantalik/Libraries.dev#readme) |
| 4 | [Pingu Avatar](https://github.com/gabspicuglia/pingu-avatar), updated 2 Nov 2026, independently found in GitHub search | React chat avatar and customisation studio with PNG, SVG and animated exports. | MIT, repo 5.85 MB, client payload unmeasured. Good reference for sharing and exports. Scope and controls are built around its character, so the brand-path contract needs more work. |
| 5 | [Bloub](https://github.com/jeremy-prt/bloub), source checked 17 Aug 2026 commit, and [therealtimex/bloub-ai-logo](https://github.com/therealtimex/bloub-ai-logo), updated 20 Aug 2026 | Source-controlled stage sequence, custom poses, eye fit, reduced motion and interruptible pointer look. SVG with a normalized radial contour, easing and per-state timing. | MIT code, Vue 3 upstream. The license covers repository code. The x.ai visual identity remains reference material. Use the idea of state transitions from the visible pose. |
| 6 | [thinking-orbs](https://github.com/Jakubantalik/thinking-orbs), updated 16 Aug 2026 | Working orbits, search scan, solving reset, listening wave, connecting lines, weaving, composing, breathing and shaping. Two separately tuned Canvas sizes at 20 px and 64 px. | MIT. Useful as a motion reference for reading and loading. Its dotted artwork and absence of a face make it a poor brand master. |
| 7 | [Captain Avatar](https://github.com/chatwoot/captain-avatar), npm updated 3 Nov 2026, independently found in npm search | WebGL2 character with an LED-matrix face expressing task state. | MIT, 117 KB unpacked, no runtime dependencies. Standalone TypeScript can mount in React, but WebGL and the fixed themed geometry add cost for this use. |
| 8 | [Luce Bot Avatar](https://www.npmjs.com/package/@luce-ui/bot-avatar), npm updated 11 Dec 2026, independently found in npm search | 3D primitives that sway, think, listen and speak. | MIT, 213 KB unpacked. Expo and React Native are a fit if the project later needs a native companion. The web brief needs an original SVG silhouette and browser pointer behaviour. |
| 9 | [Bloub React demo](https://bloub-react.shunquan.wang) and [npm Bloub port](https://www.npmjs.com/package/@norbert_bodziony/bloub), npm updated 21 Nov 2026 | Ports of the same character family. React demo exposes a timeline. npm package is zero-dependency and MIT, 3.31 MB unpacked. | The timeline is helpful for authoring, but available React code and a newer publish date do not give zen an original shape by themselves. |
| 10 | [Wix AI Assistant Avatar](https://www.npmjs.com/package/@wix/ai-assistant-avatar), npm updated 1 Dec 2026, independently found in npm search | React avatar using Wix's Aria package for gaze and transitions. | Both packages declare `UNLICENSED`. Observe the interaction pattern without importing them. |

## Bloub source timings

The default editor runs this order cyclically. Time values below are hold / entrance seconds. All entrances blend from the currently sampled pose with ease-out quint. The inner movement uses state-specific curves. These timings describe Bloub and inform the vocabulary. zen can use a spring and actual app events so that reading and dragging last as long as the operation. [Default cycle](https://github.com/jeremy-prt/bloub/blob/main/src/bot/cycles.ts) · [State definitions](https://github.com/jeremy-prt/bloub/blob/main/src/bot/states.ts) · [Engine](https://github.com/jeremy-prt/bloub/blob/main/src/bot/engine.ts)

| # | Bloub state | Hold / enter | Candidate zen trigger |
| --- | --- | --- | --- |
| 1 | Idle | 2.4 / 0.45 | Ambient breath and occasional blink |
| 2 | Thinking | 2.6 / 0.40 | Photo reading with a gaze sweep and narrowing posture |
| 3 | Wink | 1.6 / 0.30 | Language switch |
| 4 | Wide | 1.8 / 0.55 | Budget drag moves the body and gaze horizontally |
| 5 | Alert | 2.4 / 0.45 | A label or pin catches the gaze. Source uses cubic ease-in-out on the travel |
| 6 | Notify | 2.2 / 0.50 | An actionable result arrives |
| 7 | Exclaim | 2.0 / 0.45 | Confirmed purchase rebound |
| 8 | Sleep | 2.4 / 0.50 | Empty cart or sustained inactivity |
| 9 | Egg | 1.8 / 0.40 | Upright curiosity on a new product |
| 10 | Hexagon | 1.6 / 0.40 | A more deliberate settled posture on a link |
| 11 | Play | 2.0 / 0.50 | Button press and release |
| 12 | Orbit | 3.4 / 0.60 | Distinguish loading from reading. Source uses cubic ramps around the orbit |
| 13 | Burst | 2.6 / 0.40 | Brief defensive recoil on error. Source uses quintic easing on collapse and regrowth |
| 14 | Comet | 2.4 / 0.45 | Return transition hop. Source uses quintic collapse and regrowth with a trail |

The 1.3 s `swirl` state, with a 0.30 s entrance, only introduces the reference's settings. A theme switch is a comparable moment in zen. The companion should always retain its own recognisable contour.

## Shipped assistants and visual references

Dates are source publication dates where available. Proprietary products are references for behaviour. Public sources generally do not publish spring constants, frame timings or permits to reuse their marks. Where a state was not observable, it is labelled as such.

| Reference | Observed states and technique | Borrow for zen |
| --- | --- | --- |
| [Claude Design](https://www.anthropic.com/news/claude-design-anthropic-labs), 17 Apr 2026, and [Claude](https://www.anthropic.com/claude) | The radial spark stays legible in branded compositions. Public pages do not document the animation curve or the implementation of the in-product thinking indicator. | Use a small, calm visual cue beside explicit reading status. |
| [Raycast AI](https://www.raycast.com/core-features/ai), page checked 13 Dec 2026 | Assistant actions, queries and chats use a compact treatment inside a command interface. Public product page does not expose a character state machine. | Whenever data or keyboard action is primary, show restraint and preserve instant focus. |
| [Dia](https://www.diabrowser.com/), page checked 13 Dec 2026 | Contextual chat and skills live next to the browser content. No published avatar animation spec. | Keep the reference photo in view during analysis and update the status in place. |
| [Copilot Appearance](https://www.microsoft.com/en-us/microsoft-copilot/copilot-appearance), public preview reported in 2025 | An opted-in character with voice-linked expressions. Runtime and timing unverified. | Make listening and responding different postures and keep the effect decorative. |
| [Notion 3.0 Agents](https://www.notion.com/releases/2025-09-18), 18 Sep 2025 | A simple face anchors agents, personification and work status. No published easing spec. | Eye shape can distinguish a result or a rest without making separate icons. |
| [Perplexity Comet](https://www.perplexity.ai/hub/blog/introducing-comet), 9 Jul 2025 announcement | Browser assistant surfaces reasoning beside the page. No documented character motion vocabulary. | Keep progress attached to the content it concerns. |
| [Grok Companions](https://grok.com/companions), introduced in 2025 | Full character personalities and conversational expressions are a different scale from the Grok bot badge. The public URL presented a challenge in this session, so exact states and timing are unverified. | Separate the assistant's identity from the expressive layer. |
| [ChatGPT Voice](https://help.openai.com/en/articles/8400625-voice-mode-faq), page checked 13 Dec 2026 | The separate blue-orb mode visualises connecting, listening and responding. Voice-linked rhythm provides anticipation and feedback. No renderer details are published. | Slow cycles for wait, responsive deformation during a live gesture, spring release on completion. |
| [Gemini Live](https://gemini.google/overview/gemini-live/), introduced Aug 2024 | The spark identifies the product. Live voice uses a soft wave or glow to signal listening and speech. Brand geometry and the listening treatment serve different scales. | Use a simple silhouette for identity and apply directional motion to the companion while it reads. |
| [Apple Intelligence](https://www.apple.com/newsroom/2024/10/apple-intelligence-is-available-today-on-iphone-ipad-and-mac/), 28 Oct 2024 | Siri's edge glow appears on activation or conversation, keeping the interface in view. No published timing constants for the effect. | Favour a secondary status cue over a full overlay. Use an interruptible spring for direct manipulation. |
| [Arc Max](https://arc.net/max), originally Oct 2023, current URL redirects | Inserted AI actions into browsing. The original page is no longer available at this URL. | Tie feedback to the action, then clear it. |
| [Duolingo motion](https://design.duolingo.com/illustration/animation), page checked 13 Dec 2026 | Character anticipation, squash/stretch, blink, and payoff communicate outcome. Rive's runtime exposes inputs and layered states while the illustrations remain owned. | Amplitude should follow importance. A verified order can have more energy than hovering a product. |
| [Reintroduced Clippy](https://www.microsoft.com/en-us/microsoft-365/blog/2021/07/15/meet-the-new-microsoft-office-emoji/), 15 Jul 2021, following Office 97 | The original helper used glance, idle, gesture, attention and dismiss animations. Its interruption drew attention away from work. | Park after inactivity. Keep the companion silent, unfocusable and out of the hit-test tree. |
| [Dogstudio](https://www.awwwards.com/sites/dogstudio), Awwwards archive | A 3D dog and pointer-reactive camera and scene effects form the hero. This is a character and pointer reference, not a verified trailing cursor implementation. | Give the user agency and leave functional surfaces stable. |
| [Pointer Pointer](https://pointerpointer.com/), 2012 | The pointer stays native; a response is aligned to the resting mouse location. | Position the companion with the pointer and leave an offset so it never obscures the target. |
| [Vercel brand](https://vercel.com/geist/brands) and [Grok bot recreation](https://bloub.vercel.app) | A geometric single silhouette holds in monochrome. Bloub keeps the same animated identifier through a broad sequence. | Test recognition before adding facial detail. Keep eyes out of favicons and platform marks. |

## Rendering tools

| Tool | Where it fits |
| --- | --- |
| [Rive runtimes](https://rive.app/docs/runtimes/state-machines) | Runtime is MIT. State-machine layers, triggers and continuous numeric inputs fit a designer-authored character. A `.riv` art pipeline and Canvas/WASM runtime add work for one original path. |
| [Lottie Web](https://github.com/airbnb/lottie-web) / [dotLottie](https://dotlottie.io/) | MIT players can ship layered authored timelines. Exported keyframes work for a fixed sequence. Pointer-dependent pose switching needs an extra controller. Asset licenses are separate. |
| [Motion SVG path morphing](https://motion.dev/tutorials/react-path-morphing) / [Flubber](https://github.com/veltman/flubber) | Both are MIT. Motion is already in zen. Spring-driven transforms and matched SVG commands cover the header path. Flubber resamples unrelated outlines, which adds work the original matched paths can avoid. |
| [Three.js](https://github.com/mrdoob/three.js) / [React Three Fiber](https://github.com/pmndrs/react-three-fiber) / [Spline](https://spline.design/) | Three and R3F are MIT. Spline is a hosted authoring tool with its own terms. Interactive scenes offer rich materials, but a separate Canvas/WebGL pipeline costs more than an inline logo. |
| [CSS and Web Animations](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API) / [Canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API) | Browser primitives. Transform-based following keeps the animation outside normal document layout. SVG remains ideal for stills and monochrome. A Canvas avatar can stay optional and small. |
| [Magic UI Animated Beam](https://magicui.design/docs/components/animated-beam) | A connection cue can explain which nodes changed. Product recomposition already has a stronger paired signal in the photo labels and offers, so a decorative beam would add a competing focal point. |

Search routes included general web, GitHub repository queries for animated SVG avatars and eye tracking, npm package metadata, Awwwards interaction listings, FWA and CSS Design Awards. X public search returned only a generic shell. Dribbble returned a challenge response and Behance and Product Hunt returned access restrictions. Those channels supplied no independently verified candidates. Rankings use source and package evidence. Open Bot Avatar won on its path contract, gaze, static renderer and permissive license. gb-avatars, Pingu Avatar, Captain Avatar and Luce were found independently and helped test that choice against SVG, React, Canvas/WebGL and native alternatives.
