# Zen Studio UI directions

**Choose G (33/40), with F second (32/40).** On a 390 px phone, G lets a shopper see the 4.000.000 ₫ limit, compare the proposed 3.180.000 ₫ with the current 3.720.000 ₫ and decide whether to apply the change before opening the cart. F shows exactly what the shopper gives up for that saving, but the offer is out of sight on entry.

## Ranked recommendation

1. **G — Make the swap explicit.** Replace the default single-lamp preview with a compact pair showing Nấm at 790.000 ₫ → Trắng at 250.000 ₫. Keep it within the current proposal height. After applying, the shopper should still see what changed without touching “Trước” or relying on the unchanged room photo.
2. **F — Surface the proposal earlier.** Move the illustrated comparison directly below the mobile budget control, ahead of the four product rows. Keep both lamps visible together and make the saving discoverable before the shopper heads to the cart.

## Scores

Each axis carries 10 points, following [rounds 13–14](judging.md#assistant-demo-judging). Design covers typography, hierarchy and both themes. Usability follows the phone journey from budget to cart. Creativity rewards distinctive ways to shop the room. Content covers Vietnamese wording, price changes and verifiable product details.

| Direction | Design | Usability | Creativity | Content | Total / 40 |
| --- | ---: | ---: | ---: | ---: | ---: |
| G | 9 | 8 | 9 | 7 | **33** |
| F | 9 | 7 | 8 | 8 | **32** |
| B | 8 | 7 | 6 | 7 | **28** |
| E | 7 | 7 | 6 | 7 | **27** |
| D | 7 | 6 | 6 | 7 | **26** |
| C | 7 | 4 | 6 | 4 | **21** |
| A | 6 | 4 | 5 | 5 | **20** |

I scored the seven contact sheets before reading implementation notes. Each shows Studio, the applied change and catalogue at 1440 px in both themes and 390 px in light mode. Filenames below are relative to each letter under `/tmp/zen-ui-directions/`. The captures vary in height and scroll position. Findings describe the visible states only. I did not test taps, animation or checkout.

Costs are separate from scores. Figures give cold JavaScript in KiB for Studio and catalogue, in that order. D and E report transfer sizes. F and G report compressed bodies. Compare each with its stated B baseline. A and C share [prototype notes](ui-world-research.md#prototype-directions) and have only small library probes.

## G

**Strongest**

- `390-light-studio.png` — The selected orange lamp, proposed white lamp, −540.000 ₫ and both totals fit above or in the cart bar. “Áp dụng” and “Xem giỏ hàng” have visibly separate jobs.
- `1440-dark-studio.png` — Gold links marker 1 to the selected lamp against charcoal panels. The composition leaves the middle of the desk open and the bright Vietnamese title legible over the shaded wall.
- `390-light-after-apply.png` — The selected tile changes to Trắng, the badge reads “Đã áp dụng” and the cart reaches exactly 3.180.000 ₫. “Hoàn tác” stays where the decision happened.

**Weakest**

- `1440-light-after-apply.png` — “Sau” shows Trắng while the room still shows the orange lamp. Without a sample-photo label, the largest image contradicts the order.
- `390-light-after-apply.png` — Both the selected tile and proposal now show Trắng. The original 790.000 ₫ price disappears behind “Trước”, leaving the saving harder to audit.
- `390-light-studio.png` — “4 món” promises four items, but only two prices and part of the headphones are visible. Checking the sum requires exploring the sideways list.

**Adoption cost** — `dir-g.md` reports 247.8 / 189.6 KiB, +20.7 KiB / +7 bytes over B in the same build. No new package dependencies.

## F

**Strongest**

- `390-light-after-apply.png` — Two distinct silhouettes, an arrow, full prices and the saving explain the swap even to someone who has forgotten what “Nấm” means.
- `1440-light-studio.png` — The large serif “Phối góc làm việc” gives the accents room. The photograph runs to the edge and the order panel overlaps just enough to connect products to the room.
- `1440-dark-catalogue.png` — The blue answer panel gives the price range priority. The three cited lamps appear in the same order below, with images large enough to compare shapes.

**Weakest**

- `390-light-studio.png` — Only two complete product rows fit before the vivid cart bar. A shopper can go straight to the more expensive set without seeing the offer.
- `1440-dark-studio.png` — The pale purchase strip dominates the bottom edge. The budget cap is visible just above it, but the adjustment control is hard to find in this frame.
- `390-light-after-apply.png` — The saving gets large blue type while “Tổng mới 3.180.000 ₫” is tiny. The shopper has to look down to the cart to read the resulting total comfortably.

**Adoption cost** — `dir-f.md` reports 224.7 / 189.0 KiB, +2.6 / +0.3 KiB against B at `815dc1e`. No new package dependencies.

## B

**Strongest**

- `dir-b-studio-390-light.png` — A clear “Ngân sách tối đa” and visible range distinguish the 4.000.000 ₫ limit from the 3.720.000 ₫ cart. The green button sits beside the payable amount.
- `dir-b-after-apply-390-light.png` — The two price boxes remain in place after the swap. The signed amounts below show exactly what switching back or choosing Tia would cost.
- `dir-b-studio-1440-dark.png` — The deep green surfaces complement the landscape. Pale buttons and an amber pending badge distinguish action from status without bleaching the desk.

**Weakest**

- `dir-b-studio-390-light.png` — The visible list reaches the keyboard before the shopper sees any hint of a cheaper lamp.
- `dir-b-after-apply-1440-light.png` — The comparison names both lamps but gives neither a picture inside the proposal. The larger pictures below now show Nấm and Tia, a different pair.
- `dir-b-catalogue-390-light.png` — “Người bán U12” and “Người bán U3” look like test records. In small type alongside G8 and G4, they provide little help choosing a shop.

**Adoption cost** — `dir-b.md` retains Base UI and scoped CSS with no new assistant kit. The E build measured B at 224.4 / 190.0 KiB. Personal photo editing still uses the main Studio.

## E

**Strongest**

- `390-light-studio.png` — The outlined slider thumb, strong green track and full VND endpoints make the budget look adjustable. The numerals remain clear against white.
- `390-light-after-apply.png` — Trắng at 250.000 ₫ leads the list. The highlighted proposal keeps both prices, “Đã áp dụng” and a generously sized undo button together.
- `1440-dark-studio.png` — Bright teal makes the selected comparison border, “Áp dụng” and the cart easy to locate against the dark grey panels.

**Weakest**

- `390-light-studio.png` — The cart is ready to open at 3.720.000 ₫ while the potential 540.000 ₫ saving is outside the frame.
- `1440-light-studio.png` — Mint fills the active row, the suggestion and the navigation tab. The repeated rectangular panels give the page the generic look of a settings screen.
- `390-light-catalogue.png` — “Đèn bàn” is almost invisible in its grey field. The required marker beside “Câu hỏi” invites input even though the explanatory copy describes a sample answer.

**Adoption cost** — `dir-e.md` reports 235.2 / 214.5 KiB, +10.8 / +24.5 KiB over B in the same build. Adds Mantine core and hooks 9.9.1, a scoped provider and component styles.

## D

**Strongest**

- `1440-light-studio.png` — A rule separates the two offers from the saving and apply button, making the outcome easy to scan from left to right.
- `1440-dark-after-apply.png` — The pale applied badge stands out against the dark comparison. The subdued undo control leaves the cart as the obvious next step.
- `390-light-catalogue.png` — Clear Vietnamese section headings separate the question from the answer. The source codes repeat on the product cards with prices and stock.

**Weakest**

- `390-light-studio.png` — The cart bar cuts across the proposal heading in this capture. The price boxes appear below it without a readable introduction.
- `390-light-after-apply.png` — The floating confirmation covers comparison prices while repeating the undo action already available above.
- `1440-light-after-apply.png` — A large orange lamp remains beside a tiny white thumbnail. The text-only proposal leaves the shopper to match the two shapes across the page.

**Adoption cost** — `dir-d.md` reports 247.4 / 204.6 KiB, +20.0 KiB for Studio over the same-build B. Adds shadcn source components, Tailwind 4 and its PostCSS plugin, class-variance-authority, clsx and tailwind-merge.

## C

**Strongest**

- `1440-light-studio.png` — The warm paper, square photograph and Vietnamese serif title give the desk a coherent interiors-magazine feel. The accent marks in “Phối” remain distinct.
- `1440-dark-studio.png` — The sage label on the monitor and highlighted Mộc row share a color. The filled lamp pin still stands apart from the active shelf.
- `390-light-catalogue.png` — Finish, seller and price stay on one row per item. Right-aligned amounts make all four prices easy to scan vertically.

**Weakest**

- `390-light-studio.png` — “Ngân sách” has a slider but no visible numeric limit. The shopper must add 280.000 ₫ to 3.720.000 ₫ to recover the cap.
- `390-light-after-apply.png` — “Đã áp dụng thay đổi” omits the previous shelf and price. The 200.000 ₫ saving is apparent only by comparing frames.
- `1440-dark-catalogue.png` — Long rows separate names from prices by nearly the entire page width, with no visible route to buy the set.

**Adoption cost** — Existing Base UI and bespoke CSS, no new UI runtime. The Base UI probe measured 163 KiB. Full route sizes are unavailable. Checkout still needs integration.

## A

**Strongest**

- `1440-light-studio.png` — Named photo labels remove guesswork. The blue “2 Kệ màn hình” marker matches the highlighted Mộc tile in the compact grid.
- `390-light-studio.png` — The cap, remainder and current total appear together. A filled pin beside Nấm explains which item stays put.
- `1440-dark-after-apply.png` — The lighter shelf thumbnail is clear against navy. The updated 3.520.000 ₫ total and adjacent 480.000 ₫ remainder reconcile with the limit.

**Weakest**

- `390-light-catalogue.png` — Tight spacing crowds the Vietnamese headline and strands “bạn” on its own line. The stacked bordered boxes feel dated next to the room photography.
- `390-light-after-apply.png` — The strongest button still says “Xem món thay thế”. The short confirmation gives no Mộc → Nếp comparison or saving.
- `1440-light-catalogue.png` — Search and four results occupy only the upper part of the page. There is no visible cart action or way to carry the Studio total forward.

**Adoption cost** — Astryx core and neutral theme 0.7.23. The Astryx probe measured 298 KiB, +135 KiB over the Base UI probe. Full route sizes are unavailable. Checkout still needs integration.
