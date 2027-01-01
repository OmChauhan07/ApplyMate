/**
 * Resume Parser Orchestrator (5-stage local pipeline)
 *
 * 1. Document parsing       (pdf-parser.js / docx-parser.js)
 * 2. Section detection      (section-detector.js)
 * 3. Information extraction (information-extractor.js + skill-dictionary.js)
 * 4. Data normalization     (normalizer.js)
 * 5. Validation             (validator.js)
 *
 * All processing runs locally inside the extension. Never logs resume data.
 */

import { parsePdfBuffer } from './pdf-parser.js';
import { parseDocxBuffer } from './docx-parser.js';
import { detectSections } from './section-detector.js';
import { extractStructuredData } from './information-extractor.js';
import { normalizeExtractedProfile } from './normalizer.js';
import { validateExtractedProfile } from './validator.js';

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
 * Run Stages 2–5 directly on raw document text and optional embedded links.
 * Reused by both file parsing and automated verification tests.
 *
 * @param {string} rawText
 * @param {string[]} [embeddedLinks]
 * @param {(progress: { percent: number, stage: string }) => void} [onProgress]
 * @returns {{ profile: object, validation: object, detectedHeadings: object[] }}
 */
export function runExtractionPipeline(rawText, embeddedLinks = [], onProgress) {
  onProgress?.({ percent: 72, stage: 'Detecting resume sections...' });
  const sectionedDoc = detectSections(rawText);

  onProgress?.({ percent: 82, stage: 'Extracting structured information...' });
  const { rawProfile, meta } = extractStructuredData(sectionedDoc, embeddedLinks);

  onProgress?.({ percent: 90, stage: 'Normalizing extracted fields...' });
  const profile = normalizeExtractedProfile(rawProfile);

  onProgress?.({ percent: 96, stage: 'Validating extracted profile...' });
  const validation = validateExtractedProfile(profile, meta);

  return {
    profile,
    validation,
    detectedHeadings: sectionedDoc.detectedHeadings,
  };
}

/**
 * Parse a File object locally through all 5 stages and return structured data.
 */
export async function parseResumeFile(file, onProgress) {
  const fileType = validateResumeFile(file);
  onProgress?.({ percent: 5, stage: 'Reading file...' });

  const arrayBuffer = await file.arrayBuffer();

  // Stage 1: Document parsing
  const parsedDoc =
    fileType === 'pdf'
      ? await parsePdfBuffer(arrayBuffer, onProgress)
      : await parseDocxBuffer(arrayBuffer, onProgress);

  // Stages 2–5: Section detection, extraction, normalization, validation
  const { profile, validation, detectedHeadings } = runExtractionPipeline(
    parsedDoc.text,
    parsedDoc.links,
    onProgress,
  );

  onProgress?.({ percent: 100, stage: 'Extraction complete.' });

  const extractedFieldCount = countExtractedFields(profile);

  return {
    fileName: file.name,
    fileType,
    fileSize: file.size,
    pageCount: parsedDoc.pageCount,
    profile,
    validation,
    stats: {
      extractedFieldCount,
      sectionHeadingCount: detectedHeadings.length,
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
  if (Object.values(profile.skills || {}).some((items) => items.length > 0)) count += 1;
  if (profile.workExperience.length > 0) count += 1;
  if (profile.projects.length > 0) count += 1;
  if (profile.certifications.length > 0) count += 1;
  return count;
}
