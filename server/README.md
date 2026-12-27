# DesignFlow server

Serves the website and the review service from one address. It needs Node 22.9 or later and has no other dependencies yet.

**Start:** copy `.env.example` to `.env`, add one access code per person, then run `npm start` in this folder. The site opens at http://127.0.0.1:4180.

**Test:** `npm test`

**Status:** the AI is not connected. Every review answers "The AI review is not available yet."

## What it does with a review

1. Checks the access code. Ten wrong codes from one address means a 15 minute wait.
2. Checks the page name, the audience and the image: real type, size and dimensions, read from the file itself.
3. Checks the limits: per person and in total per day (UTC), one review at a time per person, three at once overall, two minutes at most.
4. Runs the AI, then drops any finding without a usable region, with an invented measurement, or with a claim a screenshot cannot support.
5. Forgets the screenshot.

It stores only the daily counts, in `data/usage.json`, under a scrambled form of each code. Logs hold the result and the time taken, never the page name, screenshot, code or address.

Run one copy of the server. Two copies would each count their own limits.
