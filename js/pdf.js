/**
 * Generates a personalised PDF report.
 *
 * Uses pdf-lib, a pure-JavaScript PDF library with no Node-specific
 * dependencies, so it runs fine inside a Cloudflare Worker/Pages
 * Function (unlike most PDF libraries, which expect a filesystem or
 * native bindings).
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const PAGE_WIDTH = 595.28; // A4 in points
const PAGE_HEIGHT = 841.89;
const MARGIN = 64;

// Same ray colours used in css/style.css, so the emailed PDF matches
// the site's own branding rather than introducing a new palette.
const RAY_COLOURS = {
  red: rgb(0.757, 0.267, 0.231), // #c1443b
  yellow: rgb(0.851, 0.643, 0.255), // #d9a441
  blue: rgb(0.247, 0.435, 0.659), // #3f6fa8
  'red-yellow': rgb(0.851, 0.518, 0.243), // between red & yellow
  'red-blue': rgb(0.502, 0.325, 0.502), // between red & blue
  'yellow-blue': rgb(0.376, 0.549, 0.4), // between blue & yellow
};

const REPORT_TITLES = {
  red: 'Your Colour Ray: Red',
  yellow: 'Your Colour Ray: Yellow',
  blue: 'Your Colour Ray: Blue',
  'red-yellow': 'Your Colour Ray: Red / Yellow',
  'red-blue': 'Your Colour Ray: Red / Blue',
  'yellow-blue': 'Your Colour Ray: Yellow / Blue',
};

/** Wrap a string of text to fit within maxWidth, given a font and size. */
function wrapText(text, font, size, maxWidth) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    if (paragraph.trim() === '') {
      lines.push('');
      continue;
    }
    let currentLine = '';
    for (const word of paragraph.split(' ')) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      const width = font.widthOfTextAtSize(candidate, size);
      if (width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = candidate;
      }
    }
    lines.push(currentLine);
  }
  return lines;
}

/**
 * @param {string} reportKey - one of 'red' | 'yellow' | 'blue' | 'orange' | 'violet' | 'green'
 * @param {string} name - visitor's name, merged into the report text
 * @param {string} reportBody - raw report text (with {{name}} placeholders)
 * @returns {Promise<Uint8Array>} the finished PDF's bytes
 */
export async function generateReportPdf(reportKey, name, reportBody) {
  const accent = RAY_COLOURS[reportKey] ?? rgb(0.3, 0.3, 0.3);
  const title = REPORT_TITLES[reportKey] ?? 'Your Colour Ray Report';
  const bodyText = reportBody.replaceAll('{{name}}', name);

  const pdfDoc = await PDFDocument.create();
  const bodyFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const titleFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const contentWidth = PAGE_WIDTH - MARGIN * 2;

  // Accent bar across the top, coloured to match the report's ray.
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 14,
    width: PAGE_WIDTH,
    height: 14,
    color: accent,
  });

  let cursorY = PAGE_HEIGHT - 80;

  page.drawText(title, {
    x: MARGIN,
    y: cursorY,
    size: 22,
    font: titleFont,
    color: rgb(0.1, 0.1, 0.12),
  });
  cursorY -= 40;

  const bodySize = 11;
  const lineHeight = 16;
  const lines = wrapText(bodyText, bodyFont, bodySize, contentWidth);

  for (const line of lines) {
    if (cursorY < MARGIN + lineHeight) {
      // Start a new page, keeping margins consistent.
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - MARGIN;
    }
    page.drawText(line, {
      x: MARGIN,
      y: cursorY,
      size: bodySize,
      font: bodyFont,
      color: rgb(0.15, 0.15, 0.17),
    });
    cursorY -= lineHeight;
  }

  return pdfDoc.save();
}
