/**
 * Worker entry point.
 *
 * Cloudflare Workers (with static assets) replaces what used to be a
 * split "Pages site + Pages Function" — this single file now does
 * both jobs: serve the static site from public/, and handle the
 * /api/submit endpoint.
 *
 * Needs, set via `wrangler secret put` or the Cloudflare dashboard
 * (see README):
 *   - Secret: RESEND_API_KEY
 *   - Variable: FROM_EMAIL   (e.g. reports@yourdomain.com)
 *   - KV binding: RAY_SUBMISSIONS (configured in wrangler.jsonc)
 */

import { calculateColourRay, REPORT_KEYS } from '../lib/calculator.js';
import { REPORTS } from '../data/reports.js';
import { generateReportPdf } from '../lib/pdf.js';

const REFERRAL_OPTIONS = new Set([
  'search',
  'social',
  'friend',
  'practitioner',
  'event',
  'other',
]);

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidDob(dob) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const date = new Date(dob);
  return !Number.isNaN(date.getTime()) && date <= new Date();
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Convert a Uint8Array to a base64 string, chunked to avoid call-stack
 * limits on large inputs (Resend expects attachment content as base64). */
function uint8ArrayToBase64(bytes) {
  const CHUNK_SIZE = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function handleSubmit(request, env) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid request body.' }, 400);
  }

  const { name, email, dob, favouriteColour, referralSource } = payload;

  // --- Validation -------------------------------------------------
  if (!name || typeof name !== 'string' || name.trim().length < 1) {
    return jsonResponse({ error: 'Please enter your name.' }, 400);
  }
  if (!email || !isValidEmail(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }
  if (!dob || !isValidDob(dob)) {
    return jsonResponse({ error: 'Please enter a valid date of birth.' }, 400);
  }
  if (!favouriteColour || typeof favouriteColour !== 'string') {
    return jsonResponse({ error: 'Please enter your favourite colour.' }, 400);
  }
  if (!referralSource || !REFERRAL_OPTIONS.has(referralSource)) {
    return jsonResponse({ error: 'Please choose how you heard about us.' }, 400);
  }

  // --- Calculation --------------------------------------------------
  let result;
  try {
    result = calculateColourRay(dob);
  } catch (err) {
    console.error('Calculation error:', err);
    return jsonResponse({ error: 'Could not calculate a result for that date of birth.' }, 400);
  }

  const reportKey = REPORT_KEYS[result.report];
  if (!reportKey) {
    // Covers the rare three-way tie case flagged in calculator.js —
    // fails safely rather than emailing the wrong or a broken report.
    console.error('Unresolved report key for totals:', result.totals, result.report);
    return jsonResponse(
      { error: 'Your result could not be determined automatically. Please contact us directly.' },
      500
    );
  }

  const submissionId = crypto.randomUUID();
  const record = {
    id: submissionId,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    dob,
    favouriteColour: favouriteColour.trim(),
    referralSource,
    totals: result.totals,
    reportKey,
    submittedAt: new Date().toISOString(),
  };

  // --- Store the submission (simple database) ------------------------
  try {
    await env.RAY_SUBMISSIONS.put(`submission:${submissionId}`, JSON.stringify(record));
  } catch (err) {
    console.error('Storage error:', err);
    return jsonResponse({ error: 'Something went wrong saving your details. Please try again.' }, 500);
  }

  // --- Generate the personalised PDF report ---------------------------
  let pdfBytes;
  try {
    pdfBytes = await generateReportPdf(reportKey, record.name, REPORTS[reportKey]);
  } catch (err) {
    console.error('PDF generation error:', err);
    return jsonResponse({ error: 'Something went wrong preparing your report. Please try again.' }, 500);
  }

  // --- Send the report email, with the PDF attached -------------------
  try {
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.FROM_EMAIL,
        to: record.email,
        subject: `Your Colour Ray Result — ${reportKey.toUpperCase()}`,
        text: `Hi ${record.name},\n\nThank you for completing the Colour Ray Calculator. Your personalised report is attached as a PDF.\n\nWarmly,\nThe Colour Ray Calculator team`,
        attachments: [
          {
            filename: `colour-ray-report-${reportKey}.pdf`,
            content: uint8ArrayToBase64(pdfBytes),
          },
        ],
      }),
    });

    if (!emailResponse.ok) {
      const errBody = await emailResponse.text();
      throw new Error(`Resend API error: ${errBody}`);
    }
  } catch (err) {
    console.error('Email send error:', err);
    // The record is already saved, so nothing is lost — but the visitor
    // needs to know their email didn't go out.
    return jsonResponse(
      { error: 'Your details were saved but the email could not be sent. Please contact us.' },
      502
    );
  }

  return jsonResponse({ success: true, reportKey });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/submit' && request.method === 'POST') {
      return handleSubmit(request, env);
    }

    // Everything else (index.html, css, js, privacy.html) is served
    // straight from the public/ folder via the ASSETS binding.
    return env.ASSETS.fetch(request);
  },
};
