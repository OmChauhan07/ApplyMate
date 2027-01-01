/**
 * Stage 3 — Structured Information Extraction
 *
 * Converts section-segmented resume lines and embedded hyperlinks into raw
 * structured candidate data (personal info, education, categorized skills,
 * work experience, projects, certifications).
 *
 * Leaves uncertain/missing fields blank rather than inventing values.
 * Never logs resume contents.
 */

import { hasBulletMarker, normalizeLineText, stripLeadingBullet, detectSectionHeading } from './section-detector.js';
import {
  extractCategorizedSkills,
  extractProjectTechnologies,
  lookupSkillToken,
} from './skill-dictionary.js';

const MONTH_NAME =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const DATE_RANGE_REGEX = new RegExp(
  `\\b(?:${MONTH_NAME}\\.?\\s+\\d{4}|\\d{1,2}\\/\\d{4}|(?:19|20)\\d{2})\\s*(?:[-–—]|\\bto\\b)\\s*(?:${MONTH_NAME}\\.?\\s+\\d{4}|\\d{1,2}\\/\\d{4}|(?:19|20)\\d{2}|present|current|ongoing|now|expected\\s+\\d{4}|till\\s+date)\\b`,
  'i',
);

const YEAR_RANGE_REGEX =
  /\b((?:19|20)\d{2})\s*(?:[-–—]|\bto\b)\s*((?:19|20)\d{2}|present|current|ongoing|expected\s+\d{4})\b/i;

const SINGLE_YEAR_REGEX = /\b((?:19|20)\d{2})\b/;

const FULL_DATE_TOKEN_REGEX = new RegExp(`\\b(?:${MONTH_NAME}\\.?\\s+)?(?:19|20)\\d{2}\\b`, 'i');

const DEGREE_PREFIX_REGEX =
  /\b(b\.?\s?tech\.?|b\.?\s?e\.?|b\.?\s?sc\.?|b\.?\s?s\.?|b\.?\s?a\.?|bca|bba|b\.?\s?com\.?|m\.?\s?tech\.?|m\.?\s?e\.?|m\.?\s?sc\.?|m\.?\s?s\.?|m\.?\s?a\.?|mca|mba|ph\.?\s?d\.?|doctorate|bachelor(?:'s)?|master(?:'s)?|associate(?:'s)?|diploma|high\s+school(?:\s+diploma)?|higher\s+secondary|hsc|ssc)(?![a-z])/i;

const CGPA_REGEX =
  /\b(?:cgpa|gpa|sgpa|cpi|score|grade)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?(?:\s*\/\s*(?:10(?:\.0)?|4(?:\.0)?|5(?:\.0)?|100))?)\b|\b(\d{1,2}(?:\.\d{1,2})?\s*\/\s*(?:10(?:\.0)?|4(?:\.0)?|5(?:\.0)?))\b|\b(\d{2}(?:\.\d{1,2})?\s*%)\b/i;

const EMPLOYMENT_TYPE_REGEX =
  /\b(internship|intern|full[- ]time|part[- ]time|contract(?:or)?|freelance|apprenticeship|trainee|co[- ]?op)\b/i;

const WORK_MODE_LOCATION_REGEX = /^(?:remote|hybrid|on[- ]?site|work\s+from\s+home|wfh)$/i;

const JOB_TITLE_CUE_REGEX =
  /\b(engineer|developer|intern|analyst|architect|manager|lead|consultant|designer|scientist|researcher|specialist|administrator|associate|coordinator|assistant|programmer|fellow|trainee|founder|co-founder|cto|ceo|qa|tester)\b/i;

const ACHIEVEMENT_CUE_REGEX =
  /\b(increased|reduced|improved|boosted|decreased|saved|achieved|delivered|scaled|accelerated|optimized|cut|grew|generated|won|awarded|ranked|top\s+\d+|led\s+\d+|eliminated|automated\s+\d+)\b|\d+\s*%|\$\s*\d+|\b\d+x\b/i;

const KNOWN_ISSUERS = [
  'Amazon Web Services',
  'AWS Academy',
  'AWS',
  'Google Cloud',
  'Google',
  'Microsoft',
  'Anthropic',
  'OpenAI',
  'Coursera',
  'Udemy',
  'edX',
  'Meta',
  'Oracle',
  'Cisco',
  'IBM',
  'NPTEL',
  'HackerRank',
  'freeCodeCamp',
  'LinkedIn Learning',
  'DeepLearning.AI',
  'Databricks',
  'HashiCorp',
  'CompTIA',
  'Salesforce',
  'MongoDB University',
  'Udacity',
  'Stanford Online',
  'Postman',
  'GitHub',
  'Red Hat',
  'VMware',
  'NVIDIA',
  'Snowflake',
];

const CERT_MODIFIER_REGEX =
  /^(?:graduate|associate|professional|foundational|foundation|specialty|certified|practitioner|specialist|expert|level\s*\d+|badge|track)$/i;

const EXCLUDED_PORTFOLIO_HOSTS = [
  'linkedin.com',
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'mailto:',
  'google.com',
  'docs.google.com',
  'drive.google.com',
  'coursera.org',
  'udemy.com',
  'credly.com',
  'youtube.com',
  'youtu.be',
  'twitter.com',
  'x.com',
  'instagram.com',
  'facebook.com',
  'medium.com',
  'stackoverflow.com',
  'npmjs.com',
  'w3.org',
  'freecodecamp.org',
  'nptel.ac.in',
  'anthropic.com',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractUrls(text) {
  const regex =
    /(?:https?:\/\/|www\.)[^\s<>()"']+|(?:linkedin\.com\/in\/|github\.com\/)[a-zA-Z0-9._\-/]+/gi;
  return (String(text || '').match(regex) || []).map((u) => u.replace(/[),.;:]+$/, ''));
}

function formatNameIfAllCaps(name) {
  if (name === name.toUpperCase() && /[A-Z]{2,}/.test(name)) {
    return name
      .toLowerCase()
      .split(' ')
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
      .join(' ');
  }
  return name;
}

/**
 * Split a range string such as "May 2025 – June 2025" into { start, end }.
 */
function splitDateRange(rawRange) {
  const cleaned = normalizeLineText(rawRange);
  if (!cleaned) return { start: '', end: '' };
  const parts = cleaned.split(/\s*(?:[-–—]|\bto\b)\s*/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { start: parts[0], end: parts.slice(1).join(' ') };
  }
  return { start: '', end: parts[0] || '' };
}

/**
 * Reattach wrapped PDF continuation lines to their preceding bullet point.
 */
function mergeWrappedBullets(lines) {
  const merged = [];

  for (const rawLine of lines) {
    const line = normalizeLineText(rawLine);
    if (!line) continue;

    if (hasBulletMarker(line)) {
      merged.push(`• ${stripLeadingBullet(line)}`);
      continue;
    }

    const prev = merged[merged.length - 1];
    if (prev && hasBulletMarker(prev)) {
      const prevBody = stripLeadingBullet(prev);
      const startsLowercase = /^[a-z]/.test(line);
      const prevIncomplete = !/[.!?]$/.test(prevBody);
      const looksLikeNewHeader =
        DATE_RANGE_REGEX.test(line) ||
        YEAR_RANGE_REGEX.test(line) ||
        line.includes('|') ||
        /^(?:tech(?:\s+stack)?|technologies(?:\s+used)?|stack|built\s+with)\s*:/i.test(line) ||
        (JOB_TITLE_CUE_REGEX.test(line) && line.length <= 60 && !startsLowercase);

      if ((startsLowercase || prevIncomplete) && !looksLikeNewHeader && !/^https?:\/\//i.test(line)) {
        merged[merged.length - 1] = `${prev} ${line}`;
        continue;
      }
    }

    merged.push(line);
  }

  return merged;
}

/* -------------------------------------------------------------------------- */
/* Personal Information                                                        */
/* -------------------------------------------------------------------------- */

function extractFullName(headerLines) {
  for (let i = 0; i < Math.min(headerLines.length, 6); i += 1) {
    const line = headerLines[i];
    if (/@|http|www\.|linkedin\.com|github\.com/i.test(line)) continue;
    if (/\d/.test(line)) continue;
    if (detectSectionHeading(line)) continue;

    const candidate = normalizeLineText(line.split(/[|•·]/)[0]);
    if (!candidate || candidate.length < 3 || candidate.length > 52) continue;

    const words = candidate.split(' ').filter(Boolean);
    if (words.length < 1 || words.length > 4) continue;
    if (!words.every((w) => /^[A-Za-z][A-Za-z'.-]*$/.test(w))) continue;
    if (words.length === 1 && candidate.length < 4) continue;
    if (JOB_TITLE_CUE_REGEX.test(candidate)) continue;
    if (/^(resume|curriculum vitae|cv)$/i.test(candidate)) continue;

    return {
      value: formatNameIfAllCaps(candidate),
      uncertain: i > 1 || words.length === 1,
    };
  }

  return { value: '', uncertain: false };
}

function extractEmail(text) {
  const match = String(text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].trim() : '';
}

function extractPhone(text) {
  const regex =
    /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{2,5})?|\+\d{10,14}|\b\d{10}\b/g;
  const candidates = String(text || '').match(regex) || [];

  for (const raw of candidates) {
    const candidate = raw.trim();
    const digits = candidate.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    if (/^(19|20)\d{2}(19|20)\d{2}$/.test(digits)) continue;
    return candidate;
  }

  return '';
}

function extractLocation(headerLines) {
  for (const line of headerLines.slice(0, 8)) {
    const explicit = line.match(/(?:location|address|city|based\s+in)\s*[:\-]\s*([^|•·]+)/i);
    if (explicit) return normalizeLineText(explicit[1]);

    const parts = line.split(/[|•·]/).map(normalizeLineText);
    for (const part of parts) {
      if (!part || part.length > 48) continue;
      if (/@|http|www\.|linkedin|github/i.test(part)) continue;
      if (/\d{4,}/.test(part)) continue;
      if (JOB_TITLE_CUE_REGEX.test(part)) continue;
      if (DEGREE_PREFIX_REGEX.test(part)) continue;

      if (/^[A-Za-z][A-Za-z .'-]{1,28},\s*[A-Za-z][A-Za-z .'-]{1,24}(?:\s+\d{5,6})?$/.test(part)) {
        return part;
      }
    }
  }
  return '';
}

function toComparableUrl(raw) {
  let value = String(raw || '').trim().replace(/[),.;:]+$/, '');
  if (!value || /^mailto:/i.test(value)) return '';
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    return new URL(value).href.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function extractPersonalLinks(allText, embeddedLinks = [], projectSectionText = '') {
  const seen = new Set();
  const allUrls = [];
  for (const raw of [...embeddedLinks, ...extractUrls(allText)]) {
    const norm = toComparableUrl(raw);
    if (!norm) continue;
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      allUrls.push(norm);
    }
  }

  const projectUrls = new Set(
    extractUrls(projectSectionText)
      .map(toComparableUrl)
      .filter(Boolean)
      .map((u) => u.toLowerCase()),
  );

  let linkedinUrl = '';
  let githubUrl = '';
  let portfolioUrl = '';

  for (const url of allUrls) {
    const lower = url.toLowerCase();
    if (!linkedinUrl && lower.includes('linkedin.com/in/')) {
      linkedinUrl = url;
      continue;
    }
    if (!githubUrl && /^https?:\/\/(?:www\.)?github\.com\/[a-z0-9-]+$/i.test(url)) {
      githubUrl = url;
      continue;
    }
  }

  if (!linkedinUrl) {
    linkedinUrl = allUrls.find((u) => u.toLowerCase().includes('linkedin.com')) || '';
  }
  if (!githubUrl) {
    githubUrl =
      allUrls.find(
        (u) => u.toLowerCase().includes('github.com/') && !projectUrls.has(u.toLowerCase()),
      ) || '';
  }

  for (const url of allUrls) {
    const lower = url.toLowerCase();
    if (url === linkedinUrl || url === githubUrl) continue;
    if (EXCLUDED_PORTFOLIO_HOSTS.some((host) => lower.includes(host))) continue;
    if (projectUrls.has(lower)) continue;
    portfolioUrl = url;
    break;
  }

  return { linkedinUrl, githubUrl, portfolioUrl, allUrls };
}

/* -------------------------------------------------------------------------- */
/* Education                                                                   */
/* -------------------------------------------------------------------------- */

function parseDegreeAndSpecialization(text) {
  const match = text.match(DEGREE_PREFIX_REGEX);
  if (!match) return { degree: '', specialization: '', remaining: text };

  const degree = normalizeLineText(match[0]);
  const startIdx = match.index ?? 0;
  const endIdx = startIdx + match[0].length;
  const before = text.slice(0, startIdx).trim();
  const after = text.slice(endIdx);

  // Extract specialization immediately following the degree (supports with OR without "in"/"of").
  let specialization = '';
  let afterRest = after;

  const specMatch = after.match(
    /^\s*(?:(?:in|of)\s+|[-–—:]\s*|,?\s*)([A-Za-z][A-Za-z &/.'-]{2,56}?)(?=\s*(?:\||•|·|,|–|—|\s-\s|\(|\b(?:cgpa|gpa|sgpa|cpi|score|grade)\b|\b(?:19|20)\d{2}\b|$))/i,
  );

  if (specMatch) {
    const candidate = normalizeLineText(specMatch[1]).replace(/[,;:\-–—]+$/, '').trim();
    const looksLikeInstitution =
      /\b(university|institute|college|school|academy|polytechnic|iit|nit|iiit|bits|campus)\b/i.test(
        candidate,
      );
    const isAllCapsAcronym = /^[A-Z]{3,}$/.test(candidate);
    if (candidate && !looksLikeInstitution && !isAllCapsAcronym) {
      specialization = candidate;
      afterRest = after.slice(specMatch[0].length);
    }
  }

  const remaining = [before, afterRest].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return { degree, specialization, remaining };
}

function splitEducationBlocks(eduLines) {
  const cleanedLines = eduLines.map((l) => stripLeadingBullet(normalizeLineText(l))).filter(Boolean);
  const blocks = [];
  let current = [];

  for (const line of cleanedLines) {
    const hasDegree = DEGREE_PREFIX_REGEX.test(line);
    const hasYearRange = YEAR_RANGE_REGEX.test(line);

    const blockHasDegree = current.some((l) => DEGREE_PREFIX_REGEX.test(l));
    const blockHasYearRange = current.some((l) => YEAR_RANGE_REGEX.test(l));

    if (
      current.length > 0 &&
      ((hasDegree && blockHasDegree) ||
        (hasYearRange && blockHasYearRange && (blockHasDegree || current.length >= 2)))
    ) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) blocks.push(current);
  return blocks;
}

function extractEducationEntries(eduLines) {
  if (!eduLines || eduLines.length === 0) return [];

  const blocks = splitEducationBlocks(eduLines);
  const entries = [];

  for (const block of blocks) {
    let degree = '';
    let specialization = '';
    let institution = '';
    let startYear = '';
    let endYear = '';
    let cgpa = '';
    const institutionCandidates = [];

    for (const line of block) {
      let working = line;

      const cgpaMatch = working.match(CGPA_REGEX);
      if (cgpaMatch && !cgpa) {
        cgpa = normalizeLineText(cgpaMatch[1] || cgpaMatch[2] || cgpaMatch[3]);
        working = working.replace(cgpaMatch[0], ' ');
      }

      const yearRangeMatch = working.match(YEAR_RANGE_REGEX);
      if (yearRangeMatch && !startYear && !endYear) {
        startYear = yearRangeMatch[1].trim();
        endYear = yearRangeMatch[2].trim();
        working = working.replace(yearRangeMatch[0], ' ');
      } else if (!endYear) {
        const singleYear = working.match(SINGLE_YEAR_REGEX);
        if (singleYear) {
          endYear = singleYear[1].trim();
          working = working.replace(singleYear[0], ' ');
        }
      }

      if (!degree && DEGREE_PREFIX_REGEX.test(working)) {
        const parsed = parseDegreeAndSpecialization(working);
        degree = parsed.degree;
        specialization = parsed.specialization;
        working = parsed.remaining;
      }

      // Any remaining meaningful segment inside the Education block is an institution candidate.
      const segments = working
        .split(/[|•·,]+/)
        .map((s) => s.replace(/^[\s\-–—:,;()]+$/, '').replace(/^[\s\-–—:,;]+|[\s\-–—:,;]+$/g, '').trim())
        .filter(
          (s) =>
            s.length >= 2 &&
            /[a-zA-Z]/.test(s) &&
            !/^(?:expected|present|cgpa|gpa|score|grade|percentage)$/i.test(s),
        );

      for (const seg of segments) {
        institutionCandidates.push(seg);
      }
    }

    if (institutionCandidates.length > 0) {
      const explicitInst = institutionCandidates.find((c) =>
        /\b(university|institute|college|school|academy|polytechnic|iit|nit|iiit|bits|campus)\b/i.test(
          c,
        ),
      );
      institution = explicitInst || institutionCandidates[0];
    }

    if (degree || specialization || institution || startYear || endYear || cgpa) {
      entries.push({ degree, specialization, institution, startYear, endYear, cgpa });
    }
  }

  return entries;
}

/* -------------------------------------------------------------------------- */
/* Work Experience                                                             */
/* -------------------------------------------------------------------------- */

function inferEmploymentType(rawText, jobTitle) {
  const match = rawText.match(EMPLOYMENT_TYPE_REGEX) || jobTitle.match(EMPLOYMENT_TYPE_REGEX);
  if (!match) return '';
  const token = match[1].toLowerCase();
  if (token.startsWith('intern')) return 'Internship';
  if (token.startsWith('full')) return 'Full-Time';
  if (token.startsWith('part')) return 'Part-Time';
  if (token.startsWith('contract')) return 'Contract';
  if (token.startsWith('freelance')) return 'Freelance';
  if (token.startsWith('apprentice')) return 'Apprenticeship';
  if (token.startsWith('trainee')) return 'Trainee';
  if (token.startsWith('co')) return 'Co-op';
  return '';
}

function splitExperienceBlocks(rawLines) {
  const lines = mergeWrappedBullets(rawLines);
  const blocks = [];
  let current = [];

  for (const line of lines) {
    const isBullet = hasBulletMarker(line);
    const hasDate = DATE_RANGE_REGEX.test(line);

    if (isBullet) {
      current.push(line);
      continue;
    }

    const blockHasBullets = current.some((l) => hasBulletMarker(l));
    const blockHasDate = current.some((l) => DATE_RANGE_REGEX.test(l));

    if (current.length > 0 && blockHasBullets) {
      blocks.push(current);
      current = [line];
      continue;
    }

    if (current.length > 0 && hasDate && blockHasDate) {
      blocks.push(current);
      current = [line];
      continue;
    }

    current.push(line);
  }

  if (current.length > 0) blocks.push(current);
  return blocks;
}

function extractWorkExperienceEntries(expLines) {
  if (!expLines || expLines.length === 0) return [];

  const blocks = splitExperienceBlocks(expLines);
  const entries = [];

  for (const block of blocks) {
    const headerLines = [];
    const bullets = [];
    let startDate = '';
    let endDate = '';

    for (const line of block) {
      if (hasBulletMarker(line)) {
        bullets.push(stripLeadingBullet(line));
        continue;
      }

      const dateMatch = line.match(DATE_RANGE_REGEX);
      if (dateMatch && !startDate && !endDate) {
        const range = splitDateRange(dateMatch[0]);
        startDate = range.start;
        endDate = range.end;
      }

      headerLines.push(line);
    }

    const rawHeaderCombined = headerLines.join(' | ');
    let jobTitle = '';
    let company = '';
    let location = '';
    const unassignedSegments = [];

    for (const line of headerLines) {
      const lineWithoutDate = line.replace(DATE_RANGE_REGEX, ' ').trim();
      const rawSegments = lineWithoutDate
        .split(/\s*[|•·—–]\s*|\s+-\s+|\s+at\s+/i)
        .map((s) => s.replace(/^[\s,;|]+|[\s,;|]+$/g, '').trim())
        .filter(Boolean);

      const segments = [];
      for (const seg of rawSegments) {
        const commaParts = seg.split(/\s*,\s*/).map((p) => p.trim()).filter(Boolean);
        if (commaParts.length >= 3) {
          segments.push(...commaParts);
        } else if (
          commaParts.length === 2 &&
          (WORK_MODE_LOCATION_REGEX.test(commaParts[1]) || JOB_TITLE_CUE_REGEX.test(commaParts[0]))
        ) {
          segments.push(...commaParts);
        } else {
          segments.push(seg);
        }
      }

      for (const seg of segments) {
        if (!seg) continue;

        if (!location && WORK_MODE_LOCATION_REGEX.test(seg)) {
          location = seg;
          continue;
        }

        if (
          !location &&
          /^[A-Za-z .'-]{2,28},\s*[A-Za-z .'-]{2,24}$/.test(seg) &&
          !JOB_TITLE_CUE_REGEX.test(seg)
        ) {
          location = seg;
          continue;
        }

        if (!jobTitle && JOB_TITLE_CUE_REGEX.test(seg)) {
          jobTitle = seg;
          continue;
        }

        unassignedSegments.push(seg);
      }
    }

    if (unassignedSegments.length > 0) {
      company = unassignedSegments[0];
      if (!location && unassignedSegments.length >= 2) {
        const extraLoc = unassignedSegments[1];
        if (WORK_MODE_LOCATION_REGEX.test(extraLoc) || extraLoc.includes(',')) {
          location = extraLoc;
        }
      }
    }

    const employmentType = inferEmploymentType(rawHeaderCombined, jobTitle);

    const responsibilities = [];
    const achievements = [];
    for (const bullet of bullets) {
      if (ACHIEVEMENT_CUE_REGEX.test(bullet)) {
        achievements.push(bullet);
      } else {
        responsibilities.push(bullet);
      }
    }

    if (
      jobTitle ||
      company ||
      employmentType ||
      location ||
      startDate ||
      endDate ||
      responsibilities.length > 0 ||
      achievements.length > 0
    ) {
      entries.push({
        jobTitle,
        company,
        employmentType,
        location,
        startDate,
        endDate,
        responsibilities,
        achievements,
      });
    }
  }

  return entries;
}

/* -------------------------------------------------------------------------- */
/* Projects                                                                    */
/* -------------------------------------------------------------------------- */

function isTechLabelLine(line) {
  return /^(?:tech(?:\s+stack)?|technologies(?:\s+used)?|tools|stack|built\s+with)\s*[:\-]\s*/i.test(
    line,
  );
}

function isStandaloneDateOrUrlLine(line) {
  return /^https?:\/\/\S+$/i.test(line) || (DATE_RANGE_REGEX.test(line) && line.length <= 36);
}

function isLikelyProjectHeader(line, prevLine) {
  if (hasBulletMarker(line)) return false;
  if (isTechLabelLine(line)) return false;
  if (isStandaloneDateOrUrlLine(line)) return false;
  if (line.length > 120) return false;
  if (line.endsWith('.') && !line.includes('|')) return false;
  if (!prevLine) return true;
  if (hasBulletMarker(prevLine)) return true;
  if (prevLine.endsWith('.') && line.length <= 75) return true;
  return line.includes('|') || line.includes('–') || line.includes('—');
}

function splitProjectBlocks(rawLines) {
  const lines = mergeWrappedBullets(rawLines);
  const blocks = [];
  let current = [];

  for (const line of lines) {
    const prev = current[current.length - 1];
    if (current.length > 0 && isLikelyProjectHeader(line, prev)) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) blocks.push(current);
  return blocks;
}

function extractProjectEntries(projLines, embeddedLinks = []) {
  if (!projLines || projLines.length === 0) return [];

  const blocks = splitProjectBlocks(projLines);
  const normalizedLinks = embeddedLinks.map(toComparableUrl).filter(Boolean);
  const entries = [];

  for (const block of blocks) {
    const header = stripLeadingBullet(block[0]);
    const headerParts = header.split(/\s*[|•·]\s*/).map(normalizeLineText).filter(Boolean);

    let projectName = headerParts[0] || '';
    let projectUrl = '';
    const explicitTechParts = [];

    for (let i = 1; i < headerParts.length; i += 1) {
      const part = headerParts[i];
      const urls = extractUrls(part);
      if (urls.length > 0 && !projectUrl) {
        projectUrl = toComparableUrl(urls[0]);
        continue;
      }
      if (!DATE_RANGE_REGEX.test(part)) {
        explicitTechParts.push(part);
      }
    }

    const parenTechMatch = projectName.match(/\(([^()]{3,60})\)\s*$/);
    if (parenTechMatch) {
      const inner = parenTechMatch[1];
      const hasKnownTech = inner.split(/[,/]/).some((tok) => Boolean(lookupSkillToken(tok.trim())));
      if (hasKnownTech) {
        explicitTechParts.push(inner);
        projectName = projectName.slice(0, parenTechMatch.index).trim();
      }
    }

    const descriptionLines = [];
    const contributions = [];

    for (const rawLine of block.slice(1)) {
      const lineUrls = extractUrls(rawLine);
      if (lineUrls.length > 0 && !projectUrl) {
        projectUrl = toComparableUrl(lineUrls[0]);
      }

      if (isTechLabelLine(rawLine)) {
        explicitTechParts.push(rawLine.replace(/^[^:\-]+[:\-]\s*/, '').trim());
        continue;
      }

      if (hasBulletMarker(rawLine)) {
        contributions.push(stripLeadingBullet(rawLine));
        continue;
      }

      if (!DATE_RANGE_REGEX.test(rawLine) || rawLine.length > 36) {
        const cleaned = normalizeLineText(rawLine.replace(/https?:\/\/\S+/gi, ''));
        if (cleaned) descriptionLines.push(cleaned);
      }
    }

    if (!projectUrl && projectName) {
      const mainTitle = projectName.split(/\s*[–—]\s*/)[0];
      const slug = mainTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (slug.length >= 4) {
        const matched = normalizedLinks.find((link) =>
          link.toLowerCase().replace(/[^a-z0-9]/g, '').includes(slug),
        );
        if (matched) projectUrl = matched;
      }
    }

    const technologies = extractProjectTechnologies(block.join(' '), explicitTechParts);
    const description = descriptionLines.join(' ').trim();

    if (
      projectName ||
      description ||
      technologies.length > 0 ||
      contributions.length > 0 ||
      projectUrl
    ) {
      entries.push({
        projectName,
        description,
        technologies,
        contributions,
        projectUrl,
      });
    }
  }

  return entries;
}

/* -------------------------------------------------------------------------- */
/* Certifications                                                              */
/* -------------------------------------------------------------------------- */

function findKnownIssuer(text) {
  for (const issuer of KNOWN_ISSUERS) {
    const regex = new RegExp(`(?<![a-z0-9])${escapeRegex(issuer)}(?![a-z0-9])`, 'i');
    if (regex.test(text)) {
      return issuer;
    }
  }
  return '';
}

/**
 * Expand comma/semicolon-separated certification titles while keeping standalone
 * credential modifiers (such as "Graduate" in "Graduate, Cloud Developing")
 * attached to the following title.
 */
function expandCertificationList(listText) {
  const rawParts = listText
    .split(/\s*[,;]\s*|\s+\|\s+/)
    .map((p) => normalizeLineText(p).replace(/[.;]+$/, '').trim())
    .filter(Boolean);

  if (rawParts.length <= 1) return rawParts;

  const expanded = [];
  for (let i = 0; i < rawParts.length; i += 1) {
    const part = rawParts[i];
    if (CERT_MODIFIER_REGEX.test(part) && i + 1 < rawParts.length) {
      expanded.push(`${part}, ${rawParts[i + 1]}`);
      i += 1;
    } else {
      expanded.push(part);
    }
  }
  return expanded;
}

function extractCertificationEntries(certLines) {
  if (!certLines || certLines.length === 0) return [];

  const entries = [];
  let activeIssuer = '';

  for (const rawLine of certLines) {
    const isBullet = hasBulletMarker(rawLine);
    const line = stripLeadingBullet(normalizeLineText(rawLine));
    if (!line) continue;

    const dateMatch = line.match(FULL_DATE_TOKEN_REGEX);
    const completionDate = dateMatch ? normalizeLineText(dateMatch[0]) : '';
    const lineWithoutDate = completionDate
      ? normalizeLineText(
          line
            .replace(new RegExp(`\\(\\s*${escapeRegex(completionDate)}\\s*\\)`, 'i'), ' ')
            .replace(dateMatch[0], ' ')
            .replace(/[\s|•·—–\-:,]+$/, ''),
        )
      : line;

    // Standalone issuer heading followed by bullet items.
    const issuerOnlyMatch = KNOWN_ISSUERS.find(
      (iss) => iss.toLowerCase() === lineWithoutDate.replace(/[:\-–—]+$/, '').trim().toLowerCase(),
    );
    if (issuerOnlyMatch && !isBullet) {
      activeIssuer = issuerOnlyMatch;
      continue;
    }

    // Format 1: "Issuer – Cert 1, Cert 2" or "Cert | Issuer"
    const issuerPrefixMatch = lineWithoutDate.match(
      /^([^:|•·–—]+?)\s*(?:[:|•·–—]|\s+-\s+)\s*(.+)$/,
    );
    if (issuerPrefixMatch) {
      const left = normalizeLineText(issuerPrefixMatch[1]);
      const right = normalizeLineText(issuerPrefixMatch[2]);
      const leftIssuer = findKnownIssuer(left);
      const rightIssuer = findKnownIssuer(right);

      if (leftIssuer && !rightIssuer) {
        activeIssuer = '';
        for (const certName of expandCertificationList(right)) {
          entries.push({
            certificationName: certName,
            issuingOrganization: left,
            completionDate,
          });
        }
        continue;
      }

      if (rightIssuer && !leftIssuer) {
        activeIssuer = '';
        for (const certName of expandCertificationList(left)) {
          entries.push({
            certificationName: certName,
            issuingOrganization: right,
            completionDate,
          });
        }
        continue;
      }

      const leftParts = left.split(/\s+/).length;
      if (right.includes(',') && leftParts <= 3) {
        for (const certName of expandCertificationList(right)) {
          entries.push({
            certificationName: certName,
            issuingOrganization: left,
            completionDate,
          });
        }
      } else {
        entries.push({
          certificationName: left,
          issuingOrganization: right,
          completionDate,
        });
      }
      continue;
    }

    // Format 2: bullet under an active issuer heading
    if (isBullet && activeIssuer) {
      for (const certName of expandCertificationList(lineWithoutDate)) {
        entries.push({
          certificationName: certName,
          issuingOrganization: activeIssuer,
          completionDate,
        });
      }
      continue;
    }

    // Format 3: plain single certification line
    const embeddedIssuer = findKnownIssuer(lineWithoutDate);
    entries.push({
      certificationName: lineWithoutDate,
      issuingOrganization: embeddedIssuer || '',
      completionDate,
    });
  }

  return entries;
}

/* -------------------------------------------------------------------------- */
/* Stage 3 Entrypoint                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Extract raw structured resume fields from Stage 2 section output.
 *
 * @param {{ rawText: string, sections: Record<string, string[]> }} sectionedDoc
 * @param {string[]} [embeddedLinks]
 * @returns {{ rawProfile: object, meta: { uncertainName: boolean, uncertainSkills: string[] } }}
 */
export function extractStructuredData(sectionedDoc, embeddedLinks = []) {
  const sections = sectionedDoc?.sections || {};
  const rawText = sectionedDoc?.rawText || '';

  const headerLines = sections.header || [];
  const headerText = headerLines.join('\n');
  const projectText = (sections.projects || []).join('\n');

  const nameResult = extractFullName(headerLines);
  const { linkedinUrl, githubUrl, portfolioUrl } = extractPersonalLinks(
    rawText,
    embeddedLinks,
    projectText,
  );
  const { skills, uncertainTokens } = extractCategorizedSkills(sections.skills || [], rawText);

  const rawProfile = {
    fullName: nameResult.value,
    email: extractEmail(headerText) || extractEmail(rawText),
    phone: extractPhone(headerText) || extractPhone(rawText),
    location: extractLocation(headerLines),
    linkedinUrl,
    githubUrl,
    portfolioUrl,
    education: extractEducationEntries(sections.education || []),
    skills,
    workExperience: extractWorkExperienceEntries(sections.experience || []),
    projects: extractProjectEntries(sections.projects || [], embeddedLinks),
    certifications: extractCertificationEntries(sections.certifications || []),
  };

  return {
    rawProfile,
    meta: {
      uncertainName: nameResult.uncertain,
      uncertainSkills: uncertainTokens,
    },
  };
}
