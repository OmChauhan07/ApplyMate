/**
 * Profile Storage (Chrome Storage API — local only)
 *
 * Manages the user's reusable job application profile locally using
 * chrome.storage.local (with a localStorage fallback only when running
 * outside the Chrome extension context, e.g. Vite browser preview).
 *
 * Includes seamless migration from legacy ApplyMate profile entries so
 * previously saved records are preserved without data loss.
 * Never logs personal or resume data.
 */

export const PROFILE_STORAGE_KEY = 'applymate_profile_v1';

export const PROFILE_SCHEMA_FIELDS = [
  'fullName',
  'email',
  'phone',
  'location',
  'linkedinUrl',
  'githubUrl',
  'portfolioUrl',
  'education',
  'skills',
  'workExperience',
  'projects',
  'certifications',
];

export const SKILL_CATEGORIES = [
  { key: 'languages', label: 'Programming Languages' },
  { key: 'frontend', label: 'Frontend Technologies' },
  { key: 'backend', label: 'Backend Technologies' },
  { key: 'frameworks', label: 'Frameworks' },
  { key: 'libraries', label: 'Libraries' },
  { key: 'databases', label: 'Databases' },
  { key: 'orm', label: 'ORM' },
  { key: 'tools', label: 'Developer Tools' },
  { key: 'aiFrameworks', label: 'AI Frameworks' },
  { key: 'concepts', label: 'Technical Concepts' },
  { key: 'other', label: 'Other / Uncategorized Skills' },
];

export const PERSONAL_FIELDS = [
  { key: 'fullName', label: 'Full Name', type: 'text', placeholder: 'Jordan Lee' },
  { key: 'email', label: 'Email Address', type: 'email', placeholder: 'jordan@example.com' },
  { key: 'phone', label: 'Phone Number', type: 'tel', placeholder: '+1 555 0100' },
  { key: 'location', label: 'Current Location', type: 'text', placeholder: 'City, State / Country' },
  { key: 'linkedinUrl', label: 'LinkedIn URL', type: 'url', placeholder: 'https://linkedin.com/in/username' },
  { key: 'githubUrl', label: 'GitHub URL', type: 'url', placeholder: 'https://github.com/username' },
  { key: 'portfolioUrl', label: 'Portfolio URL', type: 'url', placeholder: 'https://example.com' },
];

export const FIELD_LABELS = {
  fullName: 'Full Name',
  email: 'Email Address',
  phone: 'Phone Number',
  location: 'Current Location',
  linkedinUrl: 'LinkedIn URL',
  githubUrl: 'GitHub URL',
  portfolioUrl: 'Portfolio URL',
  'skills.languages': 'Programming Languages',
  'skills.frontend': 'Frontend Technologies',
  'skills.backend': 'Backend Technologies',
  'skills.frameworks': 'Frameworks',
  'skills.libraries': 'Libraries',
  'skills.databases': 'Databases',
  'skills.orm': 'ORM',
  'skills.tools': 'Developer Tools',
  'skills.aiFrameworks': 'AI Frameworks',
  'skills.concepts': 'Technical Concepts',
  'skills.other': 'Other / Uncategorized Skills',
  education: 'Education',
  workExperience: 'Work Experience',
  projects: 'Projects',
  certifications: 'Certifications',
};

export const MERGEABLE_FIELD_KEYS = Object.keys(FIELD_LABELS);

/**
 * Create a blank skills object containing all supported categories.
 */
export function createEmptySkills() {
  return {
    languages: [],
    frontend: [],
    backend: [],
    frameworks: [],
    libraries: [],
    databases: [],
    orm: [],
    tools: [],
    aiFrameworks: [],
    concepts: [],
    other: [],
  };
}

/**
 * Create a blank profile with the canonical ApplyMate schema.
 */
export function createEmptyProfile() {
  return {
    fullName: '',
    email: '',
    phone: '',
    location: '',
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    education: [],
    skills: createEmptySkills(),
    workExperience: [],
    projects: [],
    certifications: [],
  };
}

function cleanStringArray(value) {
  if (!value) return [];
  const items = Array.isArray(value) ? value : String(value).split(/[,;\n]/);
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function splitLegacyRange(rangeText) {
  const cleaned = String(rangeText ?? '').trim();
  if (!cleaned) return { start: '', end: '' };
  const parts = cleaned.split(/\s*(?:[-–—]|\bto\b)\s*/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { start: parts[0], end: parts.slice(1).join(' ') };
  }
  return { start: '', end: parts[0] || '' };
}

function normalizeEducation(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const legacyRange = splitLegacyRange(entry?.graduationYear);
      return {
        degree: String(entry?.degree ?? '').trim(),
        specialization: String(entry?.specialization ?? entry?.branch ?? '').trim(),
        institution: String(entry?.institution ?? '').trim(),
        startYear: String(entry?.startYear ?? legacyRange.start).trim(),
        endYear: String(entry?.endYear ?? legacyRange.end).trim(),
        cgpa: String(entry?.cgpa ?? entry?.score ?? '').trim(),
      };
    })
    .filter(
      (entry) =>
        entry.degree ||
        entry.specialization ||
        entry.institution ||
        entry.startYear ||
        entry.endYear ||
        entry.cgpa,
    );
}

function normalizeExperience(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const legacyRange = splitLegacyRange(entry?.duration);
      const jobTitle = String(entry?.jobTitle ?? entry?.title ?? '').trim();
      return {
        jobTitle,
        company: String(entry?.company ?? '').trim(),
        employmentType: String(entry?.employmentType ?? '').trim(),
        location: String(entry?.location ?? '').trim(),
        startDate: String(entry?.startDate ?? legacyRange.start).trim(),
        endDate: String(entry?.endDate ?? legacyRange.end).trim(),
        responsibilities: cleanStringArray(entry?.responsibilities),
        achievements: cleanStringArray(entry?.achievements),
      };
    })
    .filter(
      (entry) =>
        entry.jobTitle ||
        entry.company ||
        entry.employmentType ||
        entry.location ||
        entry.startDate ||
        entry.endDate ||
        entry.responsibilities.length > 0 ||
        entry.achievements.length > 0,
    );
}

function normalizeProjects(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => ({
      projectName: String(entry?.projectName ?? entry?.name ?? '').trim(),
      description: String(entry?.description ?? '').trim(),
      technologies: cleanStringArray(entry?.technologies),
      contributions: cleanStringArray(entry?.contributions),
      projectUrl: String(entry?.projectUrl ?? entry?.url ?? '').trim(),
    }))
    .filter(
      (entry) =>
        entry.projectName ||
        entry.description ||
        entry.technologies.length > 0 ||
        entry.contributions.length > 0 ||
        entry.projectUrl,
    );
}

function normalizeCertifications(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => ({
      certificationName: String(entry?.certificationName ?? entry?.name ?? '').trim(),
      issuingOrganization: String(entry?.issuingOrganization ?? entry?.issuer ?? '').trim(),
      completionDate: String(entry?.completionDate ?? entry?.date ?? '').trim(),
    }))
    .filter((entry) => entry.certificationName || entry.issuingOrganization || entry.completionDate);
}

/**
 * Ensure any partial or legacy profile object conforms to the full schema.
 */
export function normalizeProfile(rawProfile) {
  const empty = createEmptyProfile();
  if (!rawProfile || typeof rawProfile !== 'object') {
    return empty;
  }

  const skills = createEmptySkills();
  if (rawProfile.skills && typeof rawProfile.skills === 'object' && !Array.isArray(rawProfile.skills)) {
    for (const { key } of SKILL_CATEGORIES) {
      skills[key] = cleanStringArray(rawProfile.skills[key]);
    }
  } else if (Array.isArray(rawProfile.skills) || typeof rawProfile.skills === 'string') {
    skills.other = cleanStringArray(rawProfile.skills);
  }

  return {
    fullName: String(rawProfile.fullName ?? '').trim(),
    email: String(rawProfile.email ?? '').trim(),
    phone: String(rawProfile.phone ?? '').trim(),
    location: String(rawProfile.location ?? '').trim(),
    linkedinUrl: String(rawProfile.linkedinUrl ?? '').trim(),
    githubUrl: String(rawProfile.githubUrl ?? '').trim(),
    portfolioUrl: String(rawProfile.portfolioUrl ?? '').trim(),
    education: normalizeEducation(rawProfile.education),
    skills,
    workExperience: normalizeExperience(rawProfile.workExperience),
    projects: normalizeProjects(rawProfile.projects),
    certifications: normalizeCertifications(rawProfile.certifications),
  };
}

/**
 * Read a mergeable field value from a normalized profile using its dot key.
 */
export function getProfileFieldValue(profile, fieldKey) {
  if (fieldKey.startsWith('skills.')) {
    const category = fieldKey.slice('skills.'.length);
    return profile.skills?.[category] ?? [];
  }
  return profile[fieldKey];
}

/**
 * Return a copy of `profile` with `fieldKey` replaced by `value`.
 */
function setProfileFieldValue(profile, fieldKey, value) {
  if (fieldKey.startsWith('skills.')) {
    const category = fieldKey.slice('skills.'.length);
    return {
      ...profile,
      skills: {
        ...profile.skills,
        [category]: cleanStringArray(value),
      },
    };
  }
  return {
    ...profile,
    [fieldKey]: value,
  };
}

/**
 * Determine whether a field value counts as empty.
 */
export function isFieldValueEmpty(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Produce a canonical string representation for comparing saved vs. extracted values.
 */
function serializeFieldValue(value) {
  if (typeof value === 'string') {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
  }
  if (Array.isArray(value)) {
    return JSON.stringify(value).toLowerCase();
  }
  return JSON.stringify(value ?? '');
}

/**
 * Format a field value as a concise human-readable preview string.
 */
export function formatFieldPreview(fieldKey, value) {
  if (isFieldValueEmpty(value)) return 'Empty';
  if (typeof value === 'string') return value;
  if (fieldKey.startsWith('skills.')) return value.join(', ');
  if (fieldKey === 'education') {
    return value
      .map((e) => {
        const years = [e.startYear, e.endYear].filter(Boolean).join('–');
        return [e.degree, e.specialization, e.institution, years, e.cgpa]
          .filter(Boolean)
          .join(' • ');
      })
      .filter(Boolean)
      .join(' | ');
  }
  if (fieldKey === 'workExperience') {
    return value
      .map((e) => {
        const dates = [e.startDate, e.endDate].filter(Boolean).join('–');
        return [e.jobTitle, e.company, e.location, dates].filter(Boolean).join(' • ');
      })
      .filter(Boolean)
      .join(' | ');
  }
  if (fieldKey === 'projects') {
    return value
      .map((p) => p.projectName || p.description.slice(0, 48))
      .filter(Boolean)
      .join(' | ');
  }
  if (fieldKey === 'certifications') {
    return value
      .map((c) =>
        [c.certificationName, c.issuingOrganization, c.completionDate]
          .filter(Boolean)
          .join(' — '),
      )
      .filter(Boolean)
      .join(' | ');
  }
  return `${value.length} item${value.length === 1 ? '' : 's'}`;
}

/**
 * Compare a saved profile against an extracted profile to identify:
 * - newFields: empty in saved, populated in extracted
 * - conflicts: populated in both, with different values
 * - unchangedFields: identical in both (or empty in extracted)
 */
export function compareProfiles(savedRaw, extractedRaw) {
  const saved = normalizeProfile(savedRaw);
  const extracted = normalizeProfile(extractedRaw);

  const newFields = [];
  const conflicts = [];
  const unchangedFields = [];

  for (const key of MERGEABLE_FIELD_KEYS) {
    const savedVal = getProfileFieldValue(saved, key);
    const extractedVal = getProfileFieldValue(extracted, key);

    const savedEmpty = isFieldValueEmpty(savedVal);
    const extractedEmpty = isFieldValueEmpty(extractedVal);

    if (extractedEmpty) {
      unchangedFields.push({ key, label: FIELD_LABELS[key], savedValue: savedVal });
      continue;
    }

    if (savedEmpty) {
      newFields.push({ key, label: FIELD_LABELS[key], extractedValue: extractedVal });
      continue;
    }

    if (serializeFieldValue(savedVal) === serializeFieldValue(extractedVal)) {
      unchangedFields.push({ key, label: FIELD_LABELS[key], savedValue: savedVal });
    } else {
      conflicts.push({
        key,
        label: FIELD_LABELS[key],
        savedValue: savedVal,
        extractedValue: extractedVal,
      });
    }
  }

  return { newFields, conflicts, unchangedFields };
}

/**
 * Merge only explicitly approved fields from extractedProfile into savedProfile.
 * Any field not listed in selectedKeys retains its existing saved value.
 */
export function mergeSelectedFields(savedRaw, extractedRaw, selectedKeys) {
  let merged = normalizeProfile(savedRaw);
  const extracted = normalizeProfile(extractedRaw);
  const approvedSet = new Set(selectedKeys);

  for (const key of MERGEABLE_FIELD_KEYS) {
    if (!approvedSet.has(key)) continue;
    const extractedVal = getProfileFieldValue(extracted, key);
    if (isFieldValueEmpty(extractedVal)) continue;
    merged = setProfileFieldValue(merged, key, extractedVal);
  }

  return normalizeProfile(merged);
}

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
}

/**
 * Load the saved profile from chrome.storage.local.
 * Returns { profile, storageType }.
 */
export async function loadProfile() {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(PROFILE_STORAGE_KEY);
    return {
      profile: normalizeProfile(result[PROFILE_STORAGE_KEY]),
      storageType: 'chrome.storage.local',
    };
  }

  // Fallback for running the popup UI outside Chrome's extension runtime.
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    return {
      profile: normalizeProfile(raw ? JSON.parse(raw) : null),
      storageType: 'localStorage-preview',
    };
  } catch {
    return {
      profile: createEmptyProfile(),
      storageType: 'localStorage-preview',
    };
  }
}

/**
 * Save the profile to chrome.storage.local.
 * Returns { profile, storageType }.
 */
export async function saveProfile(profileData) {
  const normalized = normalizeProfile(profileData);

  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: normalized });
    return { profile: normalized, storageType: 'chrome.storage.local' };
  }

  window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  return { profile: normalized, storageType: 'localStorage-preview' };
}
