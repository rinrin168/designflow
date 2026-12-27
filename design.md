# DesignFlow design system

Direction: **Spec overlay**, chosen by the founder on 26 December 2026. The interface was redesigned on 27 December 2026 from current references on Mobbin. See References.

This file is the single source of truth for the website. Every page, component, asset and animation follows it. If something here is wrong, change this file first and the site second.

---

## 1. Brand and thesis

**Name:** DesignFlow. One word, capital D and F. Set in type as a wordmark. There is no logo.

**Positioning:** DesignFlow turns a website screenshot into a structured UX review, with evidence for every finding.

**Category:** Developer tool / SaaS.

**The one thing to remember:** Evidence over opinions.

**Supporting line:** Turn vague feedback into actionable findings.

**Design thesis:** Every claim points at its proof. The mark, the measurement and the recommendation share one line of sight, so nobody has to take a finding on trust.

**What the thesis means in practice**

- No finding appears without a visible connection to the region it describes.
- No number appears unless it is measured or calculated. A guide that shows a figure reads it from the page.
- The website holds itself to the standard it applies to others.

**Personality:** exact, calm, useful, slightly understated. A careful colleague with a ruler, not an inspector with a clipboard.

**Characteristics:** open space, level type, one loud colour used for one job, real interface instead of illustration.

---

## 2. Audience and primary objective

**Primary users, given equal weight**

| Who | Their problem | What convinces them |
|---|---|---|
| UI/UX designers | They receive feedback like "make this cleaner" and have to interpret it | Recognising a real visual problem, precisely described |
| Frontend developers | They receive tickets with no measurable target | A value, a requirement and a region they can act on |

The hero finding must work for both: a visual problem with a measured value.

**Secondary users:** freelance designers and small agencies who prepare audit reports; product managers who need a structured overview.

**Primary conversion action:** Check a screenshot's contrast. It returns to "Upload your first screenshot" when full reviews open.

**What visitors need to know, in order**

1. A screenshot goes in, a structured review comes out.
2. Every finding shows where, how much and what to do.
3. People decide. Findings can be accepted, dismissed, investigated and annotated.
4. What works today, and what is planned.

---

## 3. Colour system

All values are OKLCH and sit inside sRGB. Neutrals are tinted towards the accent hue. Pure black and pure white are never used.

| Role | Token | Value | Contrast on background |
|---|---|---|---|
| Background, page | `--bg` | `oklch(0.985 0.002 350)` | |
| Surface, panel | `--surface` | `oklch(0.995 0.001 350)` | |
| Elevated surface | `--elevated` | `--surface` with the elevation shadow | |
| Stage, the soft frame around product | `--sunken` | `oklch(0.95 0.004 350)` | |
| Primary text, ink | `--ink` | `oklch(0.23 0.025 350)` | 15.3:1 |
| Secondary text, graphite | `--soft` | `oklch(0.47 0.02 350)` | 6.2:1 |
| Muted text | `--muted` | `oklch(0.53 0.018 350)` | 4.8:1 |
| Border, edge | `--edge` | `oklch(0.86 0.01 350)` | Decorative only |
| Control border | `--control` | `oklch(0.62 0.016 350)` | 3.3:1 |
| **Accent, guide magenta** | `--accent` | `oklch(0.55 0.225 357)` | 4.9:1 |
| Accent, pressed | `--accent-deep` | `oklch(0.47 0.192 357)` | 6.8:1 |
| Accent, tint | `--accent-tint` | `oklch(0.95 0.02 357)` | |
| Text on accent | `--on-accent` | `oklch(0.985 0.005 350)` | 5.2:1 on accent |
| Success | `--success` | `oklch(0.48 0.10 155)` | 5.6:1 |
| Warning | `--warning` | `oklch(0.52 0.105 70)` | 5.0:1 |
| Error | `--error` | `oklch(0.50 0.17 30)` | 5.9:1 |

Elevation shadow: `0 1px 0 var(--edge), 0 18px 40px -24px oklch(0.23 0.025 350 / 0.35)`. Used only on the review workspace and the report.

**Rules**

- Magenta has two jobs: **evidence** (guides, bounding boxes, connectors, measured values) and **the primary button**. Nothing else is magenta.
- No accent text and no muted text on `--sunken`. Both fall below 4.5:1 there.
- Success, warning and error show results and states only: a contrast pass, a near miss, a failed file. Never decoration.
- Severity is never colour alone. See Badges.
- Reviewed interfaces, such as the sample checkout, use neutral slate so that magenta always means "DesignFlow drew this".
- One dark panel is allowed on the page: `--ink` as a rounded stage, for the closing section. On it, accent text is not used for body copy.

---

## 4. Typography

| Role | Face | Weights |
|---|---|---|
| Display | Archivo, normal width | 560 |
| Body | Atkinson Hyperlegible Next | 400, 600 |
| Utility | Atkinson Hyperlegible Mono | 400, 600 |

Atkinson Hyperlegible was drawn for readers with low vision, which suits a tool that checks legibility. All three are open licensed. They are served from `assets/fonts`, so the site makes no requests to other companies, and they load without blocking the page. Until they arrive, system fonts adjusted to the same proportions stand in, so the layout does not move.

**Scale**

| Token | Size | Line height | Letter spacing | Use |
|---|---|---|---|---|
| `--t-hero` | `clamp(2.75rem, 6.4vw, 5.75rem)` | 0.98 | -0.04em | Hero headline, once |
| `--t-h2` | `clamp(2rem, 3.6vw, 3.25rem)` | 1.05 | -0.035em | Section headings |
| `--t-h3` | `clamp(1.25rem, 1.8vw, 1.625rem)` | 1.15 | -0.015em | Step and capability names |
| `--t-value` | `clamp(2.5rem, 5vw, 4.5rem)` | 1.0 | -0.04em | A measured value |
| `--t-lead` | `clamp(1.125rem, 1.4vw, 1.375rem)` | 1.45 | 0 | Hero description, section openings |
| `--t-body` | `1.0625rem` | 1.55 | 0 | Body |
| `--t-ui` | `0.9375rem` | 1.4 | 0 | Product interface |
| `--t-util` | `0.8125rem` | 1.4 | 0 | Measurements, captions |

**Rules**

- Body measure: 45 to 68 characters.
- Utility type is for values, units and coordinates. It is not a decorative label above every heading.
- Sentence case everywhere, buttons included.
- Headings use `text-wrap: balance`. Paragraphs use `text-wrap: pretty`.
- Tabular figures wherever values line up.
- Nothing smaller than 13px, except inside a scaled product preview.

**Anti-patterns:** Inter, all-caps labels, tracked-out eyebrows, gradient text, one highlighted word in a headline, monospace paragraphs, more than one hero-size line per page.

---

## 5. Layout and spacing

- **Content width:** 1320px maximum.
- **Grid:** 12 columns, 24px gutter.
- **Page margins:** `clamp(20px, 4vw, 56px)`.
- **Section spacing:** `clamp(80px, 11vw, 168px)`. Vary it. Sections that belong together sit closer.
- **Component spacing:** 4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- **Corners:** the interface is rounded and the evidence is square. Controls 10px, panels 14px, stages 24px. Bounding boxes, finding numbers and guides keep hard corners, so a measurement always looks exact. No pills.
- **Breakpoints:** 640, 960, 1200px.

**Composition:** open near-white pages with product shown on soft **stages**. A stage is a large rounded `--sunken` area holding separate rounded panels. Text starts at the left margin. No two neighbouring sections share a layout.

**Mobile**

- One column below 960px.
- The workspace stacks: screenshot first, findings below. The connector runs down the left edge, from the number on the box to the same number on the finding.
- Guides stay, but at most one measured guide is visible per screen.
- Tap targets are at least 44px. Boxes on the screenshot follow the size of their evidence, so each one has a full-size equivalent in the findings list.
- No horizontal scrolling. Wide content reflows instead of scaling below readable size.

**Density:** the page is open and the product preview is dense. The contrast between them makes the product feel real.

---

## 6. Signature element: live dimension guides

Magenta measurement guides, familiar from design tools and developer handoff, that show **real values read from the page**.

**Parts**

- **Dimension guide:** a 1.5px line with end caps and a value in utility type.
- **Bounding box:** a 2px outline, offset 5px from the element it marks.
- **Connector:** a 2px elbow line from a bounding box to its finding. Right angles only. It always touches both ends.
- **Index:** the finding number, repeated on the box and in the panel.

**Rules**

- Every figure is calculated at render time and updates on resize. If a value cannot be measured, there is no figure.
- Every connector joins one piece of evidence to one claim.
- At most two dimension guides are visible in any viewport outside the workspace.
- Guides are decorative to assistive technology (`aria-hidden`). The same information always exists as text.

---

## 7. Motion

**Selected style:** Calm, chosen by the founder. Guides draw once. Content stays still. No animation library.

**Structural motion**

- **Hero:** the box draws, then the connector travels to the finding. Evidence first, claim second. The measured value is visible from the start. It used to fade in last, and that was removed in the final polish because it hid content to make an entrance.
- **Section reveals:** guides draw when their section enters the viewport, once.
- **Page transitions:** none.
- **Scroll:** native.

**Polish motion**

- Hover and focus on a finding highlights its box, and the reverse.
- Choosing another finding redraws the connector in 200ms.
- The navigation surface changes over 160ms.
- Buttons change colour over 120ms and move down 1px when pressed.
- Interface transitions take 120 to 200ms, `cubic-bezier(0.2, 0, 0, 1)`.
- Decided in the final stage: no film grain, custom cursor, magnetic buttons, parallax or inertia scrolling. None of them helps someone read a finding, and the Calm direction keeps content still.

**Restraint rule:** guides move, content does not. If something other than a guide is animating, it needs a reason. Content is always readable without JavaScript or animation.

With `prefers-reduced-motion`, everything appears in its final state.

---

## 8. Components

**Navigation:** wordmark on the left, three text links, main action on the right. On `--bg`, with no border at the top of the page. From 960px it stays in view and settles onto `--surface` with an `--edge` border once the hero has passed. It is one row on the page background. Its button is outlined while another primary button is in view, and filled with the accent otherwise. Below 960px it scrolls away, and links move into a menu opened by a labelled button.

**Start panel, in the hero:** the tool comes first. A visitor chooses or drops a screenshot at the top of the home page and lands on the review page with it already loaded. The browser hands the file over through its own local storage and removes it as soon as the review page has it. Nothing is sent. File errors appear in the panel.

**Steps:** a list on the left, one step open at a time, with a live product fragment for that step on a stage at the right. Below 960px the fragment sits inside the open step.

**Buttons**

- Primary: `--accent` fill, `--on-accent` text, 600 weight, 48px tall, 10px corners. Hover and pressed: `--accent-deep`. One per view.
- Secondary: 1.5px `--control` outline and ink text. Hover: `--sunken` fill.
- Quiet, inside the product: text on `--surface` with a `--control` border.
- Labels state the action: "Check a screenshot's contrast", never "Get started". A label never suggests more than the site can do today.

**Links:** ink with a 1px underline, offset 3px. The underline thickens on hover.

**Focus:** 3px `--ink` outline, offset 3px, on every interactive element. On dark areas it is `--bg`.

**Badges, for severity**

| Severity | Treatment |
|---|---|
| Critical | Ink fill, light text |
| Major | 2px ink outline, ink text |
| Minor | 1px control outline, graphite text |

The word is always present. Status (accepted, dismissed, investigate) is text with a small shape, never a coloured pill.

**Input fields:** `--surface` fill, 1.5px `--control` border, 10px corners, 48px tall, visible label above. Errors appear below in `--error` and say how to fix the problem.

**Feature sections:** each capability is shown beside the piece of product it describes. No icon grid and no equal cards. Smaller capabilities are rows: name, explanation, then a real fragment such as a live region size.

**Product previews:** built in HTML and CSS so they stay sharp, readable and real. Always captioned "Illustrative example".

**Finding panel:** a list of findings, one open at a time. Order within a finding: index and title, severity, category, confidence, evidence, explanation, suggested improvement, actions. Deterministic checks are labelled "Measured". AI observations are labelled "AI observation" and carry a confidence level.

**Report preview:** a document on `--surface` with the elevation shadow: page context, summary, then findings with cropped evidence. Reads as something a client could receive.

**Contrast check:** see Conversion essentials. States: empty, image loaded, first colour picked, result, file error.

**Review page, `review.html`:** the working version of the workspace, for a person's own screenshot. Two states on one page.

- **Setup:** choose a screenshot, name the page, say who uses it. "Start the review" is the primary button. The three answers are required and errors appear under their field.
- **Review:** page name as the heading, then the workspace, then the report. The report appears with the automatic check.
- **Automatic check:** runs as soon as the review starts, in the browser, without AI. It finds shapes that look like text on a flat colour and measures each one. It cannot read words.
  - **Falls short:** becomes a finding. The same weak colour in several places is one finding, with every place outlined.
  - **Needs a person:** listed under "Check these yourself" when the text may count as large, reads just under the limit, or sits on an uneven background.
  - **Passes:** listed under "Text that passed", with a swatch, ratio, AA or AAA, and a button that outlines the places in ink, not magenta. A good result is shown as a result, never as an empty panel.
  - **Honest limits:** the page says it can miss text on photos and can count an icon as text. Setup asks for PNG, because JPEG blurs thin outlines into the text beside them. It never says the page is accessible.
- **Measuring bar:** stays at the top of the screenshot. It holds "Measure by hand", outlined, for text the automatic check missed, then guides three steps: box the text, pick the text colour, pick the background. Escape or Cancel leaves at any step.
- **Boxing text:** drag, or choose two opposite corners. Keyboard: arrow keys move, Shift moves faster, Enter sets a corner.
- **Result:** the measured ratio, the ratio it needs and both colours. Body text needs 4.5:1 and large text needs 3:1. A pair that passes has nothing to report, so it cannot be saved as a finding.
- **Text colour:** letter edges blend into the background and understate contrast, so the measurement uses the strongest colour within 3 px of the pick, inside the box. Very thin text may never reach its full colour in a screenshot, so the result can still read slightly low. The page says so, and both colours can be corrected.
- **Saved findings:** title, severity, explanation and suggested improvement can be edited. Measured values and evidence cannot. Deleting can be undone.
- **Starting severity:** Major when the ratio is below two thirds of what it needs, otherwise Minor. The person can change it, and only a person sets Critical.
- **Long screenshots:** shown at column width, never shrunk to fit the window. From 960px the findings stay in view while the screenshot scrolls, and the connector follows.
- **Privacy:** everything stays in the tab. The page says that closing it loses the review, and the browser asks before leaving once a finding exists.
- **Published without the AI.** The automatic check is useful alone, so the page is public. `.github/collect-site.sh` lists every file that is published.
- **Linked from the main buttons, the closing section and the footer.** The AI review is marked "Not available yet" here unless the review service answers that it is ready.

**AI review, on the review page**

- **Button:** "Run AI review", outlined, beside "Measure by hand". It appears only when the service is ready, and leaves after one successful run.
- **Consent first:** a dialog says what is sent, to whom and how long it is kept, asks the person to cover personal details, and takes the access code. Nothing leaves the browser before "Send and review". The code is kept in memory only.
- **While it runs:** a plain sentence and Cancel. No fake progress bar.
- **Findings:** labelled "AI observation" with confidence. No ratio or other figure from the AI. Wording can be edited, which the label then shows, and the box can be redrawn.
- **Faint text:** the AI only points at it. The page measures it and saves it as a measured check when it falls short. Where the background is not one flat colour, the page asks the person to pick the colours instead.
- **Nothing found:** says so, and that this does not prove the page has no problems.
- **Failure:** a sentence with the reason and what to do. Existing findings are untouched.

**Footer:** wordmark, positioning line, navigation, availability note. No invented contact or social links.

---

## 9. Copywriting rules

**Voice:** precise, analytical, clear, helpful, confident without exaggeration.

**Sentences:** short and active. One idea each. The specific noun beats the adjective.

**Headlines:** at most eight words. Sentence case. A statement, not a slogan.

**Captions:** three to five words.

**Terminology**

| Use | Not |
|---|---|
| Review | Scan, audit run |
| Finding | Issue, insight, error |
| Evidence | Proof point |
| Measured check | Smart check |
| AI observation | AI detection, AI verdict |
| Potential issue | Violation, for anything not measured |
| Suggested improvement | Fix, auto-fix |

**Never use:** magic, revolutionary, seamless, AI-powered as a selling point, game-changing, next-generation, unlock your potential, elevate your experience, redefining the future, premium experience. No em dashes.

**Claims**

- Every product claim must be true of the MVP or marked as planned.
- Never say or imply that DesignFlow certifies accessibility or WCAG compliance.
- Always separate screenshot observations from DOM-based checks. A screenshot cannot show accessible names, semantics or heading structure.
- No statistics, customers, testimonials or partners.
- Sample content is labelled as illustrative.

---

## 10. Assets plan

The product is the only subject. Interface visuals are built in code wherever possible, because generated images of interfaces produce unreadable text and false detail.

| Asset | Purpose and subject | Style | Ratio | Placement | Approach |
|---|---|---|---|---|---|
| Review workspace | Show the product: checkout screenshot, three findings | Live interface | Fluid, about 16:10 | Hero | HTML and CSS |
| Example finding | One finding up close, with evidence | Live interface, enlarged | Fluid | Example review | HTML and CSS |
| Report preview | The exported deliverable | Document pages | A4 portrait | Report | HTML and CSS |
| Social preview image, `assets/social-preview.png` | Link previews | Headline with one finding linked to its evidence | 1200 × 630 | Metadata | Rendered from `assets/source/social-preview.html`, which uses the site styles and measures its own ratio |
| Favicon, `assets/favicon.svg` | Browser tab | Bounding box with a corner handle | Square SVG | Metadata | Hand-drawn SVG |
| Touch icon, `assets/apple-touch-icon.png` | Phone home screen | The favicon on the page background | 180 × 180 | Metadata | Same geometry as the favicon |

Step 4 decision, 26 December 2026: no generated images are needed. The product views are built in code, and the founder approved making the metadata assets from the site itself. Any asset generated later uses flat, even light, the palette above, no texture, no perspective and no people.

---

## 11. Conversion essentials

- **Main CTA:** "Check a screenshot's contrast". Goes to the review page. The closing section keeps the quick check of one colour pair, links to the review page and says AI comments are not available yet. Its own button says "Choose a screenshot", because it opens a file and not the review page.
- **Secondary CTA:** "See a sample report". Goes to the report preview.
- **Navigation:** How it works, Example finding, Sample report, plus the main CTA.

**Demonstration, as agreed with the founder**

1. **Sample review:** the workspace below the hero, using the checkout example. Visitors can open findings, accept, dismiss or investigate them, and add a note. Their decisions appear in the report preview. Labelled illustrative.
2. **One real check:** visitors load their own screenshot, pick a text colour and a background colour, and get the actual contrast ratio with its WCAG AA result. It runs in the browser. Nothing is uploaded or stored, and the page says so.
3. The AI review is shown as **not available yet**: in the hero start panel, in step 3, beside the AI capabilities, next to the check and in the footer. Copy about it uses the future tense until it ships. No fake analysis and no fake success.

**The sample scene:** a mobile checkout page. Finding 1 is the delivery note at 2.8:1, where WCAG AA asks for 4.5:1. Severity Major, measured, with a darker grey suggested.

**Trust:** visible evidence, a plain account of what is measured and what is AI, a clear list of planned features, and the live check itself.

**Works now, on a visitor's own screenshot:** the automatic contrast check, editable findings linked to evidence, decisions, notes and a printable report. The copy says "Works today for contrast" beside these, because other kinds of finding need the AI review.
**In the MVP, not available yet:** AI visual review.
**Planned:** public URL capture, DOM-based checks with axe-core, version comparison, improvement wireframes, team workspaces, Jira and Linear.

---

## 12. Anti-patterns

**Visual:** gradients, glass effects, glows, neon, grids of identical cards, icon-in-a-circle features, decorative hairlines, guides with invented numbers, connectors that end in space, magenta used as decoration, stock photography, robots, brains, sparkles, pills, centred everything.

**Content:** invented proof, vague adjectives, claims of compliance, planned features described as available.

**Technical**

- Fake success states, dead links, buttons that do nothing.
- Libraries where a few lines will do. The site is static HTML, CSS and small JavaScript modules, with no build step. The review service in `server/` can serve it, but the site does not depend on it. The service uses one library, Anthropic's own.
- Layout shift from fonts or images.
- Content hidden until JavaScript runs.
- Hover-only information, removed focus outlines, meaning carried by colour alone.

---

## 13. References

The founder asked for a modern interface based on Mobbin, 27 December 2026. Layout ideas taken from its public pages, never their artwork, copy or code:

- Firecrawl: the working tool sits in the hero.
- Front: a soft outer shell with separate rounded panels inside, for the workspace.
- A forecasting product's feature section: a list of steps beside one live panel.
- Mobbin: near-white pages, medium-weight headings and large rounded stages.

The direction also draws on:

- Measurement guides and smart guides in interface design tools.
- Redline specifications from design to developer handoff.
- Technical drawing conventions: dimension lines, end caps, leaders.
- WCAG 2.2 contrast requirements, as the model for a measurable claim.
- The approved study: direction 1 in `design-preview.html`.
