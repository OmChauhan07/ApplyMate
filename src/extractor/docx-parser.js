/**
 * DOCX Resume Parser (local processing via Mammoth.js)
 *
 * Extracts raw text with preserved paragraph breaks and collects embedded
 * hyperlinks (e.g., LinkedIn, GitHub, Portfolio, project links).
 * Never uploads files or logs resume contents.
 */

import mammoth from 'mammoth';

const MIN_TEXT_LENGTH = 20;

/**
 * Extract http(s) URLs from HTML anchor tags produced by Mammoth.
 */
function extractLinksFromHtml(html) {
  if (!html) return [];
  const urls = new Set();

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('a[href]').forEach((anchor) => {
      const href = anchor.getAttribute('href')?.trim();
      if (href && /^https?:\/\//i.test(href)) {
        urls.add(href);
      }
    });
    return Array.from(urls);
  }

  // Fallback for environments without DOMParser (e.g., Node unit tests).
  const hrefRegex = /href=["'](https?:\/\/[^"']+)["']/gi;
  let match;
  while ((match = hrefRegex.exec(html)) !== null) {
    urls.add(match[1].trim());
  }
  return Array.from(urls);
}

/**
 * Extract text and embedded links from a DOCX ArrayBuffer.
 *
 * @param {ArrayBuffer} arrayBuffer
 * @param {(progress: { percent: number, stage: string }) => void} [onProgress]
 * @returns {Promise<{ text: string, links: string[], pageCount: number | null }>}
 */
export async function parseDocxBuffer(arrayBuffer, onProgress) {
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error('The uploaded DOCX file is empty.');
  }

  // DOCX files are ZIP archives starting with PK (0x50 0x4B).
  const header = new Uint8Array(arrayBuffer.slice(0, 2));
  if (header[0] !== 0x50 || header[1] !== 0x4b) {
    throw new Error(
      'Invalid DOCX file. Please upload a standard Word (.docx) document (legacy .doc is not supported).',
    );
  }

  try {
    onProgress?.({ percent: 25, stage: 'Reading DOCX document...' });
    const rawResult = await mammoth.extractRawText({ arrayBuffer });
    const text = (rawResult?.value || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    if (text.replace(/\s+/g, '').length < MIN_TEXT_LENGTH) {
      throw new Error(
        'No extractable text was found in this DOCX file. Please verify the document contains text.',
      );
    }

    onProgress?.({ percent: 60, stage: 'Extracting embedded links...' });
    let links = [];
    try {
      const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
      links = extractLinksFromHtml(htmlResult?.value || '');
    } catch {
      // Non-fatal: continue with raw text if HTML conversion hits an edge case.
    }

    return {
      text,
      links,
      pageCount: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (
      message.includes('No extractable text') ||
      message.includes('Invalid DOCX file') ||
      message.includes('empty')
    ) {
      throw error;
    }

    if (/encrypted|password/i.test(message)) {
      throw new Error(
        'This DOCX file appears to be password-protected or encrypted. Please upload an unlocked copy.',
      );
    }

    throw new Error(
      'Could not read this DOCX file. Make sure it is a valid, uncorrupted Word (.docx) document.',
    );
  }
}
