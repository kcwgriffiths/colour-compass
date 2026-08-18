# Colour Ray Calculator

A form that takes a visitor's date of birth, calculates their "colour ray"
result using the logic from `Colour-Ray-Calculator_-_AJM.xlsx`, stores the
submission, and emails them one of six reports.

The calculation engine (`js/calculator.js`) has been verified cell-by-cell
against the Excel workbook for four dates of birth, covering every branch
of the logic (single-digit day, ordinary two-digit day, and the 19/28/29
special case) — see `test/calculator.test.js`.


## How it's built

| Part | What it is | Where |
|---|---|---|
| Front-end form | Static HTML/CSS/JS | `index.html`, `css/`, `js/form.js` |
| Calculation engine | Ported from the Excel workbook, verified against it | `js/calculator.js` |
| Bottle lookup table | Extracted from the "Bottle Colours" tab | `data/bottle-data.js` |
| PDF report generator | Builds a personalised PDF per visitor | `js/pdf.js` |
| Backend | Serverless function — validates, calculates, stores, emails | `functions/api/submit.js` |
| Database | Cloudflare KV (simple key-value store) | set up in Cloudflare, see below |
| Reports | Six placeholder texts — **replace before launch** | `reports/*.txt`, bundled into `data/reports.js` |

Each visitor receives their report as a **PDF attachment**, generated on
the spot with their name merged in (e.g. "Dear Sarah,"), rather than as
plain text in the email body. The PDF's accent colour matches the report
(red/yellow/blue/orange/violet/green), reusing the same palette as the
website. PDF generation uses [pdf-lib](https://pdf-lib.js.org/), a
pure-JavaScript library with no filesystem or native dependencies, so it
runs directly inside the Cloudflare Function — no separate PDF service
needed.

This is built for **Cloudflare Pages**, because it deploys straight from
a GitHub repo, hosts the static site, runs the backend function, and
gives you a free key-value database — all in one connected place, with
nothing else to install or pay for on the free tier.

## Setup

### 1. Push this folder to a GitHub repository

Create a new repo on GitHub and push everything in this folder to it.

### 2. Connect the repo to Cloudflare Pages

1. Sign up at [cloudflare.com](https://www.cloudflare.com) (free).
2. Go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Choose your repository. Leave the build settings as default (no
   build command needed — this is plain HTML/JS).
4. Deploy. Cloudflare gives you a `.pages.dev` URL immediately, and you
   can attach your own domain later under **Custom domains**.

### 3. Create the database (KV namespace)

1. In Cloudflare, go to **Workers & Pages → KV** and create a namespace,
   e.g. `ray-submissions`.
2. In your Pages project, go to **Settings → Functions → KV namespace
   bindings**, and add a binding:
   - Variable name: `RAY_SUBMISSIONS`
   - KV namespace: the one you just created

### 4. Set up email sending

This uses [Resend](https://resend.com) (free tier covers small volumes).

1. Create a Resend account and verify a sending domain (or use their
   test domain while developing).
2. Get an API key from the Resend dashboard.
3. In your Cloudflare Pages project, go to **Settings → Environment
   variables** and add:
   - `RESEND_API_KEY` — your Resend API key
   - `FROM_EMAIL` — the address reports are sent from, e.g.
     `reports@yourdomain.com`

Add these under both **Production** and **Preview** environments.

### 5. Replace the placeholder reports

Each file in `reports/` is a placeholder, named to match its result
directly:

- `red.txt`, `yellow.txt`, `blue.txt` — sent when one colour is clearly highest
- `red-yellow.txt`, `red-blue.txt`, `yellow-blue.txt` — sent when two colours are tied for highest

Once the real report text is ready:

1. Replace the content of each file with the final wording. `{{name}}`
   in the text will be replaced with the visitor's name automatically.
2. Regenerate `data/reports.js` from those files:
   ```
   python3 scripts/build_reports.py
   ```
   (or just edit `data/reports.js` directly — it's a plain JS object).

### 6. Test end to end

1. Once deployed, open your `.pages.dev` URL and submit the form with a
   real email address you can check.
2. Confirm: a record appears in the KV namespace (**Workers & Pages →
   KV → your namespace → view entries**), and the report email arrives.
3. Test at least one case for each of the six reports, and one deliberate
   two-way tie, to confirm report selection is working as expected.

## Local development

You'll need [Node.js](https://nodejs.org) and the Cloudflare CLI:

```
npm install -g wrangler
wrangler pages dev .
```

This runs the site and the function locally. KV and environment
variables can be set locally too — see the
[Wrangler docs](https://developers.cloudflare.com/workers/wrangler/) for
`--kv` and `--binding` flags, or a `.dev.vars` file for local secrets.

## Verifying the calculation logic

`js/calculator.js` was checked cell-by-cell against the Excel workbook
for four dates of birth, covering every branch of the Day-number logic:

| DOB | Expected totals (R/Y/B) | Report |
|---|---|---|
| 28/12/1999 | 8 / 23 / 17 | yellow |
| 15/12/1999 | 22 / 21 / 5 | red |
| 19/12/1999 | 12 / 21 / 15 | yellow |

The report-selection rule (highest colour wins; two-way ties get the
combination report, always ordered Red → Yellow → Blue; a three-way tie
fails safely rather than guessing) is tested directly against all six
outcomes, independent of any specific date of birth.

Run `npm test` (or `node test/calculator.test.js`) to check all of this
still passes. If you change anything in the calculation, add a new
verified case and re-check it against Excel/LibreOffice before
deploying.
