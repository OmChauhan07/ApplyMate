/**
 * Stage 2 — Section Detection
 *
 * Splits raw document text into ordered section buckets while preserving
 * original line text and bullet markers so downstream extractors maintain
 * full structural context.
 */

const SECTION_PATTERNS = [
  {
    key: 'summary',
    regex:
      /^(?:professional\s+|executive\s+|career\s+)?(?:summary|profile|objective|about(?:\s+me)?|overview)$/i,
  },
  {
    key: 'education',
    regex:
      /^(?:education|academic(?:\s+background|\s+qualifications|\s+history)?|qualifications|academics)$/i,
  },
  {
    key: 'skills',
    regex:
      /^(?:technical\s+skills|skills(?:\s*(?:&|and|\/)\s*(?:tools|technologies|competencies|interests))?|core\s+(?:competencies|skills|technologies)|technologies|tech\s+stack|key\s+skills|areas\s+of\s+expertise)$/i,
  },
  {
    key: 'experience',
    regex:
      /^(?:(?:work|professional|relevant|industry|practical)\s+)?(?:experience|employment(?:\s+history)?|career\s+history|internships?(?:\s*(?:&|and)\s*experience)?)$/i,
  },
  {
    key: 'projects',
    regex:
      /^(?:(?:personal|academic|key|selected|notable|major|featured|software|relevant)\s+)?projects?(?:\s*(?:&|and)\s*(?:research|work))?$/i,
  },
  {
    key: 'certifications',
    regex:
      /^(?:certifications?(?:\s*(?:&|and)\s*(?:licenses?|courses?|training))?|licenses?(?:\s*(?:&|and)\s*certifications?)?|certificates?|courses?(?:\s*(?:&|and)\s*certifications?)?|professional\s+development|training)$/i,
  },
  {
    key: 'achievements',
    regex:
      /^(?:achievements?|awards?(?:\s*(?:&|and)\s*honors?)?|honors?(?:\s*(?:&|and)\s*awards?)?|publications?|extracurricular(?:\s+activities)?|activities|volunteer(?:ing)?|spoken\s+languages|languages|references|interests|hobbies)$/i,
  },
];

export const BULLET_LINE_REGEX = /^[\s]*(?:[•●▪◦‣–—\-*]|\u25cf|\u2022|\u25aa|\u25e6|\u00b7)\s+/;

/**
 * Clean line whitespace without destroying original characters/casing.
 */
export function normalizeLineText(line) {
  return String(line || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Check whether a raw line begins with a bullet marker.
 */
export function hasBulletMarker(line) {
  return BULLET_LINE_REGEX.test(String(line || ''));
}

/**
 * Strip a leading bullet marker while preserving original text content.
 */
export function stripLeadingBullet(line) {
  return String(line || '').replace(BULLET_LINE_REGEX, '').trim();
}

/**
 * Collapse spaced-out uppercase headings such as "E D U C A T I O N" -> "EDUCATION".
 */
function collapseSpacedLetters(text) {
  if (/^(?:[A-Za-z]\s+){3,}[A-Za-z]$/.test(text)) {
    return text.replace(/\s+/g, '');
  }
  return text;
}

/**
 * Detect whether a line is a standalone resume section heading.
 * Returns the canonical section key or null.
 */
export function detectSectionHeading(rawLine) {
  if (!rawLine || hasBulletMarker(rawLine)) return null;

  let line = normalizeLineText(rawLine);
  // Strip optional markdown heading symbols, numbering ("1. "), and trailing colon/dashes.
  line = line.replace(/^#+\s*/, '').replace(/^\d+[.)]\s+/, '').replace(/[:\-–—_|]+$/, '').trim();
  line = collapseSpacedLetters(line);

  if (!line || line.length > 52 || /\.$/.test(line)) return null;

  for (const section of SECTION_PATTERNS) {
    if (section.regex.test(line)) {
      return section.key;
    }
  }
  return null;
}

/**
 * Split raw resume text into labeled section arrays preserving original line text
 * and normalizing bullet prefixes to "• " so downstream parsers reliably recognize bullets.
 *
 * @param {string} rawText
 * @returns {{
 *   rawText: string,
 *   sections: Record<string, string[]>,
 *   detectedHeadings: Array<{ key: string, heading: string, lineIndex: number }>
 * }}
 */
export function detectSections(rawText) {
  const sections = {
    header: [],
    summary: [],
    education: [],
    skills: [],
    experience: [],
    projects: [],
    certifications: [],
    achievements: [],
  };
  const detectedHeadings = [];

  if (!rawText || typeof rawText !== 'string') {
    return { rawText: '', sections, detectedHeadings };
  }

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let currentSection = 'header';

  lines.forEach((rawLine, lineIndex) => {
    const cleaned = normalizeLineText(rawLine);
    if (!cleaned) return;

    const headingKey = detectSectionHeading(rawLine);
    if (headingKey) {
      currentSection = headingKey;
      detectedHeadings.push({ key: headingKey, heading: cleaned, lineIndex });
      return;
    }

    // Handle inline top-level headings like "Technical Skills: Python, React"
    const inlineMatch = cleaned.match(
      /^(technical\s+skills|skills|certifications?|licenses?\s*&\s*certifications?)\s*:\s*(.+)$/i,
    );
    if (inlineMatch && cleaned.length < 220 && currentSection === 'header') {
      const keyWord = inlineMatch[1].toLowerCase();
      if (keyWord.includes('skill')) {
        sections.skills.push(cleaned);
        return;
      }
      if (keyWord.includes('cert') || keyWord.includes('license')) {
        sections.certifications.push(inlineMatch[2].trim());
        return;
      }
    }

    const lineText = hasBulletMarker(rawLine) ? `• ${stripLeadingBullet(rawLine)}` : cleaned;
    sections[currentSection].push(lineText);
  });

  return {
    rawText,
    sections,
    detectedHeadings,
  };
}
