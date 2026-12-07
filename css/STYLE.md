# LoneMind Daylight: the style system for lonemind.ai

`css/lm.css` is the one shared stylesheet for lonemind.ai. Every new page starts from it, so new pages all look the same.

The reference look is the app.html makeover (register 1260). The system was taken from that page and extended in ticket 20261206-partner-lonemind-ai-sixways-stasdeq-style.

## Which pages use it

| Page | Stylesheets |
|---|---|
| index.html | lm.css + a short inline block |
| app.html | lm.css + css/app.css (the sudoku exhibit only) |
| sixways.html | lm.css + an inline block (the benches only) |
| stasdeq.html | lm.css + a short inline block |
| faq, pricing, school, mini, 404, free/ | not moved yet: still on css/site.css (+ daylight.css) |

## Starting a new page

1. Copy the shell from `stasdeq.html`: the head, the `hd hd-wide` header, `main`, the `.ft` footer, and the background script.
2. Link `css/lm.css?v=<date>`. Bump `?v=` whenever lm.css changes.
3. Put the page's own rules in an inline `<style>` or in one page file (as `css/app.css` does). Keep them short. If a rule would help a second page, move it into lm.css instead.
4. Add the page to the nav and the footer on every lm.css page. One exception: app.html keeps its own product nav (The app, Sudoku, Models, Status) and links the site pages from its footer instead.

## The parts (numbered as in lm.css)

1. **Tokens**: colour, type, radius and shadow in `:root`. To change the look, change it here.
   - `--scene` is the 3D background's ground colour. `js/bg-daylight.js` reads it.
2. **Base**: `.wrap`, `.skip`, `.panel`, links, headings.
3. **Header**: `.hd > .hd-in`, `.brand` (orb + `.word`), `.nav`, and `.nav .cta`, the one blue button.
   - Use `.hd-wide` when the nav has six or more links. It folds into the Menu button at 1180px instead of 860px.
   - `js/config.js` drives the `.nav-toggle`.
4. **Sections and text**:
   - `.head` is the top of a page: an `h1` plus a `.lede`.
   - `.sec` is a section. Sections are separated by hairlines.
   - `.two` is a two-column layout.
   - `.prose` is for running text.
   - `.folio` is the small mono line above an `h2`: a number and a name. It replaces the eyebrow.
5. **Status tags**: `.tag` (amber), `.tag.soft` (blue-grey), `.tag.ok` (green), `.tag.bad` (red).
   - Every product state and every research claim carries one: Alpha, Planned, Measured, Proven, Queued.
   - `.slip` is a status note: a tag plus one or two sentences.
6. **Actions**: `.btn`, `.btn.primary`, `.btn.big`, `.btns`, `.go`.
7. **Lists**:
   - `.rows`: hairline rows, each with a heading, text and an optional tag. Use this instead of a card grid.
   - `.ledger`: short label · dotted leader · value pairs.
8. **Tables**: `.tbl-wrap > table.tbl`.
   - Add `.stack` so rows become labelled blocks under 860px. Each `td` needs a `data-h` naming its column.
   - Row headings are `<th scope="row">`.
9. **Sources**: `.src`, the small mono line under a result that names where it came from. A result without one does not go on the page.
10. **Living background**: put `class="scene"` and `data-scene="home"` on the body.
    - Add `.bg-fallback`, `canvas#bg` and `.veil`, then load `js/bg-daylight.js` as a module.
    - It draws a still frame under reduced motion, and the gradient fallback shows when WebGL is missing.
11. **Footer**: `.ft`.
12. **Breakpoints**: 1240 (padding), 1180 (`.hd-wide` fold), 860 (phone layout).

## House rules the system carries

- Honest status: planned is labelled planned, alpha is labelled alpha, measured is not called proven.
- None of these: eyebrows over headlines, pill clusters, stat rows, decorative card grids, gradient text. A grid of panels is allowed only when each panel holds a working exhibit (the sixways toys) or one distinct item with its own facts (the app's model rows). A grid of icon-and-blurb cards is not, with one exception: app.html keeps the three-item feature aside of the reference look it was taken from, which wraps to a row of three below 1240px.
- Text stays readable over the background. Sections sit on an 82% ground over the scene.
- Pages hold no fake numbers and no borrowed proof. Every figure names its record.
