# zen · Studio

Direction G is the chosen Studio design. The room photograph fills the desktop viewport. A localized scrim keeps the title and numbered markers legible. Markers and items in the horizontal rail open the same comparison. The proposal floats beside the photo, and the rail and sticky total sit along its lower edge. At 900px and below, the full-width photo leads into a bottom sheet with a horizontal rail, proposal and purchase bar. Give the purchase bar room for the bottom safe-area inset.

## Direction G tokens and dark mode

Use the shadcn roles in `app/globals.css` for new controls. Tailwind v4 exposes them through `@theme inline`. For example, `bg-card` uses `--color-card`, which resolves to `--card`. The scene aliases read the same palette. “Direct role” means there is no separate scene alias. Light values come from `:root` and dark values from `:root.dark`.

| zen token | shadcn role | Tailwind variable | Light | Dark |
| --- | --- | --- | --- | --- |
| `--g-canvas` | `--background` | `--color-background` | `#e8e2d6` | `#171816` |
| `--g-surface` | `--card` | `--color-card` | `#faf7ed` | `#21211e` |
| `--g-glass` | `--glass` | `--color-glass` | `#faf7edf0` | `#21211ef0` |
| `--g-raised` | `--secondary` | `--color-secondary` | `#eee8da` | `#30302a` |
| `--g-ink` | `--foreground` | `--color-foreground` | `#29261e` | `#fffaf0` |
| `--g-muted` | `--muted-foreground` | `--color-muted-foreground` | `#565044` | `#cec8ba` |
| `--g-line` | `--input` | `--color-input` | `#8e816c` | `#686457` |
| `--g-rule` | `--border` | `--color-border` | `#33270f25` | `#ffffff24` |
| `--g-accent` | `--primary` | `--color-primary` | `#363017` | `#fbe58f` |
| `--g-on-accent` | `--primary-foreground` | `--color-primary-foreground` | `#fff4cc` | `#27220e` |
| `--g-selected` | `--selected` | `--color-selected` | `#f2e4b4` | `#393321` |
| `--g-focus` | `--ring` | `--color-ring` | `#55420d` | `#fbe58f` |
| Direct role | `--success` | `--color-success` | `#e2f0e8` | `#213b30` |
| Direct role | `--success-foreground` | `--color-success-foreground` | `#25543e` | `#bce7cf` |
| Direct role | `--destructive` | `--color-destructive` | `#842e28` | `#ffc1ba` |
| Direct role | `--destructive-subtle` | `--color-destructive-subtle` | `#f8e8e5` | `#462a29` |
| `--zen-brand` (root) | `--chart-5` | `--color-chart-5` | `#be553c` | `#be553c` |

The following roles inherit their values in both themes. Each has a matching Tailwind variable formed by inserting `color-` after the two leading hyphens.

- `--sidebar-ring` uses `--ring`.
- `--sidebar-border` uses `--border`.
- `--sidebar-accent-foreground` uses `--accent-foreground`.
- `--sidebar-accent` uses `--accent`.
- `--sidebar-primary-foreground` uses `--primary-foreground`.
- `--sidebar-primary`, `--chart-1` use `--primary`.
- `--sidebar-foreground`, `--accent-foreground`, `--secondary-foreground`, `--popover-foreground`, `--card-foreground` use `--foreground`.
- `--sidebar`, `--popover` use `--card`.
- `--chart-4` uses `--muted-foreground`.
- `--chart-3` uses `--destructive`.
- `--chart-2` uses `--success-foreground`.
- `--accent`, `--muted` use `--secondary`.

In `app/studio-g.css`, `--zen-muted` means muted **text** (`--g-muted`). Both `--zen-accent` and the local `--zen-brand` mean the primary **action** (`--g-accent`). The shadcn roles `--muted` and `--accent` are backgrounds. The Studio thumbnail surface `--studio-thumbnail` uses `#ede8dc` in light mode and `--g-raised` in dark mode.

### Shared measurements

These values apply in both themes.

| Role | Tailwind theme variables and values |
| --- | --- |
| Type | `--font-sans` and `--font-heading` use Plus Jakarta Sans Variable with a sans-serif fallback. `--font-serif` uses Lora Variable, Georgia, serif. |
| Spacing | `--spacing` is 4px. `--spacing-edge` reads `--g-edge` from `app/dir-g.css`, normally `clamp(16px, 2.6vw, 48px)` and 14px at 850px and below. |
| Corners | `--radius-sm` 6px, `--radius-md` 10px, `--radius-lg` via `--radius` 12px, `--radius-xl` 16px, `--radius-2xl` 20px, `--radius-3xl` 24px, `--radius-4xl` 32px. |
| Elevation | `--shadow-panel` is `0 12px 36px #140f0a32`. `--shadow-marker` is `0 3px 16px #15100766`. `--shadow-halo` is `0 0 0 6px #16100bc2`. |

### Theme selection and first paint

`app/layout.tsx` mounts `ZenTheme` from `app/theme.tsx`. With no saved preference, next-themes follows the system. The top-bar toggle saves the choice under `zen-theme`. An explicit `?theme=light` or `?theme=dark` overrides the preference for that URL.

The next-themes startup script sets the class and `data-theme` on the document root before hydration to avoid a flash of the wrong palette. Tailwind’s `dark:` variant matches `.dark` and its descendants. The existing scene selectors use `data-theme`. Keep both attributes on the same provider. The root’s `suppressHydrationWarning` accommodates the early attribute update.

## Studio scene

Keep the photograph, scrim, crop, numbered markers and their responsive positioning in custom CSS in `app/studio-g.css` and `app/dir-g.css`. Preserve the 900px layout boundary and the two-tone marker focus ring over the photograph.

Use local Plus Jakarta Sans Variable with Vietnamese glyphs. Follow the responsive scene title rules in `app/studio-g.css` and use 11–16px labels with tabular VND figures. Set desktop edge spacing to `clamp(16px, 2.6vw, 48px)`, the proposal column to `clamp(310px, 26vw, 380px)` and the grid gap to 14px. Use 20px corners and 22px backdrop blur for floating surfaces, 12px corners for rail items and pill shapes for actions and segmented controls.

Show the before and after offers, the price difference and the proposed set total together. Keep the reference photo visible during a product swap. Provide explicit apply and undo actions, and keep the current payable total beside checkout. Use Base UI for the keyboard-operable budget slider and anchored comparison. Give icon controls accessible names, preserve focus when panels close and announce total changes. Crossfade the offer images over 240ms and swap immediately when reduced motion is requested.

See the [prototype notes](docs/dir-g.md), [judging notes](docs/ui-directions-judging.md) and [prototype CSS](https://github.com/dinh144/zen-nosql/blob/b3017f0/app/dir-g/dir-g.css).
