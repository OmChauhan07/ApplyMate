/**
 * PDF Resume Parser (local processing via PDF.js)
 *
 * Extracts text across multiple pages while preserving approximate line
 * breaks using text item Y coordinates, and collects embedded link annotations.
 * Never uploads files or logs resume contents.
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof pdfWorkerUrl === 'string' && pdfWorkerUrl.length > 0) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

const MIN_TEXT_LENGTH = 20;
const LINE_Y_TOLERANCE = 3;

/**
 * Normalize common Private-Use-Area / symbol bullet glyphs emitted by Word,
 * Google Docs, Canva, and LaTeX PDFs into a standard bullet marker.
 */
function normalizeBulletGlyphs(text) {
  return String(text || '').replace(/^[\uf0b7\uf0a7\uf0d8\uf076\uf0fc\u2023\u2043\u25e6\u25aa\u25cf]/, '•');
}

/**
 * Reconstruct readable lines from PDF.js text items by grouping on Y coordinate
 * and sorting left-to-right within each line.
 */
function reconstructPageLines(items) {
  const rows = [];

  for (const item of items) {
    if (!item || typeof item.str !== 'string') continue;
    const text = normalizeBulletGlyphs(item.str);
    if (!text.trim() && !item.hasEOL) continue;

    const x = Array.isArray(item.transform) ? item.transform[4] : 0;
    const y = Array.isArray(item.transform) ? item.transform[5] : 0;

    let row = rows.find((candidate) => Math.abs(candidate.y - y) <= LINE_Y_TOLERANCE);
    if (!row) {
      row = { y, segments: [] };
      rows.push(row);
    }

    if (text.length > 0) {
      row.segments.push({ x, text, width: item.width || 0 });
    }
  }

  // Sort top-to-bottom (higher PDF Y is higher on the page).
  rows.sort((a, b) => b.y - a.y);

  const lines = rows
    .map((row) => {
      row.segments.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEndX = null;

      for (const seg of row.segments) {
        const piece = seg.text;
        if (prevEndX !== null) {
          const gap = seg.x - prevEndX;
          if (gap > 2 && !line.endsWith(' ') && !piece.startsWith(' ')) {
            line += ' ';
          }
        }
        line += piece;
        prevEndX = seg.x + (seg.width || 0);
      }

      // Ensure a space immediately follows a leading bullet marker.
      return line.replace(/^([•●▪◦‣])(?=\S)/, '$1 ').replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);

  return lines.join('\n');
}

/**
 * Extract text and embedded link URLs from a PDF ArrayBuffer.
 *
 * @param {ArrayBuffer} arrayBuffer
 * @param {(progress: { percent: number, stage: string }) => void} [onProgress]
 * @returns {Promise<{ text: string, links: string[], pageCount: number }>}
 */
export async function parsePdfBuffer(arrayBuffer, onProgress) {
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error('The uploaded PDF file is empty.');
  }

  // Quick header check to reject non-PDF files renamed to .pdf.
  const headerBytes = new Uint8Array(arrayBuffer.slice(0, 5));
  const header = String.fromCharCode(...headerBytes);
  if (!header.startsWith('%PDF-')) {
    throw new Error('Invalid PDF file. The file does not start with a valid PDF header.');
  }

  let loadingTask = null;

  try {
    onProgress?.({ percent: 15, stage: 'Loading PDF document...' });

    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useSystemFonts: true,
    });

    const pdfDocument = await loadingTask.promise;
    const pageCount = pdfDocument.numPages || 0;

    if (pageCount === 0) {
      throw new Error('The uploaded PDF contains no pages.');
    }

    const pageTexts = [];
    const links = new Set();

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const percent = 20 + Math.round((pageNumber / pageCount) * 50);
      onProgress?.({
        percent,
        stage: `Reading PDF page ${pageNumber} of ${pageCount}...`,
      });

      const page = await pdfDocument.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const pageText = reconstructPageLines(textContent.items || []);
      if (pageText) {
        pageTexts.push(pageText);
      }

      // Collect clickable hyperlinks embedded behind text (e.g., LinkedIn, GitHub).
      try {
        const annotations = await page.getAnnotations();
        for (const annotation of annotations || []) {
          if (annotation?.subtype === 'Link' && typeof annotation.url === 'string') {
            links.add(annotation.url.trim());
          }
        }
      } catch {
        // Non-fatal: continue with extracted text if annotations cannot be read.
      }
    }

    const fullText = pageTexts.join('\n\n').trim();
    const nonWhitespaceLength = fullText.replace(/\s+/g, '').length;

    if (nonWhitespaceLength < MIN_TEXT_LENGTH) {
      throw new Error(
        'No extractable text was found in this PDF. Scanned or image-only PDFs are not supported yet — please upload a text-based PDF or DOCX resume.',
      );
    }

    return {
      text: fullText,
      links: Array.from(links),
      pageCount,
    };
  } catch (error) {
    const errorName = error?.name || '';
    const message = error instanceof Error ? error.message : String(error);

    if (errorName === 'PasswordException' || /password/i.test(message)) {
      throw new Error(
        'This PDF is password-protected or encrypted. Please upload an unlocked PDF.',
      );
    }

    if (
      message.includes('No extractable text') ||
      message.includes('Invalid PDF file') ||
      message.includes('empty') ||
      message.includes('no pages')
    ) {
      throw error;
    }

    if (
      errorName === 'InvalidPDFException' ||
      errorName === 'FormatError' ||
      errorName === 'UnexpectedResponseException'
    ) {
      throw new Error('The uploaded PDF appears to be corrupted or unreadable.');
    }

    throw new Error(`Could not parse PDF resume: ${message}`);
  } finally {
    if (loadingTask && typeof loadingTask.destroy === 'function') {
      try {
        await loadingTask.destroy();
      } catch {
        // Ignore cleanup errors.
      }
    }
  }
}
