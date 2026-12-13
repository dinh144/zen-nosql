# zen · Fold

Fold is a single diagonal shape with a pinch where one plane bends into the next. It represents the small adjustment that turns an example desk into a set of your own. The silhouette is also the companion's body. Its eyes belong in the live companion and disappear from the wordmark, favicons and platform assets.

The options were put to the owner through Orca. The coordinator stopped and returned the choice to this worker. Fold was selected because its diagonal pinch stayed readable at 16 px, the original shape carried a directional gesture, and the silhouette accommodated eyes without losing its contour. Orbit was a close runner-up. Its opening narrowed at small sizes and under compression. Plumb read as a common drop, Tide lost its central dip, Tilt still needed a sharper diagonal, and Sprout read like a tilted heart. [Six original SVGs](brand/concepts/) · [Rendered options](brand/options/) · [Reference research](bot-research.md)

Terracotta `#b95847` is the mark colour on either theme. It has a 4.62:1 contrast ratio against white, 4.08:1 against the dark canvas and 3.59:1 against dark paper. Studio cobalt still indicates controls. The adjacent wordmark uses theme ink. Allow one quarter of the mark's box around it. The icon audit and browser and rendered shelf checks covered 16 and 32 px, black and white, reversed monochrome, and a developer-tool comparison.

## Assets

- [SVG mark](../public/brand/mark.svg) and [outlined wordmark lockup](../public/brand/lockup.svg).
- [Browser and install icons](../public/brand/) include the SVG favicon, PNGs at 16, 32, 180, 192 and 512 px, and a dedicated 512 px maskable file.
- [Android backgrounds and foregrounds](../public/brand/android/) use a 108-unit adaptive canvas. The foreground sits within the central safe region.
- [Extension icons](../public/brand/extension/) are transparent PNGs at 16, 32, 48 and 128 px.
- [Open Graph image](../app/opengraph-image.png) includes the Vietnamese title.

## Motion

The header interpolates the same original cubic Bézier contour with Motion. The companion uses [Open Bot Avatar 0.5.2](https://github.com/DominikScholz/open-bot-avatar) with its Canvas renderer and custom poses. It deforms a volume inferred from the same contour and gives gaze its own layer. The pointer trail uses a transform updated by an interruptible damped spring. Position updates stop when the spring settles, and the companion returns to its corner after twelve seconds without mouse activity. The system pointer, text caret and keyboard focus remain native. The companion is decorative, above the app but below native modal dialogs, and receives no pointer events. Fine-pointer-only rendering and a stationary corner pose cover coarse input and reduced motion respectively. The reduced-motion header retains one static outline.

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
| Loading | Label corrections retrieve product matches or a cart operation waits. | thinking-orbs working and Bloub orbit. A compact pulse differs from the reading sweep. |
| Cheer | A successful checkout return is verified against the buyer's paid order. | Bloub exclaim, Rive and Duolingo. A short bounce is reserved for purchase completion. |
| Shake | Photo, label, checkout or payment verification fails. | Bloub burst and Apple feedback. One recoil then the error stays readable. |
| Sleep | Empty result or empty cart. | Bloub sleep and bot-avatars. Narrow eye posture and low silhouette. |
| Transition hop | Enter Studio or open and close the cart. | Bloub comet and Duolingo. A single brief arrival gesture. |
| Theme flip | Switch light or dark. | Bloub settings swirl. One rotation marks the boundary between themes. |
| Language wink | Switch Vietnamese or English. | Bloub wink and character expressions in Rive. One eyelid visualises a small, deliberate change. |
| Inactivity park | Twelve seconds without pointer activity, leaving the page, or keyboard use. | Clippy and cursor-reactive experiences. Moves the decoration out of the way. |

The app animation sweep covered the photo board, label editor, purchase and order dialogs, sign-in, seller and admin views, empty results and failures. The product swap, dialog entry, direct slider feedback and branded status cues were accepted because they help show change or progress. Financial figures, report table rows, sign-in fields and validation text stay still. Dashboard pagination can change rows without moving controls. Awwwards pointer references inform the offset and parking posture. The Magic UI animated beam was considered for photo-to-card connections and rejected because it would add a second moving focal point across the grid.
