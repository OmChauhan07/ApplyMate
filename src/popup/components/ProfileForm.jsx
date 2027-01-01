import React, { useEffect, useState } from 'react';
import {
  PERSONAL_FIELDS,
  SKILL_CATEGORIES,
  createEmptyProfile,
  normalizeProfile,
  saveProfile,
} from '../../storage/profile.js';

function arrayToLines(items) {
  return Array.isArray(items) ? items.join('\n') : '';
}

function linesToArray(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function arrayToCsv(items) {
  return Array.isArray(items) ? items.join(', ') : '';
}

function csvToArray(text) {
  return String(text || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Collapsible wrapper for profile editor sections.
 */
function CollapsibleSection({ title, count, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="form-section">
      <button
        type="button"
        className="form-section-toggle"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{title}</span>
        {typeof count === 'number' && <span className="section-count-badge">{count}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

/**
 * Reusable editable sections shared by ProfileForm and ResumeExtractor.
 */
export function ProfileFieldsEditor({ profile, onChange, defaultOpenAll = false }) {
  function updatePersonal(key, value) {
    onChange({ ...profile, [key]: value });
  }

  function updateSkillCategory(categoryKey, csvText) {
    onChange({
      ...profile,
      skills: {
        ...profile.skills,
        [categoryKey]: csvToArray(csvText),
      },
    });
  }

  function updateArrayItem(sectionKey, index, field, value) {
    const next = profile[sectionKey].map((item, i) =>
      i === index ? { ...item, [field]: value } : item,
    );
    onChange({ ...profile, [sectionKey]: next });
  }

  function addArrayItem(sectionKey, emptyItem) {
    onChange({ ...profile, [sectionKey]: [...profile[sectionKey], emptyItem] });
  }

  function removeArrayItem(sectionKey, index) {
    onChange({
      ...profile,
      [sectionKey]: profile[sectionKey].filter((_, i) => i !== index),
    });
  }

  const personalCount = PERSONAL_FIELDS.filter((f) => Boolean(profile[f.key])).length;
  const totalSkillsCount = Object.values(profile.skills || {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0,
  );

  return (
    <div className="section-list">
      <CollapsibleSection
        title="Personal Information"
        count={personalCount}
        defaultOpen={true}
      >
        {PERSONAL_FIELDS.map((field) => (
          <div className="input-group" key={field.key}>
            <label className="field-label" htmlFor={`pf-${field.key}`}>
              {field.label}
            </label>
            <input
              id={`pf-${field.key}`}
              className="text-input"
              type={field.type}
              placeholder={field.placeholder}
              value={profile[field.key] || ''}
              onChange={(e) => updatePersonal(field.key, e.target.value)}
            />
          </div>
        ))}
      </CollapsibleSection>

      <CollapsibleSection
        title="Education"
        count={profile.education.length}
        defaultOpen={defaultOpenAll && profile.education.length > 0}
      >
        {profile.education.map((edu, index) => (
          <div className="entry-card" key={`edu-${index}`}>
            <div className="entry-card-header">
              <span>Education #{index + 1}</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => removeArrayItem('education', index)}
              >
                Remove
              </button>
            </div>
            <input
              className="text-input"
              placeholder="Institution name"
              value={edu.institution}
              onChange={(e) => updateArrayItem('education', index, 'institution', e.target.value)}
            />
            <div className="input-row-2">
              <input
                className="text-input"
                placeholder="Degree (e.g., B.Tech)"
                value={edu.degree}
                onChange={(e) => updateArrayItem('education', index, 'degree', e.target.value)}
              />
              <input
                className="text-input"
                placeholder="Specialization"
                value={edu.specialization}
                onChange={(e) =>
                  updateArrayItem('education', index, 'specialization', e.target.value)
                }
              />
            </div>
            <div className="input-row-2">
              <input
                className="text-input"
                placeholder="Start year"
                value={edu.startYear}
                onChange={(e) => updateArrayItem('education', index, 'startYear', e.target.value)}
              />
              <input
                className="text-input"
                placeholder="End year"
                value={edu.endYear}
                onChange={(e) => updateArrayItem('education', index, 'endYear', e.target.value)}
              />
            </div>
            <input
              className="text-input"
              placeholder="CGPA / Percentage (e.g., 8.5/10)"
              value={edu.cgpa}
              onChange={(e) => updateArrayItem('education', index, 'cgpa', e.target.value)}
            />
          </div>
        ))}
        <button
          type="button"
          className="btn-add-entry"
          onClick={() =>
            addArrayItem('education', {
              degree: '',
              specialization: '',
              institution: '',
              startYear: '',
              endYear: '',
              cgpa: '',
            })
          }
        >
          + Add Education
        </button>
      </CollapsibleSection>

      <CollapsibleSection
        title="Technical Skills"
        count={totalSkillsCount}
        defaultOpen={defaultOpenAll && totalSkillsCount > 0}
      >
        <p className="hint-text">Separate skills with commas.</p>
        {SKILL_CATEGORIES.map(({ key, label }) => (
          <div className="input-group" key={key}>
            <label className="field-label" htmlFor={`pf-skill-${key}`}>
              {label}
            </label>
            <input
              id={`pf-skill-${key}`}
              className="text-input"
              placeholder={`e.g., ${key === 'languages' ? 'JavaScript, Python' : label}`}
              value={arrayToCsv(profile.skills[key])}
              onChange={(e) => updateSkillCategory(key, e.target.value)}
            />
          </div>
        ))}
      </CollapsibleSection>

      <CollapsibleSection
        title="Work Experience"
        count={profile.workExperience.length}
        defaultOpen={defaultOpenAll && profile.workExperience.length > 0}
      >
        {profile.workExperience.map((exp, index) => (
          <div className="entry-card" key={`exp-${index}`}>
            <div className="entry-card-header">
              <span>Experience #{index + 1}</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => removeArrayItem('workExperience', index)}
              >
                Remove
              </button>
            </div>
            <div className="input-row-2">
              <input
                className="text-input"
                placeholder="Job title"
                value={exp.jobTitle}
                onChange={(e) => updateArrayItem('workExperience', index, 'jobTitle', e.target.value)}
              />
              <input
                className="text-input"
                placeholder="Company name"
                value={exp.company}
                onChange={(e) => updateArrayItem('workExperience', index, 'company', e.target.value)}
              />
            </div>
            <div className="input-row-2">
              <input
                className="text-input"
                placeholder="Type (e.g., Internship)"
                value={exp.employmentType}
                onChange={(e) =>
                  updateArrayItem('workExperience', index, 'employmentType', e.target.value)
                }
              />
              <input
                className="text-input"
                placeholder="Location (e.g., Remote)"
                value={exp.location}
                onChange={(e) => updateArrayItem('workExperience', index, 'location', e.target.value)}
              />
            </div>
            <div className="input-row-2">
              <input
                className="text-input"
                placeholder="Start date (e.g., May 2025)"
                value={exp.startDate}
                onChange={(e) =>
                  updateArrayItem('workExperience', index, 'startDate', e.target.value)
                }
              />
              <input
                className="text-input"
                placeholder="End date (e.g., June 2025)"
                value={exp.endDate}
                onChange={(e) => updateArrayItem('workExperience', index, 'endDate', e.target.value)}
              />
            </div>
            <textarea
              className="text-area"
              placeholder="Responsibilities (one per line)"
              value={arrayToLines(exp.responsibilities)}
              onChange={(e) =>
                updateArrayItem('workExperience', index, 'responsibilities', linesToArray(e.target.value))
              }
            />
            <textarea
              className="text-area"
              placeholder="Achievements (one per line)"
              value={arrayToLines(exp.achievements)}
              onChange={(e) =>
                updateArrayItem('workExperience', index, 'achievements', linesToArray(e.target.value))
              }
            />
          </div>
        ))}
        <button
          type="button"
          className="btn-add-entry"
          onClick={() =>
            addArrayItem('workExperience', {
              jobTitle: '',
              company: '',
              employmentType: '',
              location: '',
              startDate: '',
              endDate: '',
              responsibilities: [],
              achievements: [],
            })
          }
        >
          + Add Experience
        </button>
      </CollapsibleSection>

      <CollapsibleSection
        title="Projects"
        count={profile.projects.length}
        defaultOpen={defaultOpenAll && profile.projects.length > 0}
      >
        {profile.projects.map((proj, index) => (
          <div className="entry-card" key={`proj-${index}`}>
            <div className="entry-card-header">
              <span>Project #{index + 1}</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => removeArrayItem('projects', index)}
              >
                Remove
              </button>
            </div>
            <input
              className="text-input"
              placeholder="Project name"
              value={proj.projectName}
              onChange={(e) => updateArrayItem('projects', index, 'projectName', e.target.value)}
            />
            <textarea
              className="text-area"
              placeholder="Project description"
              value={proj.description}
              onChange={(e) => updateArrayItem('projects', index, 'description', e.target.value)}
            />
            <input
              className="text-input"
              placeholder="Technologies (comma-separated)"
              value={arrayToCsv(proj.technologies)}
              onChange={(e) =>
                updateArrayItem('projects', index, 'technologies', csvToArray(e.target.value))
              }
            />
            <input
              className="text-input"
              type="url"
              placeholder="Project URL"
              value={proj.projectUrl}
              onChange={(e) => updateArrayItem('projects', index, 'projectUrl', e.target.value)}
            />
            <textarea
              className="text-area"
              placeholder="Key contributions (one per line)"
              value={arrayToLines(proj.contributions)}
              onChange={(e) =>
                updateArrayItem('projects', index, 'contributions', linesToArray(e.target.value))
              }
            />
          </div>
        ))}
        <button
          type="button"
          className="btn-add-entry"
          onClick={() =>
            addArrayItem('projects', {
              projectName: '',
              description: '',
              technologies: [],
              contributions: [],
              projectUrl: '',
            })
          }
        >
          + Add Project
        </button>
      </CollapsibleSection>

      <CollapsibleSection
        title="Certifications"
        count={profile.certifications.length}
        defaultOpen={defaultOpenAll && profile.certifications.length > 0}
      >
        {profile.certifications.map((cert, index) => (
          <div className="entry-card" key={`cert-${index}`}>
            <div className="entry-card-header">
              <span>Certification #{index + 1}</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => removeArrayItem('certifications', index)}
              >
                Remove
              </button>
            </div>
            <input
              className="text-input"
              placeholder="Certification name"
              value={cert.certificationName}
              onChange={(e) =>
                updateArrayItem('certifications', index, 'certificationName', e.target.value)
              }
            />
            <div className="input-row-2">
              <input
                className="text-input"
                placeholder="Issuing organization"
                value={cert.issuingOrganization}
                onChange={(e) =>
                  updateArrayItem('certifications', index, 'issuingOrganization', e.target.value)
                }
              />
              <input
                className="text-input"
                placeholder="Completion date"
                value={cert.completionDate}
                onChange={(e) =>
                  updateArrayItem('certifications', index, 'completionDate', e.target.value)
                }
              />
            </div>
          </div>
        ))}
        <button
          type="button"
          className="btn-add-entry"
          onClick={() =>
            addArrayItem('certifications', {
              certificationName: '',
              issuingOrganization: '',
              completionDate: '',
            })
          }
        >
          + Add Certification
        </button>
      </CollapsibleSection>
    </div>
  );
}

/**
 * Profile Manager tab: loads/edits/saves the user's local Chrome Storage profile.
 */
export default function ProfileForm({ profile, storageType, onProfileSaved }) {
  const [draft, setDraft] = useState(() => normalizeProfile(profile));
  const [status, setStatus] = useState('idle'); // idle | saving | success | error
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    setDraft(normalizeProfile(profile));
  }, [profile]);

  async function handleSave(event) {
    event.preventDefault();
    setStatus('saving');
    setStatusMessage('Saving profile locally...');

    try {
      const result = await saveProfile(draft);
      setDraft(result.profile);
      onProfileSaved(result.profile, result.storageType);
      setStatus('success');
      setStatusMessage('Profile saved locally.');
    } catch (error) {
      setStatus('error');
      setStatusMessage(
        error instanceof Error ? error.message : 'Failed to save profile to Chrome storage.',
      );
    }
  }

  function handleResetDraft() {
    setDraft(normalizeProfile(profile));
    setStatus('idle');
    setStatusMessage('');
  }

  async function handleClearAll() {
    const empty = createEmptyProfile();
    setDraft(empty);
    setStatus('saving');
    try {
      const result = await saveProfile(empty);
      onProfileSaved(result.profile, result.storageType);
      setStatus('success');
      setStatusMessage('Profile cleared.');
    } catch (error) {
      setStatus('error');
      setStatusMessage(error instanceof Error ? error.message : 'Could not clear profile.');
    }
  }

  return (
    <form className="module-container" onSubmit={handleSave}>
      <div className="module-header-row">
        <h2 className="module-title">Profile Manager</h2>
        <span className="storage-pill">{storageType}</span>
      </div>

      {statusMessage && (
        <div
          className={`status-banner status-${status === 'saving' ? 'loading' : status}`}
          role="status"
        >
          <span className="status-dot" aria-hidden="true" />
          <span className="status-text">{statusMessage}</span>
        </div>
      )}

      <ProfileFieldsEditor profile={draft} onChange={setDraft} />

      <div className="sticky-save-bar">
        <button type="submit" className="btn btn-primary" disabled={status === 'saving'}>
          {status === 'saving' ? 'Saving...' : 'Save Profile'}
        </button>
        <button type="button" className="btn btn-secondary btn-small" onClick={handleResetDraft}>
          Reset
        </button>
        <button type="button" className="btn-danger-ghost" onClick={handleClearAll}>
          Clear
        </button>
      </div>
    </form>
  );
}
