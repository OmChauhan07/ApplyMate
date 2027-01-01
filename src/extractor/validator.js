/**
 * Stage 5 — Data Validation & Confidence Tracking
 *
 * Inspects normalized extracted profile data and separates confirmed values
 * from uncertain values or missing contextual metadata without inventing data
 * or logging sensitive resume contents.
 */

const EMAIL_VALID_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function extractNumericYear(text) {
  const match = String(text || '').match(/\b((?:19|20)\d{2})\b/);
  return match ? Number(match[1]) : null;
}

/**
 * Validate a normalized extracted profile and report confirmed vs. uncertain fields.
 *
 * @param {object} profile
 * @param {{ uncertainName?: boolean, uncertainSkills?: string[] }} [extractionMeta]
 * @returns {{
 *   isValid: boolean,
 *   confirmedFields: string[],
 *   uncertainFields: Array<{ field: string, reason: string }>,
 *   warnings: string[]
 * }}
 */
export function validateExtractedProfile(profile, extractionMeta = {}) {
  const confirmedFields = [];
  const uncertainFields = [];
  const warnings = [];

  if (!profile || typeof profile !== 'object') {
    return {
      isValid: false,
      confirmedFields,
      uncertainFields,
      warnings: ['No structured profile data was produced.'],
    };
  }

  // Personal info checks
  if (profile.fullName) {
    if (extractionMeta.uncertainName) {
      uncertainFields.push({
        field: 'fullName',
        reason: 'Name was inferred from a lower header line — please double-check.',
      });
    } else {
      confirmedFields.push('fullName');
    }
  }

  if (profile.email) {
    if (EMAIL_VALID_REGEX.test(profile.email)) {
      confirmedFields.push('email');
    } else {
      uncertainFields.push({
        field: 'email',
        reason: 'Email format looks unusual — please verify.',
      });
    }
  }

  if (profile.phone) {
    const digits = profile.phone.replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15) {
      confirmedFields.push('phone');
    } else {
      uncertainFields.push({
        field: 'phone',
        reason: 'Phone number digit count looks unusual — please verify.',
      });
    }
  }

  if (profile.location) confirmedFields.push('location');

  for (const urlField of ['linkedinUrl', 'githubUrl', 'portfolioUrl']) {
    if (!profile[urlField]) continue;
    if (isValidHttpUrl(profile[urlField])) {
      confirmedFields.push(urlField);
    } else {
      uncertainFields.push({
        field: urlField,
        reason: 'Extracted URL could not be validated.',
      });
    }
  }

  // Education checks
  if (profile.education.length > 0) {
    let allEduClear = true;
    profile.education.forEach((edu, index) => {
      const start = extractNumericYear(edu.startYear);
      const end = extractNumericYear(edu.endYear);
      if (start && end && start > end) {
        allEduClear = false;
        uncertainFields.push({
          field: `education[${index}]`,
          reason: 'Start year appears after end year.',
        });
      }
      if (!edu.institution) {
        allEduClear = false;
        uncertainFields.push({
          field: `education[${index}].institution`,
          reason: 'Institution name was not confidently identified.',
        });
      }
      if (!edu.degree) {
        allEduClear = false;
        uncertainFields.push({
          field: `education[${index}].degree`,
          reason: 'Degree name was not confidently identified.',
        });
      }
    });
    if (allEduClear) confirmedFields.push('education');
  }

  // Skills checks
  const totalKnownSkills = Object.entries(profile.skills || {})
    .filter(([key]) => key !== 'other')
    .reduce((sum, [, list]) => sum + list.length, 0);
  if (totalKnownSkills > 0) {
    confirmedFields.push('skills');
  }
  const uncategorizedCount = profile.skills?.other?.length || 0;
  if (uncategorizedCount > 0) {
    uncertainFields.push({
      field: 'skills.other',
      reason: `${uncategorizedCount} skill${uncategorizedCount === 1 ? '' : 's'} preserved under "Other / Uncategorized" for manual review.`,
    });
  }

  // Work Experience checks
  if (profile.workExperience.length > 0) {
    let allExpClear = true;
    profile.workExperience.forEach((exp, index) => {
      if (!exp.company) {
        allExpClear = false;
        uncertainFields.push({
          field: `workExperience[${index}].company`,
          reason: 'Employer name could not be confidently separated.',
        });
      }
      if (!exp.startDate && !exp.endDate) {
        allExpClear = false;
        uncertainFields.push({
          field: `workExperience[${index}].dates`,
          reason: 'Employment dates were not detected.',
        });
      }
    });
    if (allExpClear) confirmedFields.push('workExperience');
  }

  // Projects checks
  if (profile.projects.length > 0) {
    let allProjClear = true;
    profile.projects.forEach((proj, index) => {
      if (!proj.description && proj.contributions.length === 0) {
        allProjClear = false;
        uncertainFields.push({
          field: `projects[${index}]`,
          reason: 'Project description or bullet points were not detected.',
        });
      }
    });
    if (allProjClear) confirmedFields.push('projects');
  }

  // Certifications checks
  if (profile.certifications.length > 0) {
    let allCertClear = true;
    profile.certifications.forEach((cert, index) => {
      if (!cert.issuingOrganization) {
        allCertClear = false;
        uncertainFields.push({
          field: `certifications[${index}].issuingOrganization`,
          reason: 'Issuing organization was not confidently detected.',
        });
      }
    });
    if (allCertClear) confirmedFields.push('certifications');
  }

  if (confirmedFields.length === 0 && uncertainFields.length === 0) {
    warnings.push('No structured fields could be confidently extracted.');
  }

  return {
    isValid: confirmedFields.length > 0 || uncertainFields.length > 0,
    confirmedFields,
    uncertainFields,
    warnings,
  };
}
