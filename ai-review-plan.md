# AI review plan

Status, 27 December 2026: stages 1 and 2 are built and tested. Stage 3 is built and tested with example answers, but no real AI review has run yet because the key is not in place. Stages 4 and 5 are not built. The review page also has an automatic contrast check that needs no AI, built and tested on the same day. `design.md` stays the source of truth for the website, and the site keeps saying "Not available yet" until stage 4 is passed.

## Goal

A person uploads one screenshot, says what the page is for, and gets a short list of findings. Each finding points at a place on the screenshot, gives a reason and suggests a next step. The person decides what to keep and exports the report.

## Rules

1. **No finding without evidence.** Every finding needs a valid region on the screenshot. Findings without one are dropped.
2. **The AI never states a measurement.** Contrast ratios come from our own calculation and are labelled "Measured check". Everything else is labelled "AI observation" and shows high, medium or low confidence.
3. **Few and useful.** At most 8 findings. "Nothing significant found" is a valid result.
4. **No claims a screenshot cannot support.** No statements about HTML, screen readers, accessible names or WCAG compliance as a whole.
5. **The person decides.** Every finding starts as Open and can be edited, accepted, dismissed or marked to investigate.
6. **No fake analysis.** If the AI fails, the page says so. Test data never appears to visitors.

## How it works for the person

1. Upload a screenshot, as today. It still stays in the browser at this point.
2. Fill in page context: what the page is, and whether it is for mobile or desktop.
3. Read a short notice that the image will be sent to our server and the AI provider, with a reminder to cover personal details. Select "Run the review".
4. See progress, with a way to cancel.
5. Work through the findings beside the screenshot, then print the report or save it as a PDF.

The contrast check remains separate and private. It never sends the image anywhere.

## What needs building

| Part | What it does | Where |
|---|---|---|
| Review page | Screenshot, regions, findings, notes and report for any upload | New `review.html`, reusing the current styles |
| Shared review code | Draws findings from data. Today `js/review.js` is tied to the three sample findings | `js/` |
| Small server | Checks the image, calls the AI, checks the answer. Keeps the secret key out of the browser | `server/`, Node. The official Anthropic library is added in stage 3 |
| Instructions for the AI | The rules above, the severity scale and the page context | `server/` |
| Contrast measurement | The AI points at text that looks faint, then our code measures it. If it cannot separate the two colours reliably, it asks the person to pick them | `js/`, reusing `colour.js` |

### Finding format

`title`, `category` (Accessibility, Visual hierarchy, Spacing, Alignment, Density, Readability), `severity` (Critical, Major, Minor; only a person sets Critical), `confidence` (high, medium, low), `source` (measured or AI), `region` (x, y, width, height in pixels), `explanation`, `suggestion`, `status`, `note`.

### Technical notes

- One request per review with structured output. No agent is needed.
- Model: Claude Opus 5.6 (`claude-opus-5-6`), medium effort to start. Claude Sonnet 5.6 costs half as much per token and is worth comparing in stage 4.
- Resize in the browser before sending, to at most 2,576 px on the long edge and 4,784 visual tokens. Ask for pixel coordinates on that resized image, then scale them back.
- Anthropic's documentation says coordinates are approximate. Regions must be checked against the image bounds and be movable by the person.
- One screen at a time. Very long full-page captures become unreadable when resized, so the page asks for a crop.
- Handle refusals, answers that do not match the format, timeouts, rate limits and cancelled requests, each with a plain message.
- Text inside a screenshot is content to review, never an instruction. The AI gets no tools, and its answers are shown as plain text, never as HTML.
- The server checks file type, size and dimensions again. It does not store or log screenshots.

## Cost

Prices checked on 27 December 2026: Opus 5.6 is $4 per million input tokens and $20 per million output tokens.

| | Tokens per review | Cost |
|---|---|---|
| Screenshot and instructions | up to about 7,000 | about $0.03 |
| Thinking and findings | assumed 3,000 to 6,000 | $0.06 to $0.12 |
| **Total** | | **about $0.09 to $0.15** |

So 100 reviews would cost roughly $9 to $15. The output figure is an assumption until real reviews are measured in stage 3. Hosting is extra.

## Privacy

- Screenshots would leave the browser, so the line "It is not sent to a server or stored" must apply to the contrast check only.
- DesignFlow stores nothing in this version. Closing the page loses the review, and the page says so.
- Opus 5.6 requires 30-day data retention at Anthropic. The notice and a privacy page must say this before anyone else uses the review.

## Stages

Each stage ends with something to try and your go-ahead.

**1. Real review workspace, without AI.** Upload any screenshot, add context, measure contrast, save each measurement as a finding, edit it and export the report. Needs no account and costs nothing.
Done when: a review of your own screenshot can be completed and printed, on desktop and mobile, by mouse and keyboard.

**2. Server and safety limits.** Image checks, access code, limits per person and per day, and all error messages. Tested with hand-written example answers that visitors never see. The defaults are 10 reviews a day per person and 50 in total. At the estimated cost, 50 reviews are about $7.50 a day at most.
Done when: bad files, too many requests and a failed AI call each give a clear message, and the key never reaches the browser.

**3. Connect the AI.** Real findings on real screenshots, plus the assisted contrast measurement.
Done when: findings appear in the right places and the real cost per review is known.

**4. Quality check.** Review 15 screenshots you own or have permission to use, on both models. You mark each finding useful, wrong or trivial.
Suggested targets: at least 70% useful, at most 10% wrong, at least 90% of regions on the right element, no invented measurements.

**5. Open it.** Update `design.md`, then the website wording, the privacy page and the footer. Publish with the access code first, then decide on wider access.

## What is needed from you

| When | What |
|---|---|
| Before stage 3 | An Anthropic Console account with credit and a spending limit. You create the key and place it on the server yourself. Never paste it into chat |
| Before stage 4 | 15 screenshots without personal details |
| Before stage 5 | A host that can run a small server, your web address, and a contact for privacy questions |

## Not in this version

Accounts, saved reviews, sharing by link, web address capture, checks on page code, version comparison, team features, and Jira or Linear.
