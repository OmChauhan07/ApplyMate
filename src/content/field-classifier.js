/**
 * Rule-Based Field Classifier & Profile Mapper (Phase 4)
 *
 * Analyzes multiple HTML metadata signals (autocomplete, type, label, ARIA label,
 * placeholder, name, id, data-testid) rather than relying on a single attribute,
 * then maps classified fields to the user's locally saved ApplyMate profile.
 *
 * Never logs personal or profile data.
 */

export const FIELD_TYPE_LABELS = {
  fullName: 'Full Name',
  firstName: 'First Name',
  lastName: 'Last Name',
  email: 'Email Address',
  phone: 'Phone Number',
  location: 'Location',
  city: 'City',
  linkedinUrl: 'LinkedIn URL',
  githubUrl: 'GitHub URL',
  portfolioUrl: 'Portfolio URL',
  educationDegree: 'Degree / Education',
  educationSpecialization: 'Specialization / Major',
  educationInstitution: 'Institution / University',
  educationGraduationYear: 'Graduation Year',
  educationCgpa: 'CGPA / GPA',
  educationSummary: 'Education Summary',
  skills: 'Technical Skills',
  workExperienceSummary: 'Work Experience',
  currentTitle: 'Job Title',
  currentCompany: 'Company',
  projects: 'Projects',
  certifications: 'Certifications',
  resumeUpload: 'Resume Upload (Manual)',
  unknown: 'Unmatched',
};

/**
 * Weighted multi-signal rules.
 * Scores combine across matching attributes so fields need strong evidence
 * to be classified as high/medium confidence.
 */
const CLASSIFICATION_RULES = [
  {
    fieldType: 'resumeUpload',
    types: ['file'],
    patterns: [/\bresume\b/i, /\bcv\b/i, /curriculum\s*vitae/i, /upload.*document/i],
    negative: [/photo/i, /avatar/i, /image/i, /picture/i, /headshot/i, /cover\s*letter/i],
  },
  {
    fieldType: 'email',
    types: ['email'],
    autocomplete: ['email'],
    patterns: [/\be[- ]?mail\b/i, /email\s*address/i],
    negative: [/emergency/i, /referee/i, /reference/i, /manager/i, /recruiter/i],
  },
  {
    fieldType: 'phone',
    types: ['tel'],
    autocomplete: ['tel', 'tel-national'],
    patterns: [/\bphone\b/i, /\bmobile\b/i, /\btelephone\b/i, /\bcontact\s*(?:no|number)\b/i, /\bcell\b/i],
    negative: [/emergency/i, /referee/i, /reference/i, /extension/i, /ext\b/i],
  },
  {
    fieldType: 'linkedinUrl',
    autocomplete: [],
    patterns: [/\blinkedin\b/i],
    negative: [],
  },
  {
    fieldType: 'githubUrl',
    autocomplete: [],
    patterns: [/\bgithub\b/i],
    negative: [],
  },
  {
    fieldType: 'portfolioUrl',
    types: ['url'],
    autocomplete: ['url'],
    patterns: [/\bportfolio\b/i, /personal\s*(?:site|website|url|link)/i, /\bwebsite\b/i, /\bhomepage\b/i],
    negative: [/linkedin/i, /github/i, /twitter/i, /company/i, /employer/i, /project/i],
  },
  {
    fieldType: 'firstName',
    autocomplete: ['given-name'],
    patterns: [/\bfirst\s*name\b/i, /\bgiven\s*name\b/i, /\bfname\b/i, /\bfore\s*name\b/i],
    negative: [/emergency/i, /reference/i, /father/i, /mother/i],
  },
  {
    fieldType: 'lastName',
    autocomplete: ['family-name'],
    patterns: [/\blast\s*name\b/i, /\bfamily\s*name\b/i, /\bsurname\b/i, /\blname\b/i],
    negative: [/emergency/i, /reference/i, /father/i, /mother/i],
  },
  {
    fieldType: 'fullName',
    autocomplete: ['name'],
    patterns: [/\bfull\s*name\b/i, /\byour\s*name\b/i, /\bcandidate\s*name\b/i, /\bapplicant\s*name\b/i, /^name$/i],
    negative: [
      /first/i, /last/i, /middle/i, /user/i, /company/i, /employer/i, /organization/i,
      /school/i, /college/i, /university/i, /institution/i, /project/i, /cert/i,
      /emergency/i, /reference/i, /referee/i, /file/i, /domain/i, /manager/i, /preferred/i,
    ],
  },
  {
    fieldType: 'city',
    autocomplete: ['address-level2'],
    patterns: [/\bcity\b/i, /\btown\b/i],
    negative: [/university/i, /college/i, /company/i, /preferred/i],
  },
  {
    fieldType: 'location',
    autocomplete: ['street-address', 'address-line1'],
    patterns: [/\bcurrent\s*location\b/i, /\blocation\b/i, /\baddress\b/i, /\bwhere\s+are\s+you\s+based\b/i, /\bresiding\b/i],
    negative: [/work\s*auth/i, /authorized/i, /relocat/i, /office/i, /email/i, /url/i],
  },
  {
    fieldType: 'educationCgpa',
    patterns: [/\bcgpa\b/i, /\bgpa\b/i, /\bsgpa\b/i, /\bgrade\s*point\b/i, /\bpercentage\b/i],
    negative: [],
  },
  {
    fieldType: 'educationGraduationYear',
    patterns: [/\bgrad(?:uation)?\s*year\b/i, /\bpassing\s*year\b/i, /\byear\s*of\s*completion\b/i, /\bend\s*year\b/i],
    negative: [/birth/i, /experience/i, /years\s*of\s*exp/i],
  },
  {
    fieldType: 'educationSpecialization',
    patterns: [/\bspecialization\b/i, /\bbranch\b/i, /\bmajor\b/i, /\bfield\s*of\s*study\b/i, /\bdiscipline\b/i],
    negative: [],
  },
  {
    fieldType: 'educationInstitution',
    patterns: [/\buniversity\b/i, /\bcollege\b/i, /\binstitution\b/i, /\bschool\s*name\b/i, /\balma\s*mater\b/i],
    negative: [/high\s*school/i],
  },
  {
    fieldType: 'educationDegree',
    patterns: [/\bhighest\s*education\b/i, /\beducation\s*level\b/i, /\bdegree\b/i, /\bqualification\b/i, /\beducation\b/i],
    negative: [/year/i, /university/i, /college/i, /institution/i, /cgpa/i, /gpa/i, /branch/i, /major/i],
  },
  {
    fieldType: 'skills',
    patterns: [/\btechnical\s*skills\b/i, /\bskills\b/i, /\btech\s*stack\b/i, /\bcore\s*competencies\b/i, /\btechnologies\b/i],
    negative: [/years/i, /rating/i, /proficiency/i],
  },
  {
    fieldType: 'projects',
    patterns: [/\bnotable\s*projects?\b/i, /\bproject\s*(?:description|details|summary)\b/i, /\bprojects?\b/i, /\bkey\s*projects?\b/i],
    negative: [/url/i, /link/i, /github/i, /role/i],
  },
  {
    fieldType: 'certifications',
    patterns: [/\bcertifications?\b/i, /\blicenses?\s*&\s*cert/i, /\bcertificates?\b/i],
    negative: [],
  },
  {
    fieldType: 'currentTitle',
    autocomplete: ['organization-title'],
    patterns: [/\bcurrent\s*(?:title|role|position)\b/i, /\bjob\s*title\b/i, /\bdesignation\b/i, /\brole\b/i],
    negative: [/desired/i, /target/i, /preferred/i, /applying/i],
  },
  {
    fieldType: 'currentCompany',
    autocomplete: ['organization'],
    patterns: [/\bcurrent\s*(?:company|employer|organization)\b/i, /\bcompany\s*name\b/i, /\bemployer\b/i],
    negative: [/website/i, /url/i, /size/i, /reference/i],
  },
  {
    fieldType: 'workExperienceSummary',
    patterns: [/\bwork\s*experience\b/i, /\bemployment\s*history\b/i, /\bexperience\s*(?:summary|details|description)\b/i, /\brelevant\s*experience\b/i],
    negative: [/years/i, /salary/i, /how\s+many/i, /number\s+of/i, /level/i],
  },
];

const DEGREE_ALIASES = [
  { key: 'phd', patterns: [/\bph\.?\s?d\.?(?![a-z])/i, /\bdoctorate\b/i, /\bdoctoral\b/i] },
  {
    key: 'masters',
    patterns: [/\bm\.?\s?tech\.?(?![a-z])/i, /\bm\.?\s?e\.?(?![a-z])/i, /\bm\.?\s?sc\.?(?![a-z])/i, /\bm\.?\s?s\.?(?![a-z])/i, /\bm\.?\s?a\.?(?![a-z])/i, /\bmca\b/i, /\bmba\b/i, /\bmaster(?:'s)?\b/i, /\bgraduate\b/i],
  },
  {
    key: 'bachelors',
    patterns: [/\bb\.?\s?tech\.?(?![a-z])/i, /\bb\.?\s?e\.?(?![a-z])/i, /\bb\.?\s?sc\.?(?![a-z])/i, /\bb\.?\s?s\.?(?![a-z])/i, /\bb\.?\s?a\.?(?![a-z])/i, /\bbca\b/i, /\bbba\b/i, /\bb\.?\s?com\.?(?![a-z])/i, /\bbachelor(?:'s)?\b/i, /\bundergraduate\b/i],
  },
  { key: 'associate', patterns: [/\bassociate(?:'s)?\b/i] },
  { key: 'diploma', patterns: [/\bdiploma\b/i] },
];

/**
 * Convert camelCase, snake_case, and kebab-case identifiers into readable words.
 */
function tokenizeIdentifier(raw) {
  return String(raw || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function textMatchesAny(text, regexList) {
  if (!text || !regexList || regexList.length === 0) return false;
  return regexList.some((regex) => regex.test(text));
}

/**
 * Score a single field against a classification rule using weighted HTML signals.
 */
function scoreRule(field, rule) {
  const labelText = tokenizeIdentifier(field.label);
  const ariaText = tokenizeIdentifier(field.ariaLabel);
  const placeholderText = tokenizeIdentifier(field.placeholder);
  const nameText = tokenizeIdentifier(field.name);
  const idText = tokenizeIdentifier(field.id);
  const testIdText = tokenizeIdentifier(field.dataTestId);
  const dataLabelText = tokenizeIdentifier(field.dataLabel);
  const autocompleteVal = String(field.autocomplete || '').trim().toLowerCase();
  const fieldType = String(field.type || '').trim().toLowerCase();

  // Check negative cues across primary human-readable attributes.
  const combinedCheck = [labelText, ariaText, nameText, idText, placeholderText].filter(Boolean).join(' ');
  if (rule.negative?.length && textMatchesAny(combinedCheck, rule.negative)) {
    return { score: 0, signals: [] };
  }

  let score = 0;
  const signals = [];

  if (rule.autocomplete?.includes(autocompleteVal)) {
    score += 55;
    signals.push(`autocomplete:${autocompleteVal}`);
  }

  if (rule.types?.includes(fieldType)) {
    // type="file" is strong for resumeUpload only when paired or unambiguous;
    // type="url" is weaker than linkedin/github keywords.
    if (fieldType === 'file') {
      score += 45;
      signals.push('type:file');
    } else if (fieldType === 'url') {
      score += 20;
      signals.push('type:url');
    } else {
      score += 45;
      signals.push(`type:${fieldType}`);
    }
  }

  if (textMatchesAny(labelText, rule.patterns)) {
    score += 40;
    signals.push('label');
  }
  if (textMatchesAny(ariaText, rule.patterns)) {
    score += 32;
    signals.push('aria-label');
  }
  if (textMatchesAny(dataLabelText, rule.patterns)) {
    score += 30;
    signals.push('data-label');
  }
  if (textMatchesAny(nameText, rule.patterns)) {
    score += 28;
    signals.push('name');
  }
  if (textMatchesAny(idText, rule.patterns)) {
    score += 22;
    signals.push('id');
  }
  if (textMatchesAny(testIdText, rule.patterns)) {
    score += 18;
    signals.push('data-testid');
  }
  if (textMatchesAny(placeholderText, rule.patterns)) {
    score += 16;
    signals.push('placeholder');
  }

  // Avoid classifying a plain text input for workExperienceSummary when it's clearly a textarea vs numeric years field.
  if (rule.fieldType === 'workExperienceSummary' && field.tag === 'input' && fieldType === 'number') {
    return { score: 0, signals: [] };
  }
  if (rule.fieldType === 'educationDegree' && field.tag === 'textarea') {
    // Textarea labelled "Education" maps better to educationSummary than a short degree.
    return { score: 0, signals: [] };
  }

  return { score, signals };
}

/**
 * Classify a single extracted form field using weighted multi-signal analysis.
 */
export function classifyField(field) {
  // Never misclassify checkboxes/radios as text personal fields (e.g., "I confirm...").
  if (field.type === 'checkbox' || field.type === 'radio') {
    return {
      fieldType: 'unknown',
      fieldTypeLabel: FIELD_TYPE_LABELS.unknown,
      confidence: 'none',
      score: 0,
      matchedSignals: [],
    };
  }

  // Special case: textarea labeled simply "Education" should map to educationSummary.
  const labelAndName = `${tokenizeIdentifier(field.label)} ${tokenizeIdentifier(field.name)} ${tokenizeIdentifier(field.id)}`;
  if (field.tag === 'textarea' && /\beducation\b/i.test(labelAndName)) {
    return {
      fieldType: 'educationSummary',
      fieldTypeLabel: FIELD_TYPE_LABELS.educationSummary,
      confidence: 'high',
      score: 70,
      matchedSignals: ['tag:textarea', 'label/name'],
    };
  }

  // File input always surfaces as resumeUpload when resume/cv cue matches or it's the only file upload cue.
  let best = { fieldType: 'unknown', score: 0, signals: [] };

  for (const rule of CLASSIFICATION_RULES) {
    // Don't classify non-file inputs as resumeUpload.
    if (rule.fieldType === 'resumeUpload' && field.type !== 'file') continue;

    const result = scoreRule(field, rule);
    if (result.score > best.score) {
      best = {
        fieldType: rule.fieldType,
        score: result.score,
        signals: result.signals,
      };
    }
  }

  // Avoid matching generic url input solely from type="url" if linkedin/github failed.
  if (best.fieldType === 'portfolioUrl' && best.signals.length === 1 && best.signals[0] === 'type:url') {
    best = { fieldType: 'unknown', score: 0, signals: [] };
  }

  let confidence = 'none';
  if (best.score >= 55) confidence = 'high';
  else if (best.score >= 28) confidence = 'medium';
  else if (best.score > 0) confidence = 'low';

  if (confidence === 'none' || confidence === 'low') {
    return {
      fieldType: 'unknown',
      fieldTypeLabel: FIELD_TYPE_LABELS.unknown,
      confidence,
      score: best.score,
      matchedSignals: best.signals,
    };
  }

  return {
    fieldType: best.fieldType,
    fieldTypeLabel: FIELD_TYPE_LABELS[best.fieldType] || FIELD_TYPE_LABELS.unknown,
    confidence,
    score: best.score,
    matchedSignals: best.signals,
  };
}

/* -------------------------------------------------------------------------- */
/* Profile Value Mapping                                                       */
/* -------------------------------------------------------------------------- */

function formatSkillsForField(skills) {
  if (!skills) return '';
  if (typeof skills === 'string') return skills.trim();
  if (Array.isArray(skills)) return skills.filter(Boolean).join(', ');
  const seen = new Set();
  const list = [];
  for (const items of Object.values(skills)) {
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const trimmed = String(item || '').trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(trimmed);
      }
    }
  }
  return list.join(', ');
}

function formatEducationSummary(education) {
  if (!Array.isArray(education) || education.length === 0) return '';
  return education
    .map((e) => {
      const years = [e.startYear, e.endYear].filter(Boolean).join('–');
      const title = [e.degree, e.specialization].filter(Boolean).join(' in ');
      return [title, e.institution, years, e.cgpa ? `CGPA: ${e.cgpa}` : '']
        .filter(Boolean)
        .join(' | ');
    })
    .filter(Boolean)
    .join('\n');
}

function formatExperienceSummary(workExperience) {
  if (!Array.isArray(workExperience) || workExperience.length === 0) return '';
  return workExperience
    .map((exp) => {
      const dates = [exp.startDate, exp.endDate].filter(Boolean).join(' – ');
      const header = [exp.jobTitle, exp.company, exp.location, dates].filter(Boolean).join(' | ');
      const bullets = [...(exp.responsibilities || []), ...(exp.achievements || [])]
        .map((b) => `- ${b}`)
        .join('\n');
      return bullets ? `${header}\n${bullets}` : header;
    })
    .filter(Boolean)
    .join('\n\n');
}

function formatProjectsSummary(projects) {
  if (!Array.isArray(projects) || projects.length === 0) return '';
  return projects
    .map((proj) => {
      const tech = Array.isArray(proj.technologies) && proj.technologies.length
        ? `Tech: ${proj.technologies.join(', ')}`
        : '';
      const lines = [
        proj.projectName || '',
        proj.description || '',
        tech,
        proj.projectUrl || '',
        ...(proj.contributions || []).map((c) => `- ${c}`),
      ].filter(Boolean);
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

function formatCertificationsSummary(certifications) {
  if (!Array.isArray(certifications) || certifications.length === 0) return '';
  return certifications
    .map((c) =>
      [c.certificationName, c.issuingOrganization, c.completionDate]
        .filter(Boolean)
        .join(' — '),
    )
    .filter(Boolean)
    .join('\n');
}

/**
 * Resolve the value to autofill from the user's saved profile for a classified fieldType.
 */
export function resolveProfileValue(fieldType, profile) {
  if (!profile || typeof profile !== 'object') return '';

  const firstEdu = Array.isArray(profile.education) ? profile.education[0] : null;
  const firstExp = Array.isArray(profile.workExperience) ? profile.workExperience[0] : null;
  const fullName = String(profile.fullName || '').trim();
  const nameParts = fullName ? fullName.split(/\s+/) : [];

  switch (fieldType) {
    case 'fullName':
      return fullName;
    case 'firstName':
      return nameParts[0] || '';
    case 'lastName':
      return nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
    case 'email':
      return String(profile.email || '').trim();
    case 'phone':
      return String(profile.phone || '').trim();
    case 'location':
      return String(profile.location || '').trim();
    case 'city': {
      const loc = String(profile.location || '').trim();
      return loc ? loc.split(',')[0].trim() : '';
    }
    case 'linkedinUrl':
      return String(profile.linkedinUrl || '').trim();
    case 'githubUrl':
      return String(profile.githubUrl || '').trim();
    case 'portfolioUrl':
      return String(profile.portfolioUrl || '').trim();
    case 'educationDegree':
      return firstEdu?.degree || '';
    case 'educationSpecialization':
      return firstEdu?.specialization || firstEdu?.branch || '';
    case 'educationInstitution':
      return firstEdu?.institution || '';
    case 'educationGraduationYear':
      return firstEdu?.endYear || firstEdu?.graduationYear || '';
    case 'educationCgpa':
      return firstEdu?.cgpa || firstEdu?.score || '';
    case 'educationSummary':
      return formatEducationSummary(profile.education);
    case 'skills':
      return formatSkillsForField(profile.skills);
    case 'workExperienceSummary':
      return formatExperienceSummary(profile.workExperience);
    case 'currentTitle':
      return firstExp?.jobTitle || firstExp?.title || '';
    case 'currentCompany':
      return firstExp?.company || '';
    case 'projects':
      return formatProjectsSummary(profile.projects);
    case 'certifications':
      return formatCertificationsSummary(profile.certifications);
    default:
      return '';
  }
}

function getDegreeAliasKey(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return null;
  for (const group of DEGREE_ALIASES) {
    if (group.patterns.some((p) => p.test(cleaned))) {
      return group.key;
    }
  }
  return null;
}

/**
 * Find the best matching <option> inside a <select> dropdown for a mapped value.
 * Returns the option object or null if no confident match exists.
 */
export function findBestSelectOption(options, rawValue, fieldType) {
  if (!Array.isArray(options) || options.length === 0 || !rawValue) return null;
  const target = String(rawValue).trim().toLowerCase();
  const normalizedOptions = options.map((opt) => ({
    ...opt,
    label: String(opt.label || opt.textContent || '').trim(),
  }));
  const enabled = normalizedOptions.filter((opt) => !opt.disabled && (opt.value || opt.label));

  // 1. Exact value or label match
  const exact = enabled.find(
    (opt) =>
      String(opt.value || '').trim().toLowerCase() === target ||
      String(opt.label || '').trim().toLowerCase() === target,
  );
  if (exact) return exact;

  // 2. Degree alias matching (e.g., B.Tech -> Bachelor's Degree)
  if (fieldType === 'educationDegree') {
    const targetAlias = getDegreeAliasKey(rawValue);
    if (targetAlias) {
      const aliasMatch = enabled.find(
        (opt) =>
          getDegreeAliasKey(opt.label) === targetAlias ||
          getDegreeAliasKey(opt.value) === targetAlias,
      );
      if (aliasMatch) return aliasMatch;
    }
  }

  // 3. Safe substring match (ignore generic placeholder options like "Select...")
  const candidates = enabled.filter((opt) => !/^select\b|^choose\b|^--/i.test(opt.label));
  const sub = candidates.find((opt) => {
    const lbl = String(opt.label || '').toLowerCase();
    const val = String(opt.value || '').toLowerCase();
    return (
      (lbl.length >= 2 && (lbl.includes(target) || target.includes(lbl))) ||
      (val.length >= 2 && (val.includes(target) || target.includes(val)))
    );
  });
  return sub || null;
}

/**
 * Classify all extracted form fields and attach safe mapping metadata
 * (without returning raw sensitive profile values in diagnostic logs).
 */
export function classifyAndMapFields(fields, profile = null) {
  if (!Array.isArray(fields)) return [];

  return fields.map((field) => {
    const classification = classifyField(field);
    const isFileUpload = field.type === 'file' || classification.fieldType === 'resumeUpload';
    const rawValue = isFileUpload ? '' : resolveProfileValue(classification.fieldType, profile);
    const hasProfileValue = Boolean(rawValue && String(rawValue).trim().length > 0);

    let matchedOptionLabel = '';
    let matchedOptionValue = '';
    let selectOptionFound = true;

    if (field.tag === 'select' && hasProfileValue) {
      const bestOption = findBestSelectOption(field.options || [], rawValue, classification.fieldType);
      if (bestOption) {
        matchedOptionLabel = bestOption.label;
        matchedOptionValue = bestOption.value;
      } else {
        selectOptionFound = false;
      }
    }

    let canAutofill = false;
    let statusHint = 'unmatched';
    let skipReason = '';

    if (isFileUpload) {
      statusHint = 'manual';
      skipReason = 'File upload requires manual selection.';
    } else if (field.disabled || field.readOnly) {
      statusHint = 'disabled';
      skipReason = field.disabled ? 'Field is disabled.' : 'Field is read-only.';
    } else if (!field.isVisible) {
      statusHint = 'hidden';
      skipReason = 'Field is not visible.';
    } else if (classification.fieldType === 'unknown') {
      statusHint = 'unmatched';
      skipReason = 'Could not confidently classify field.';
    } else if (!hasProfileValue) {
      statusHint = 'missing_profile';
      skipReason = 'No saved value in Profile Manager.';
    } else if (field.tag === 'select' && !selectOptionFound) {
      statusHint = 'no_option';
      skipReason = 'No matching dropdown option found.';
    } else if (field.hasValue) {
      canAutofill = true;
      statusHint = 'existing';
      skipReason = 'Field already has a value.';
    } else {
      canAutofill = true;
      statusHint = 'ready';
    }

    return {
      ...field,
      fieldType: classification.fieldType,
      fieldTypeLabel: classification.fieldTypeLabel,
      confidence: classification.confidence,
      confidenceScore: classification.score,
      matchedSignals: classification.matchedSignals,
      hasProfileValue,
      matchedOptionLabel,
      matchedOptionValue,
      canAutofill,
      statusHint,
      skipReason,
    };
  });
}

/**
 * Backward-compatible alias for earlier placeholder imports.
 */
export function classifyFields(fields, profile = null) {
  return classifyAndMapFields(fields, profile);
}
