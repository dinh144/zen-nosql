# Custom avatar shortlist

Each original silhouette passed Open Bot Avatar's strict Generate/Import validator, with maximum eye enlargement and full gaze travel. Playwright recorded the actual 0.5.2 renderer. Each clip includes idle, pointer gaze, thinking, working, done and a radial body-morph preview. The 16 px marks in the stills use the unchanged candidate geometry. Compare the [research and brief](../bot-design-research.md).

| Concept | Topic fit and rationale | Colour | Evidence |
| --- | --- | --- | --- |
| Angle Lamp | A squat desk lamp has an identifiable base and diagonal neck. Its broad shade keeps the eye region clear. | Clay `#be553c`, 4.61:1 white / 4.55:1 black | [JSON](angle-lamp.json) · [PNG](angle-lamp.png) · [WebM](angle-lamp.webm) |
| Desk Display | A broad screen cues photo review. The stand provides a recognizable break in the silhouette at 16 px. | Juniper `#278274`, 4.63:1 / 4.53:1 | [JSON](desk-display.json) · [PNG](desk-display.png) · [WebM](desk-display.webm) |
| Viewfinder | The off-center framing hump reads as a camera. Broad edges and a quiet central face fit a photo assistant. | Ochre `#9c6b29`, 4.62:1 / 4.55:1 | [JSON](viewfinder.json) · [PNG](viewfinder.png) · [WebM](viewfinder.webm) |
| Keycap | A broad, beveled cap suggests keyboard control and squashes naturally. Its outline is clear at small sizes, though its subject depends on context. | Iris `#9a5eaa`, 4.61:1 / 4.56:1 | [JSON](keycap.json) · [PNG](keycap.png) · [WebM](keycap.webm) |
| Budget Slider | An off-center thumb and two rail ends identify the budget control. The thumb can stretch toward the direction of a drag. | Slate `#5176ae`, 4.61:1 / 4.55:1 | [JSON](budget-slider.json) · [PNG](budget-slider.png) · [WebM](budget-slider.webm) |

Contrast ratios use flat body colours against white and black. The production dark canvas is lighter than black, so use a black backing where needed for 4.5:1. Shape translation and the 3D renderer's highlights are visual layers around this flat mark. The options are research artifacts and are not connected to the running app.
