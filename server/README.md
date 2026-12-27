# DesignFlow server

Serves the website and the review service from one address. It needs Node 22.9 or later and one library, Anthropic's own.

**Start:** run `npm install`, copy `.env.example` to `.env`, add your Anthropic key and one access code per person, then run `npm start` in this folder. The site opens at http://127.0.0.1:4180.

**Test:** `npm test`

**Status:** the AI connection is built and tested with example answers only. No real review has run yet. Without a key, every review answers "The AI review is not available yet." Never put the key anywhere except `.env`, which Git ignores.

## What it does with a review

1. Checks the access code. Ten wrong codes from one address means a 15 minute wait.
2. Checks the page name, the audience and the image: real type, size and dimensions, read from the file itself.
3. Checks the limits: per person and in total per day (UTC), one review at a time per person, three at once overall, three minutes at most.
4. Sends the image, page name and audience to Anthropic (`analyse.js`), then drops any finding without a usable region, with an invented measurement, or with a claim a screenshot cannot support.
5. Forgets the screenshot. Anthropic keeps it for 30 days.

If a safety check declines a screenshot, Anthropic retries it once on another Claude model.

It stores only the daily counts, in `data/usage.json`, under a scrambled form of each code. Logs hold the result, the time taken and the tokens used, never the page name, screenshot, code or address.

Run one copy of the server. Two copies would each count their own limits.
