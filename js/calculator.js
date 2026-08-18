/**
 * Colour Ray Calculator — core calculation engine
 *
 * Ported directly from the "Colour-Ray-Calculator_-_AJM.xlsx" workbook
 * (Calcs tab + Client tab + Bottle Colours tab), verified cell-by-cell
 * against Excel/LibreOffice output for a test date of 28/12/1999
 * (expected totals: R=8, Y=23, B=17).
 *
 * Used both by the front-end (optional live preview) and the backend
 * submit function, so the two never drift apart.
 */

import { BOTTLE_DATA as bottleData } from '../data/bottle-data.js';

/** Sum the individual digits of a number. e.g. digitSum(28) -> 10 */
function digitSum(n) {
  return String(Math.trunc(n))
    .split('')
    .reduce((total, digit) => total + parseInt(digit, 10), 0);
}

/**
 * Day number — three-step reduction (O3, O4, O5 in the Calcs tab).
 *
 * Verified directly against the workbook for days 15, 19, 28, and 29:
 *   - If the day is single-digit (1-9): O3=0, O4=0, O5=day itself.
 *   - Otherwise, take the digit-sum of the day (e.g. day 15 -> 1+5=6).
 *     - If that digit-sum is still 10 or more (only true for days
 *       19, 28, 29 -> sums of 10, 10, 11): O3 = the day itself,
 *       O4 = that digit-sum, O5 = digit-sum of O4 (final reduction).
 *     - Otherwise (every other two-digit day): O3 = 0, O4 = the day
 *       itself (unreduced), O5 = the digit-sum (final reduction).
 */
function calculateDayNumbers(day) {
  if (day <= 9) {
    return { o3: 0, o4: 0, o5: day };
  }

  const ds = digitSum(day);

  if (ds >= 10) {
    // Days 19, 28, 29 — needs a second reduction step.
    return { o3: day, o4: ds, o5: digitSum(ds) };
  }

  // Every other two-digit day.
  return { o3: 0, o4: day, o5: ds };
}

/** Month number — used as-is, no reduction (Calcs!O6, one bottle only). */
function calculateMonthNumber(month) {
  return month; // 1-12
}

/**
 * Life Path numbers — three values (O7, O8, O9 in the Calcs tab),
 * matching cells C3/J3/K3/L3 exactly, including the master-number
 * preservation rule.
 */
function calculateLifePathNumbers(day, month, year) {
  // C3: SUMPRODUCT digit sum of the date written as DDMMYYYY
  const dateDigits = `${String(day).padStart(2, '0')}${String(month).padStart(2, '0')}${year}`;
  const c3 = dateDigits.split('').reduce((total, d) => total + parseInt(d, 10), 0);

  // J3: if C3's own digit-sum is still >= 10, keep C3 as-is (master number
  // signal); otherwise 0.
  const j3 = digitSum(c3) >= 10 ? c3 : 0;

  // K3: if J3 was triggered, reduce J3 by one more digit-sum step;
  // otherwise fall back to C3 directly.
  const k3 = j3 > 0 ? digitSum(j3) : c3;

  // L3: final single-digit reduction of K3.
  const l3 = digitSum(k3);

  return { o7: j3, o8: k3, o9: l3 };
}

/** Look up a single bottle's Red/Yellow/Blue points (top + bottom fraction). */
function getBottle(bottleNumber) {
  const bottle = bottleData[String(bottleNumber)];
  if (!bottle) {
    throw new Error(`No bottle found for number ${bottleNumber}`);
  }
  return bottle;
}

/**
 * Run the full calculation for a date of birth and return the bottle
 * numbers used, the R/Y/B totals, and which bottles they came from.
 *
 * @param {string} dob - date of birth as 'YYYY-MM-DD' (what an HTML
 *   <input type="date"> submits)
 */
export function calculateColourRay(dob) {
  const [year, month, day] = dob.split('-').map((v) => parseInt(v, 10));

  const { o3, o4, o5 } = calculateDayNumbers(day);
  const o6 = calculateMonthNumber(month);
  const { o7, o8, o9 } = calculateLifePathNumbers(day, month, year);

  // Client tab mapping, confirmed cell-by-cell with the spreadsheet owner:
  // O3->B4, O4->B6, O5->B8, O6->B10, O7->B12, O8->B14, O9->B16
  const bottleNumbers = {
    dayBottle1: o3,
    dayBottle2: o4,
    dayBottle3: o5,
    monthBottle: o6,
    lifePathBottle1: o7,
    lifePathBottle2: o8,
    lifePathBottle3: o9,
  };

  const totals = { red: 0, yellow: 0, blue: 0 };
  const bottleDetails = {};

  for (const [label, num] of Object.entries(bottleNumbers)) {
    const bottle = getBottle(num);
    totals.red += bottle.topR + bottle.bottomR;
    totals.yellow += bottle.topY + bottle.bottomY;
    totals.blue += bottle.topB + bottle.bottomB;
    bottleDetails[label] = { number: num, name: bottle.name };
  }

  return {
    dob,
    numbers: { o3, o4, o5, o6, o7, o8, o9 },
    bottleNumbers,
    bottleDetails,
    totals,
    report: decideReport(totals),
  };
}

/**
 * Decide which of the six reports applies.
 * - Single highest colour -> that colour's report.
 * - Two colours tied for highest -> the combination report, always
 *   ordered Red -> Yellow -> Blue (e.g. a Red/Blue tie is always
 *   'red-blue', never 'blue-red'), so the key always matches one of
 *   the six report file names directly.
 * - All three tied (rare) -> not covered by the original six-report
 *   design; see README "Known open item" for how this is currently
 *   handled and why.
 */
export function decideReport(totals) {
  const { red, yellow, blue } = totals;
  const highest = Math.max(red, yellow, blue);

  // Always built in Red -> Yellow -> Blue order, so combination keys
  // are consistent no matter which two colours tie.
  const atHighest = [
    red === highest ? 'red' : null,
    yellow === highest ? 'yellow' : null,
    blue === highest ? 'blue' : null,
  ].filter(Boolean);

  if (atHighest.length === 1) {
    return atHighest[0]; // 'red' | 'yellow' | 'blue'
  }

  if (atHighest.length === 2) {
    return atHighest.join('-'); // 'red-yellow' | 'red-blue' | 'yellow-blue'
  }

  // All three tied — no single report was specified for this case.
  // Flagged clearly so the backend fails safely rather than emailing
  // the wrong (or a broken) report — see submit.js.
  return 'red-yellow-blue-TIE-UNRESOLVED';
}

/**
 * Report keys map directly to report file names now — 'red-yellow'
 * uses reports/red-yellow.txt, etc. — so there's no indirection to
 * keep track of.
 */
export const REPORT_KEYS = {
  red: 'red',
  yellow: 'yellow',
  blue: 'blue',
  'red-yellow': 'red-yellow',
  'red-blue': 'red-blue',
  'yellow-blue': 'yellow-blue',
};
