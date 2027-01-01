/**
 * Stage 4 — Data Normalization
 *
 * Cleans punctuation/whitespace, standardizes URLs, deduplicates arrays
 * case-insensitively, and enforces consistent field shapes across all
 * extracted resume sections.
 */

import { SKILL_CATEGORY_KEYS, createEmptySkillBuckets } from './skill-dictionary.js';

function cleanText(value) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s|•·,;]+|[\s|•·,;]+$/g, '')
    .trim();
}

function cleanPreservedSentence(value) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function dedupeList(items, cleaner = cleanPreservedSentence) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const cleaned = cleaner(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

/**
 * Normalize an http(s) URL string without altering valid path segments.
 */
export function normalizeUrlValue(rawUrl) {
  const trimmed = cleanText(rawUrl).replace(/[),.;:]+$/, '');
  if (!trimmed || /^mailto:/i.test(trimmed)) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function normalizeEducationList(entries) {
  if (!Array.isArray(entries)) return [];
  const seen = new Set();
  const result = [];

  for (const entry of entries) {
    const normalized = {
      degree: cleanText(entry?.degree),
      specialization: cleanText(entry?.specialization),
      institution: cleanText(entry?.institution),
      startYear: cleanText(entry?.startYear),
      endYear: cleanText(entry?.endYear),
      cgpa: cleanText(entry?.cgpa),
    };

    const hasAny = Object.values(normalized).some(Boolean);
    if (!hasAny) continue;

    const sig = JSON.stringify(normalized).toLowerCase();
    if (!seen.has(sig)) {
      seen.add(sig);
      result.push(normalized);
    }
  }

  return result;
}

function normalizeExperienceList(entries) {
  if (!Array.isArray(entries)) return [];
  const seen = new Set();
  const result = [];

  for (const entry of entries) {
    const normalized = {
      jobTitle: cleanText(entry?.jobTitle),
      company: cleanText(entry?.company),
      employmentType: cleanText(entry?.employmentType),
      location: cleanText(entry?.location),
      startDate: cleanText(entry?.startDate),
      endDate: cleanText(entry?.endDate),
      responsibilities: dedupeList(entry?.responsibilities),
      achievements: dedupeList(entry?.achievements),
    };

    const hasAny =
      normalized.jobTitle ||
      normalized.company ||
      normalized.employmentType ||
      normalized.location ||
      normalized.startDate ||
      normalized.endDate ||
      normalized.responsibilities.length > 0 ||
      normalized.achievements.length > 0;
    if (!hasAny) continue;

    const sig = JSON.stringify([
      normalized.jobTitle,
      normalized.company,
      normalized.startDate,
      normalized.endDate,
    ]).toLowerCase();
    if (!seen.has(sig)) {
      seen.add(sig);
      result.push(normalized);
    }
  }

  return result;
}

function normalizeProjectList(entries) {
  if (!Array.isArray(entries)) return [];
  const seen = new Set();
  const result = [];

  for (const entry of entries) {
    const normalized = {
      projectName: cleanText(entry?.projectName),
      description: cleanPreservedSentence(entry?.description),
      technologies: dedupeList(entry?.technologies, cleanText),
      contributions: dedupeList(entry?.contributions),
      projectUrl: normalizeUrlValue(entry?.projectUrl),
    };

    const hasAny =
      normalized.projectName ||
      normalized.description ||
      normalized.technologies.length > 0 ||
      normalized.contributions.length > 0 ||
      normalized.projectUrl;
    if (!hasAny) continue;

    const sig = normalized.projectName.toLowerCase() || normalized.description.toLowerCase();
    if (!seen.has(sig)) {
      seen.add(sig);
      result.push(normalized);
    }
  }

  return result;
}

function normalizeCertificationList(entries) {
  if (!Array.isArray(entries)) return [];
  const seen = new Set();
  const result = [];

  for (const entry of entries) {
    const normalized = {
      certificationName: cleanText(entry?.certificationName),
      issuingOrganization: cleanText(entry?.issuingOrganization),
      completionDate: cleanText(entry?.completionDate),
    };

    if (!normalized.certificationName && !normalized.issuingOrganization && !normalized.completionDate) {
      continue;
    }

    const sig = `${normalized.certificationName}|${normalized.issuingOrganization}`.toLowerCase();
    if (!seen.has(sig)) {
      seen.add(sig);
      result.push(normalized);
    }
  }

  return result;
}

function normalizeSkillsObject(rawSkills) {
  const skills = createEmptySkillBuckets();
  if (!rawSkills || typeof rawSkills !== 'object') return skills;
  for (const key of SKILL_CATEGORY_KEYS) {
    skills[key] = dedupeList(rawSkills[key], cleanText);
  }
  return skills;
}

/**
 * Normalize an extracted raw profile into canonical ApplyMate structure.
 */
export function normalizeExtractedProfile(rawProfile) {
  return {
    fullName: cleanText(rawProfile?.fullName),
    email: cleanText(rawProfile?.email).toLowerCase(),
    phone: cleanText(rawProfile?.phone),
    location: cleanText(rawProfile?.location),
    linkedinUrl: normalizeUrlValue(rawProfile?.linkedinUrl),
    githubUrl: normalizeUrlValue(rawProfile?.githubUrl),
    portfolioUrl: normalizeUrlValue(rawProfile?.portfolioUrl),
    education: normalizeEducationList(rawProfile?.education),
    skills: normalizeSkillsObject(rawProfile?.skills),
    workExperience: normalizeExperienceList(rawProfile?.workExperience),
    projects: normalizeProjectList(rawProfile?.projects),
    certifications: normalizeCertificationList(rawProfile?.certifications),
  };
}
