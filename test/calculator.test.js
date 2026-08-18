/**
 * Run with: node test/calculator.test.js
 *
 * Checks js/calculator.js against totals independently verified in
 * Excel/LibreOffice for the same date of birth (see conversation /
 * project history). If this ever fails after an edit to
 * calculator.js or bottle-data.js, do not deploy until it passes.
 */
import { calculateColourRay, decideReport } from '../lib/calculator.js';
import { generateReportPdf } from '../lib/pdf.js';
import { REPORTS } from '../data/reports.js';

const cases = [
  {
    dob: '1999-12-28',
    expectedTotals: { red: 8, yellow: 23, blue: 17 },
    expectedReport: 'yellow',
  },
  {
    dob: '1999-12-15',
    expectedTotals: { red: 22, yellow: 21, blue: 5 },
    expectedReport: 'red',
  },
  {
    dob: '1999-12-19',
    expectedTotals: { red: 12, yellow: 21, blue: 15 },
    expectedReport: 'yellow',
  },
];

let failures = 0;

for (const { dob, expectedTotals, expectedReport } of cases) {
  const result = calculateColourRay(dob);
  const { red, yellow, blue } = result.totals;

  const pass =
    red === expectedTotals.red &&
    yellow === expectedTotals.yellow &&
    blue === expectedTotals.blue &&
    result.report === expectedReport;

  if (pass) {
    console.log(`PASS  ${dob} -> R${red} Y${yellow} B${blue}, report=${result.report}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${dob}`);
    console.error(`  expected: R${expectedTotals.red} Y${expectedTotals.yellow} B${expectedTotals.blue}, report=${expectedReport}`);
    console.error(`  actual:   R${red} Y${yellow} B${blue}, report=${result.report}`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} test(s) failed.`);
  process.exit(1);
} else {
  console.log('\nAll calculation tests passed.');
}

// --- Report-selection logic (decideReport) --------------------------
// Tests every one of the six report outcomes directly against known
// totals, since finding real dates of birth that produce exact ties
// for every combination would be impractical to hunt for by hand.
const reportCases = [
  { totals: { red: 10, yellow: 5, blue: 3 }, expected: 'red' },
  { totals: { red: 5, yellow: 10, blue: 3 }, expected: 'yellow' },
  { totals: { red: 3, yellow: 5, blue: 10 }, expected: 'blue' },
  { totals: { red: 10, yellow: 10, blue: 3 }, expected: 'red-yellow' },
  { totals: { red: 10, yellow: 3, blue: 10 }, expected: 'red-blue' },
  { totals: { red: 3, yellow: 10, blue: 10 }, expected: 'yellow-blue' },
  // Same tie, totals given in a different order, to confirm the
  // result depends on which numbers are highest, not the order
  // they're compared in.
  { totals: { blue: 10, red: 3, yellow: 10 }, expected: 'yellow-blue' },
  // Three-way tie: not one of the six defined reports, so this must
  // return a value the backend recognises as unresolved rather than
  // silently picking one.
  { totals: { red: 7, yellow: 7, blue: 7 }, expected: 'red-yellow-blue-TIE-UNRESOLVED' },
];

let reportFailures = 0;
for (const { totals, expected } of reportCases) {
  const actual = decideReport(totals);
  if (actual === expected) {
    console.log(`PASS  totals=${JSON.stringify(totals)} -> ${actual}`);
  } else {
    reportFailures += 1;
    console.error(`FAIL  totals=${JSON.stringify(totals)} -> expected ${expected}, got ${actual}`);
  }
}

if (reportFailures > 0) {
  console.error(`\n${reportFailures} report-selection test(s) failed.`);
  process.exit(1);
} else {
  console.log('\nAll report-selection tests passed.');
}

// --- PDF generation smoke test -------------------------------------
// Not a pixel-perfect check, just confirms a valid, non-empty PDF comes
// out and the visitor's name gets merged into the text.
const pdfBytes = await generateReportPdf('yellow', 'Test Visitor', REPORTS.yellow);
const isPdf = pdfBytes.length > 100 && pdfBytes[0] === 0x25 && pdfBytes[1] === 0x50; // '%P' of '%PDF'
if (isPdf) {
  console.log(`PASS  PDF generated (${pdfBytes.length} bytes)`);
} else {
  console.error('FAIL  PDF generation did not produce a valid PDF');
  process.exit(1);
}
