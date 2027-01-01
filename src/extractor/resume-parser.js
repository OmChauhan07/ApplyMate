/**
 * Resume Parser Orchestrator
 *
 * Validates uploaded files, dispatches to the PDF or DOCX parser,
 * runs structured information extraction, and reports progress.
 * All processing runs locally inside the extension.
 */

import { parsePdfBuffer } from './pdf-parser.js';
import { parseDocxBuffer } from './docx-parser.js';
import { extractResumeInformation } from './information-extractor.js';

export const SUPPORTED_EXTENSIONS = ['.pdf', '.docx'];
export const MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const PDF_MIME_TYPES = new Set(['application/pdf']);
const DOCX_MIME_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

/**
 * Determine resume file type ('pdf' | 'docx') from filename and MIME type.
 */
export function detectResumeFileType(file) {
  const name = (file?.name || '').toLowerCase().trim();
  const mime = (file?.type || '').toLowerCase().trim();

  if (name.endsWith('.pdf') || PDF_MIME_TYPES.has(mime)) {
    return 'pdf';
  }
  if (name.endsWith('.docx') || DOCX_MIME_TYPES.has(mime)) {
    return 'docx';
  }
  return null;
}

/**
 * Validate file presence, format, and size.
 */
export function validateResumeFile(file) {
  if (!file) {
    throw new Error('Please choose a PDF or DOCX resume file.');
  }

  const fileType = detectResumeFileType(file);
  if (!fileType) {
    throw new Error('Unsupported file format. Please upload a .pdf or .docx file.');
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }

  if (file.size > MAX_RESUME_SIZE_BYTES) {
    throw new Error('File is too large. Please upload a resume smaller than 10 MB.');
  }

  return fileType;
}

/**
 * Parse a File object locally and return structured resume data.
 *
 * @param {File} file
 * @param {(progress: { percent: number, stage: string }) => void} [onProgress]
 * @returns {Promise<{
 *   fileName: string,
 *   fileType: 'pdf' | 'docx',
 *   fileSize: number,
 *   pageCount: number | null,
 *   profile: object,
 *   stats: { extractedFieldCount: number, linkCount: number }
 * }>}
 */
export async function parseResumeFile(file, onProgress) {
  const fileType = validateResumeFile(file);
  onProgress?.({ percent: 5, stage: 'Reading file...' });

  const arrayBuffer = await file.arrayBuffer();

  const parsedDoc =
    fileType === 'pdf'
      ? await parsePdfBuffer(arrayBuffer, onProgress)
      : await parseDocxBuffer(arrayBuffer, onProgress);

  onProgress?.({ percent: 80, stage: 'Extracting structured resume information...' });

  const profile = extractResumeInformation(parsedDoc.text, parsedDoc.links);

  onProgress?.({ percent: 100, stage: 'Extraction complete.' });

  const extractedFieldCount = countExtractedFields(profile);

  return {
    fileName: file.name,
    fileType,
    fileSize: file.size,
    pageCount: parsedDoc.pageCount,
    profile,
    stats: {
      extractedFieldCount,
      linkCount: parsedDoc.links.length,
    },
  };
}

/**
 * Count how many profile fields/sections contain extracted data.
 */
function countExtractedFields(profile) {
  let count = 0;
  const personalKeys = [
    'fullName',
    'email',
    'phone',
    'location',
    'linkedinUrl',
    'githubUrl',
    'portfolioUrl',
  ];
  for (const key of personalKeys) {
    if (profile[key]) count += 1;
  }
  if (profile.education.length > 0) count += 1;
  if (Object.values(profile.skills).some((items) => items.length > 0)) count += 1;
  if (profile.workExperience.length > 0) count += 1;
  if (profile.projects.length > 0) count += 1;
  if (profile.certifications.length > 0) count += 1;
  return count;
}
