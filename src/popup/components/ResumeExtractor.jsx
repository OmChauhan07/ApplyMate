import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parseResumeFile } from '../../extractor/resume-parser.js';
import {
  compareProfiles,
  formatFieldPreview,
  mergeSelectedFields,
  saveProfile,
} from '../../storage/profile.js';
import { ProfileFieldsEditor } from './ProfileForm.jsx';

function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Resume Extractor tab: upload PDF/DOCX locally, review & edit extracted info,
 * resolve conflicts against the saved profile, and save approved updates.
 */
export default function ResumeExtractor({
  savedProfile,
  storageType,
  onProfileSaved,
  incomingFile,
  onIncomingFileHandled,
}) {
  const fileInputRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileMeta, setFileMeta] = useState(null); // { fileType, pageCount, linkCount }
  const [status, setStatus] = useState('idle'); // idle | processing | ready | saving | success | error
  const [statusMessage, setStatusMessage] = useState(
    'Upload a PDF or DOCX resume to extract profile details locally.',
  );
  const [progress, setProgress] = useState({ percent: 0, stage: '' });
  const [extractedDraft, setExtractedDraft] = useState(null);
  const [validation, setValidation] = useState(null);
  const [selectedKeys, setSelectedKeys] = useState(new Set());

  const diff = useMemo(() => {
    if (!extractedDraft) return null;
    return compareProfiles(savedProfile, extractedDraft);
  }, [savedProfile, extractedDraft]);

  useEffect(() => {
    if (!incomingFile?.file) return;
    const fileToProcess = incomingFile.file;
    onIncomingFileHandled?.();
    processFile(fileToProcess);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingFile?.id]);

  async function processFile(file) {
    if (!file) return;

    setSelectedFile(file);
    setFileMeta(null);
    setExtractedDraft(null);
    setValidation(null);
    setSelectedKeys(new Set());
    setStatus('processing');
    setProgress({ percent: 5, stage: 'Validating file...' });
    setStatusMessage('Processing resume locally...');

    try {
      const result = await parseResumeFile(file, (update) => {
        setProgress(update);
      });

      const initialDiff = compareProfiles(savedProfile, result.profile);
      // Pre-select ONLY new fields (empty in saved profile).
      // Conflicts stay unchecked so existing values are never overwritten silently.
      const defaultSelected = new Set(initialDiff.newFields.map((item) => item.key));

      setExtractedDraft(result.profile);
      setValidation(result.validation || null);
      setSelectedKeys(defaultSelected);
      setFileMeta({
        fileType: result.fileType.toUpperCase(),
        pageCount: result.pageCount,
        linkCount: result.stats.linkCount,
      });

      if (result.stats.extractedFieldCount === 0) {
        setStatus('error');
        setStatusMessage(
          'Text was read, but no structured profile fields could be confidently identified. You can fill them manually below.',
        );
      } else {
        setStatus('ready');
        setStatusMessage(
          `Extracted ${result.stats.extractedFieldCount} section${result.stats.extractedFieldCount === 1 ? '' : 's'}. Review edits and choose fields to save below.`,
        );
      }
    } catch (error) {
      setProgress({ percent: 0, stage: '' });
      setStatus('error');
      setStatusMessage(
        error instanceof Error ? error.message : 'Unable to process the uploaded resume.',
      );
    }
  }

  function handleFileInputChange(event) {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  }

  function handleDragOver(event) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(event) {
    event.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  function handleRemoveFile() {
    setSelectedFile(null);
    setFileMeta(null);
    setExtractedDraft(null);
    setValidation(null);
    setSelectedKeys(new Set());
    setProgress({ percent: 0, stage: '' });
    setStatus('idle');
    setStatusMessage('Upload a PDF or DOCX resume to extract profile details locally.');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleToggleKey(key) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function handleSelectAllNew() {
    if (!diff) return;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of diff.newFields) next.add(item.key);
      return next;
    });
  }

  function handleSelectAllConflicts() {
    if (!diff) return;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of diff.conflicts) next.add(item.key);
      return next;
    });
  }

  function handleClearConflicts() {
    if (!diff) return;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of diff.conflicts) next.delete(item.key);
      return next;
    });
  }

  async function handleSaveToProfile() {
    if (!extractedDraft) return;
    const keysToSave = Array.from(selectedKeys);

    if (keysToSave.length === 0) {
      setStatus('error');
      setStatusMessage('Select at least one new or conflicting field to save.');
      return;
    }

    setStatus('saving');
    setStatusMessage('Saving selected fields to Profile Manager...');

    try {
      const merged = mergeSelectedFields(savedProfile, extractedDraft, keysToSave);
      const saved = await saveProfile(merged);
      onProfileSaved(saved.profile, saved.storageType);
      setStatus('success');
      setStatusMessage(
        `Saved ${keysToSave.length} approved field${keysToSave.length === 1 ? '' : 's'} to Profile Manager (${saved.storageType}). Existing unapproved values were preserved.`,
      );
    } catch (error) {
      setStatus('error');
      setStatusMessage(
        error instanceof Error ? error.message : 'Failed to save extracted data to Profile Manager.',
      );
    }
  }

  const bannerVariant =
    status === 'processing' || status === 'saving'
      ? 'loading'
      : status === 'ready'
        ? 'success'
        : status;

  return (
    <div className="module-container">
      <div className="module-header-row">
        <h2 className="module-title">Resume Extractor</h2>
        <span className="storage-pill">{storageType}</span>
      </div>

      <div className={`status-banner status-${bannerVariant}`} role="status">
        <span className="status-dot" aria-hidden="true" />
        <span className="status-text">{statusMessage}</span>
      </div>

      <div
        className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="dropzone-input"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={handleFileInputChange}
        />
        <span className="dropzone-icon" aria-hidden="true">
          ↑
        </span>
        <p className="dropzone-title">
          {selectedFile ? 'Replace resume file' : 'Click or drag & drop resume'}
        </p>
        <p className="dropzone-sub">
          Supports text-based PDF and DOCX (max 10 MB). Processed 100% locally.
        </p>
      </div>

      {selectedFile && (
        <div className="file-card">
          <div className="file-info">
            <span className="file-name" title={selectedFile.name}>
              {selectedFile.name}
            </span>
            <span className="file-meta">
              {formatFileSize(selectedFile.size)}
              {fileMeta ? ` • ${fileMeta.fileType}` : ''}
              {fileMeta?.pageCount ? ` • ${fileMeta.pageCount} page${fileMeta.pageCount === 1 ? '' : 's'}` : ''}
              {fileMeta?.linkCount ? ` • ${fileMeta.linkCount} link${fileMeta.linkCount === 1 ? '' : 's'} found` : ''}
            </span>
          </div>
          <button type="button" className="btn-danger-ghost" onClick={handleRemoveFile}>
            Remove
          </button>
        </div>
      )}

      {status === 'processing' && (
        <div className="progress-wrap" aria-live="polite">
          <div className="progress-header">
            <span>{progress.stage}</span>
            <span>{progress.percent}%</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
      )}

      {extractedDraft && (
        <>
          {validation && (
            <section className="merge-panel" aria-label="Extraction validation summary">
              <div className="module-header-row">
                <h3 className="merge-title">Validation Summary</h3>
                <div className="summary-pills">
                  <span className="merge-tag merge-tag-new">
                    {validation.confirmedFields.length} confirmed
                  </span>
                  {validation.uncertainFields.length > 0 && (
                    <span className="merge-tag merge-tag-conflict">
                      {validation.uncertainFields.length} to verify
                    </span>
                  )}
                </div>
              </div>
              {validation.uncertainFields.length > 0 && (
                <ul className="hint-text" style={{ margin: 0, paddingLeft: '16px' }}>
                  {validation.uncertainFields.map((item, idx) => (
                    <li key={`${item.field}-${idx}`}>
                      <strong>{item.field}:</strong> {item.reason}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className="module-header-row">
            <h3 className="merge-title">Review &amp; Edit Extracted Details</h3>
          </div>

          <ProfileFieldsEditor
            profile={extractedDraft}
            onChange={setExtractedDraft}
            defaultOpenAll={true}
          />

          {diff && (
            <section className="merge-panel" aria-label="Profile merge review">
              <div className="module-header-row">
                <h3 className="merge-title">Save Changes to Profile</h3>
                <span className="section-count-badge">{selectedKeys.size} selected</span>
              </div>

              <p className="merge-subtitle">
                New fields are pre-selected. Conflicting fields stay unchecked until you choose to
                replace your saved value. Missing fields in the resume are preserved.
              </p>

              {(diff.newFields.length > 0 || diff.conflicts.length > 0) ? (
                <>
                  {diff.conflicts.length > 0 && (
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={handleSelectAllNew}
                      >
                        Select New ({diff.newFields.length})
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={handleSelectAllConflicts}
                      >
                        Select Conflicts ({diff.conflicts.length})
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={handleClearConflicts}
                      >
                        Keep Saved
                      </button>
                    </div>
                  )}

                  <div className="merge-list">
                    {diff.newFields.map((item) => (
                      <label className="merge-item" key={item.key}>
                        <input
                          type="checkbox"
                          checked={selectedKeys.has(item.key)}
                          onChange={() => handleToggleKey(item.key)}
                        />
                        <div className="merge-item-body">
                          <div className="merge-item-head">
                            <strong>{item.label}</strong>
                            <span className="merge-tag merge-tag-new">New</span>
                          </div>
                          <span className="merge-diff-line">
                            {formatFieldPreview(item.key, item.extractedValue)}
                          </span>
                        </div>
                      </label>
                    ))}

                    {diff.conflicts.map((item) => (
                      <label className="merge-item merge-item-conflict" key={item.key}>
                        <input
                          type="checkbox"
                          checked={selectedKeys.has(item.key)}
                          onChange={() => handleToggleKey(item.key)}
                        />
                        <div className="merge-item-body">
                          <div className="merge-item-head">
                            <strong>{item.label}</strong>
                            <span className="merge-tag merge-tag-conflict">Conflict</span>
                          </div>
                          <span className="merge-diff-line">
                            <strong>Saved:</strong> {formatFieldPreview(item.key, item.savedValue)}
                          </span>
                          <span className="merge-diff-line">
                            <strong>Extracted:</strong>{' '}
                            {formatFieldPreview(item.key, item.extractedValue)}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <p className="hint-text">
                  All extracted values already match your saved profile.
                </p>
              )}

              <div className="sticky-save-bar">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveToProfile}
                  disabled={status === 'saving' || selectedKeys.size === 0}
                >
                  {status === 'saving' ? 'Saving...' : 'Save to Profile'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-small"
                  onClick={handleRemoveFile}
                >
                  Clear
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
