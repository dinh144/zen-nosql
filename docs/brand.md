# zen · Lightbulb

Studio uses Open Bot Avatar's ready-made Lightbulb, a recognizable workspace object that also signals photo analysis and finding alternatives. The owner superseded the drawn options with a ready-made requirement. Orca returned the final preset decision to the worker. Lightbulb ranked first for the desk theme, available states and the silhouette's legibility at favicon size. [Ready-made shortlist and live recordings](brand/ready/) · [Reference research](bot-research.md)

The original amber fill `#f8a01c` and upstream geometry are preserved. Small platform icons place the stock silhouette over Studio ink `#111525` for contrast. The animated lockup uses the same ink tile in both themes. Amber on ink measures 8.6:1. The tile against white measures 18.2:1. Keep at least a quarter of the mark's box clear around it.

## Assets

- [SVG mark](../public/brand/mark.svg) and [outlined wordmark lockup](../public/brand/lockup.svg).
- [Browser and install icons](../public/brand/) include the SVG favicon, PNGs at 16, 32, 180, 192 and 512 px, and a dedicated 512 px maskable file.
- [Android backgrounds and foregrounds](../public/brand/android/) use a 108-unit adaptive canvas. The foreground sits within the central safe region.
- [Extension icons](../public/brand/extension/) are transparent PNGs at 16, 32, 48 and 128 px.
- [Open Graph image](../app/opengraph-image.png) includes the Vietnamese title.

## Motion

The header applies Motion springs and breathing transforms to the preset's stock static SVG export, rasterized at 180 pixels on an ink tile. The companion uses [Open Bot Avatar 0.5.2](https://github.com/DominikScholz/open-bot-avatar) with its Canvas renderer and custom poses. It uses the preset's own volume, eye placement and gaze. The pointer trail uses a transform updated by an interruptible damped spring. Position updates stop when the spring settles, and the companion returns to its corner after twelve seconds without mouse activity. The system pointer, text caret and keyboard focus remain native. The companion is decorative, above the app but below native modal dialogs, and receives no pointer events. The companion lives in a dedicated desktop gutter so it cannot cover content, and is hidden on narrow or coarse-pointer views. Reduced motion parks it in the gutter as a static SVG. The reduced-motion header retains one static outline.

| State | Trigger in Studio | Reference and reason |
| --- | --- | --- |
| Breath, blink and look around | Uninterrupted idle. The companion blinks at natural intervals and shifts its eyes between holds. | Bloub idle, Open Bot Avatar and Notion AI. Small expressions do not compete with reading. |
| Curious lean | Point at a product card. | Bloub egg and Duolingo anticipation. Gives the posture a clear direction. |
| Short recoil | Point at a product pin. | Bloub alert and Clippy's little acknowledgments. A different crush pose distinguishes the pin from the card. |
| Inspection | Point at a photo label. | Bloub notify and Dia's context cue. Places attention back on the source. |
| Eager hover | Point at an ordinary button or the lockup. | Bloub play and Apple fluid feedback. Uses a short spring instead of a large jump. |
| Deliberate hover | Point at an in-app link. | Bloub hexagon. A tighter lean distinguishes links from other pressable controls. |
| Press and squash | Pointer down on a button or lockup. | Duolingo and Emil Kowalski. Immediate feedback starts before release. |
| Horizontal stretch | Drag budget or change it with the keyboard. | Bloub wide and Apple's direct manipulation. The posture tracks recomposition and rebounds on release. |
| Reading sweep | Claude processes an uploaded photo. | ChatGPT Voice, Gemini Live, Claude's spark and Bloub thinking. Repeating, visible reading direction while the photograph is still present. |
| Working | Label corrections retrieve product matches. | thinking-orbs working and Bloub orbit. A compact pulse differs from the reading sweep. |
| Done and happy | A successful checkout return is verified against the buyer's paid order. The header bounces while the companion uses the library's done and happy modes. | Bloub exclaim, Rive and Duolingo. A short bounce is reserved for purchase completion. |
| Waiting | A cart operation runs. | The library's waiting pose separates a network wait from reading Claude output. |
| Blocked | Sign-in fails and needs buyer input. | The library's blocked pose calls attention to the form error. |
| Shake | Photo, label, checkout or payment verification fails. | Bloub burst and Apple feedback. One recoil then the error stays readable. |
| Sleep | Empty result or empty cart. | Bloub sleep and bot-avatars. Narrow eye posture and low silhouette. |
| Transition hop | Enter Studio or open and close the cart. | Bloub comet and Duolingo. A single brief arrival gesture. |
| Theme flip | Switch light or dark. | Bloub settings swirl. One rotation marks the boundary between themes. |
| Language wink | Switch Vietnamese or English. | Bloub wink and character expressions in Rive. One eyelid visualises a small, deliberate change. |
| Inactivity park | Twelve seconds without pointer activity, leaving the page, or keyboard use. | Clippy and cursor-reactive experiences. Moves the decoration out of the way. |

The app animation sweep covered the photo board, label editor, purchase and order dialogs, sign-in, seller and admin views, empty results and failures. The product swap, dialog entry, direct slider feedback and branded status cues were accepted because they help show change or progress. Financial figures, report table rows, sign-in fields and validation text stay still. Dashboard pagination can change rows without moving controls. Awwwards pointer references inform the offset and parking posture. The Magic UI animated beam was considered for photo-to-card connections and rejected because it would add a second moving focal point across the grid.
