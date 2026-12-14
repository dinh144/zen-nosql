# zen · Studio

Direction G is the chosen Studio design. The room photograph fills the desktop viewport. A localized scrim keeps the title and numbered markers legible. Markers and items in the horizontal rail open the same comparison. The proposal floats beside the photo, and the rail and sticky total sit along its lower edge. Below 850px, the full-width photo leads into a bottom sheet with a horizontal rail, proposal and purchase bar. Give the purchase bar room for the bottom safe-area inset.

| CSS token | Dark | Light |
| --- | --- | --- |
| `--g-canvas` | `#171816` | `#e8e2d6` |
| `--g-surface` | `#21211e` | `#faf7ed` |
| `--g-glass` | `#21211ef0` | `#faf7edf0` |
| `--g-raised` | `#30302a` | `#eee8da` |
| `--g-ink` | `#fffaf0` | `#29261e` |
| `--g-muted` | `#cec8ba` | `#565044` |
| `--g-line` | `#686457` | `#8e816c` |
| `--g-rule` | `#ffffff24` | `#33270f25` |
| `--g-accent` | `#fbe58f` | `#363017` |
| `--g-on-accent` | `#27220e` | `#fff4cc` |
| `--g-selected` | `#393321` | `#f2e4b4` |
| `--g-focus` | `#fbe58f` | `#55420d` |

Use local Plus Jakarta Sans Variable with Vietnamese glyphs. Set the scene title at `clamp(51px, 6.3vw, 100px)` with weight 650, and use 11–16px labels with tabular VND figures. Set desktop edge spacing to `clamp(20px, 2.6vw, 48px)`, the proposal column to `clamp(310px, 25vw, 370px)` and the grid gap to 14px. Use 20px corners and 22px backdrop blur for floating surfaces, 12px corners for rail items and pill shapes for actions and segmented controls.

Show the before and after offers, the price difference and the proposed set total together. Keep the reference photo visible during a product swap. Provide explicit apply and undo actions, and keep the current payable total beside checkout. Use Base UI for the keyboard-operable budget slider and anchored comparison. Give icon controls accessible names, preserve focus when panels close and announce total changes. Crossfade the offer images over 240ms and swap immediately when reduced motion is requested.

See the [prototype notes](docs/dir-g.md), [judging notes](docs/ui-directions-judging.md) and [prototype CSS](https://github.com/dinh144/zen-nosql/blob/b3017f0/app/dir-g/dir-g.css).
