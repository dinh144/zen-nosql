# zen · Angle Lamp

The owner selected Angle Lamp in clay `#be553c`. Its broad shade, diagonal neck and desk base identify the workspace at favicon size. The original geometry passed the strict Open Bot Avatar validator with 14.6 units of eye clearance and full gaze travel. The [five candidates](brand/custom/) and [research brief](brand/bot-design-research.md) record the decision. [Lightbulb](brand/ready/open-bot-avatar-lightbulb.webm) remains in the reference archive.

Use the original silhouette for marks and icons and the face for the animated companion. Clay measures 4.61:1 on white and 4.55:1 on black. Small platform icons use the black backing. Preserve a quarter of the mark's box as clear space.

## Assets

- [SVG mark](../public/brand/mark.svg) and [outlined wordmark lockup](../public/brand/lockup.svg).
- [Browser and install icons](../public/brand/) include the SVG favicon, PNGs at 16, 32, 180, 192 and 512 px, and a dedicated 512 px maskable file.
- [Android backgrounds and foregrounds](../public/brand/android/) use a 108-unit adaptive canvas. The foreground sits within the central safe region.
- [Extension icons](../public/brand/extension/) are transparent PNGs at 16, 32, 48 and 128 px.
- [Open Graph image](../app/opengraph-image.png) includes the Vietnamese title.

## Motion

The header applies Motion springs to the original mark. [Open Bot Avatar 0.5.2](https://github.com/DominikScholz/open-bot-avatar) draws the original companion, blink and gaze in Canvas. Desktop shop views let it trail the pointer in a reserved rail. Reports and touch layouts park a smaller version in their bottom corner, looking toward the last press. A native modal has reserved space at the bottom for the same decorative companion. The system pointer, caret and keyboard focus remain native. Reduced motion uses a stationary logo and an unanimated pose.

Transient body shapes use radial contours inspired by [Bloub's engine](https://github.com/jeremy-prt/bloub/blob/main/src/bot/engine.ts). Sixty-four rays sample the original silhouette during setup. An interruption starts from the last visible shape, with a quintic ease-out into and out of each state. An SVG layer shares the gaze during the transition and fades back to the original Canvas renderer. The SVG returns to the exact Angle Lamp path afterward. The motion writes only transforms, path data and opacity during animation frames. The cross-fade bridges two renderers, so the eyes can differ slightly at the handoff.

| State | Trigger in Studio | Reference and reason |
| --- | --- | --- |
| Breath, blink and look around | Uninterrupted idle. The companion blinks at natural intervals and shifts its eyes between holds. | Bloub idle, Open Bot Avatar and Notion AI. Small expressions do not compete with reading. |
| Curious lean | Point at a product card. | Egg body morph and Duolingo anticipation. Gives the posture a clear direction. |
| Short recoil | Point at a product pin. | Bloub alert and Clippy's little acknowledgments. A different crush pose distinguishes the pin from the card. |
| Inspection | Point at a photo label. | Bloub notify and Dia's context cue. Places attention back on the source. |
| Eager hover | Point at an ordinary button or the lockup. | Bloub play and Apple fluid feedback. Uses a short spring instead of a large jump. |
| Deliberate hover | Point at an in-app link. | Hexagon body morph. A tighter lean distinguishes links from other pressable controls. |
| Press and squash | Pointer down on a button or lockup. | Duolingo and Emil Kowalski. Immediate feedback starts before release. |
| Horizontal stretch | Drag budget or change it with the keyboard. | Bloub wide and Apple's direct manipulation. The posture tracks recomposition and rebounds on release. |
| Reading sweep | Claude processes an uploaded photo. | ChatGPT Voice, Gemini Live, Claude's spark and Bloub thinking. Repeating, visible reading direction while the photograph is still present. |
| Working | Label corrections retrieve product matches. | Orbit body morph and thinking-orbs working. A compact pulse differs from the reading sweep. |
| Done and happy | A successful checkout return is verified against the buyer's paid order. The header bounces while the companion uses the library's done and happy modes. | Bloub exclaim, Rive and Duolingo. A short bounce is reserved for purchase completion. |
| Waiting | A cart operation runs. | The library's waiting pose separates a network wait from reading Claude output. |
| Blocked | Sign-in fails and needs buyer input. | The library's blocked pose calls attention to the form error. |
| Shake | Photo, label, checkout or payment verification fails. | Burst body morph and Apple feedback. One recoil then the error stays readable. |
| Sleep | Empty result or empty cart. | Bloub sleep and bot-avatars. Narrow eye posture and low silhouette. |
| Transition hop | Enter Studio or open and close the cart. | Comet body morph and Duolingo. A single brief arrival gesture. |
| Theme flip | Switch light or dark. | Swirl body morph. One rotation marks the boundary between themes. |
| Language wink | Switch Vietnamese or English. | Bloub wink and character expressions in Rive. One eyelid visualises a small, deliberate change. |
| Inactivity park | Twelve seconds without pointer activity, leaving the page, or keyboard use. | Clippy and cursor-reactive experiences. Moves the decoration out of the way. |

The app animation sweep covered the photo board, label editor, purchase and order dialogs, sign-in, seller and admin views, empty results and failures. The product swap, dialog entry, direct slider feedback and branded status cues were accepted because they help show change or progress. Financial figures, report table rows, sign-in fields and validation text stay still. Dashboard pagination can change rows without moving controls. Awwwards pointer references inform the offset and parking posture. The Magic UI animated beam was considered for photo-to-card connections and rejected because it would add a second moving focal point across the grid.
