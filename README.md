# Colour Ray Calculator

A form that takes a visitor's date of birth, calculates their "colour ray"
result using the logic from `Colour-Ray-Calculator_-_AJM.xlsx`, stores the
submission, and emails them a personalised PDF report.

The calculation engine (`lib/calculator.js`) has been verified cell-by-cell
against the Excel workbook for four dates of birth, covering every branch
of the logic (single-digit day, ordinary two-digit day, and the 19/28/29
special case) — see `test/calculator.test.js`.

## How it's built

| Part | What it is | Where |
|---|---|---|
| Front-end | Static HTML/CSS/JS | `public/` |
| Worker (backend + router) | Serves the site, handles `/api/submit` | `worker/index.js` |
| Calculation engine | Ported from the Excel workbook, verified against it | `lib/calculator.js` |
| Bottle lookup table | Extracted from the "Bottle Colours" tab | `data/bottle-data.js` |
| PDF report generator | Builds a personalised PDF per visitor | `lib/pdf.js` |
| Database | Cloudflare KV (simple key-value store) | set up in Cloudflare, see below |
| Reports | Six placeholder texts — **replace before launch** | `reports/*.txt`, bundled into `data/reports.js` |

This runs on **Cloudflare Workers** (with static assets), Cloudflare's
current recommended platform for new full-stack projects — a single
Worker serves the static site *and* runs the backend logic, with a free
KV database attached. (An earlier version of this project used Cloudflare
Pages; it was migrated to Workers after hitting a known bug in Pages'
GitHub connector. Functionally, nothing about the site changed — the
calculation, PDF generation, email sending, and database all work
identically.)

## Setup

### 1. Push this folder to a GitHub repository

Create a new repo on GitHub and push everything in this folder to it,
if you haven't already.

### 2. Create a Cloudflare account

Sign up free at [cloudflare.com](https://www.cloudflare.com) — no card
needed for what we're doing here.

### 3. Create the database (KV namespace)

1. In the Cloudflare dashboard, go to **Storage & Databases → Workers KV**.
2. Click **Create namespace**, name it something like `ray-submissions`,
   and create it.
3. Copy its **ID** (a long hex string shown next to it).
4. Open `wrangler.jsonc` in this project and replace
   `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` with that ID. Commit and push
   this change to GitHub.

### 4. Connect the repo to Cloudflare (Workers Builds)

1. In the Cloudflare dashboard, go to **Workers & Pages → Create
   application → Workers → Connect to Git** (called "Workers Builds").
2. Authorize GitHub if prompted, and select your repository.
3. Leave build settings as default — this project doesn't need a build
   command, Wrangler reads `wrangler.jsonc` directly.
4. Deploy. Cloudflare gives you a working `.workers.dev` URL, and you
   can attach your own domain later under **Custom domains**.

### 5. Set up email sending

This uses [Resend](https://resend.com) (free tier covers small volumes).

1. Create a Resend account and verify a sending domain (or use their
   test domain while developing).
2. Get an API key from the Resend dashboard.
3. In your Worker's settings in Cloudflare (**Settings → Variables and
   Secrets**), add:
   - `RESEND_API_KEY` — as a **Secret** (so it's encrypted)
   - `FROM_EMAIL` — as a regular variable, e.g. `reports@yourdomain.com`

### 6. Replace the placeholder reports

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
3. Commit and push — Cloudflare redeploys automatically.

### 7. Test end to end

1. Once deployed, open your Worker's URL and submit the form with a
   real email address you can check.
2. Confirm: a record appears in the KV namespace (**Storage & Databases
   → Workers KV → your namespace → view entries**), and the PDF report
   email arrives.
3. Test at least one case for each of the six reports, and one deliberate
   two-way tie, to confirm report selection is working as expected.

## Local development

You'll need [Node.js](https://nodejs.org). From the project folder:

```
npm install
npx wrangler dev
```

This runs the site and the Worker locally. For local secrets, create a
`.dev.vars` file (already gitignored) with:

```
RESEND_API_KEY=your-key-here
FROM_EMAIL=reports@yourdomain.com
```

## Verifying the calculation logic

`lib/calculator.js` was checked cell-by-cell against the Excel workbook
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
