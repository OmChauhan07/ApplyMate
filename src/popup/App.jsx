import React, { useEffect, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import FieldList from './components/FieldList.jsx';
import ProfileForm from './components/ProfileForm.jsx';
import ResumeExtractor from './components/ResumeExtractor.jsx';
import { createEmptyProfile, loadProfile } from '../storage/profile.js';

const RESTRICTED_URL_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'edge://',
  'about:',
  'devtools://',
  'https://chrome.google.com/webstore',
  'https://chromewebstore.google.com',
];

/**
 * Check whether Chrome blocks content scripts from running on a given URL.
 */
function isRestrictedUrl(url) {
  if (!url) return false;
  return RESTRICTED_URL_PREFIXES.some((prefix) => url.startsWith(prefix));
}

/**
 * Send a message to the active tab's content script.
 * If the tab was open before the extension loaded, inject content.js once and retry.
 */
async function sendToContentScript(tabId, payload) {
  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const missingReceiver =
      message.includes('Receiving end does not exist') ||
      message.includes('Could not establish connection');

    if (!missingReceiver) {
      throw error;
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });

    return await chrome.tabs.sendMessage(tabId, payload);
  }
}

const THEME_STORAGE_KEY = 'applymate_theme';

function getInitialTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors.
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const quickFileInputRef = useRef(null);
  const [theme, setTheme] = useState(getInitialTheme);
  const [activeTabView, setActiveTabView] = useState('scanner'); // scanner | profile | extractor
  const [isQuickDragging, setIsQuickDragging] = useState(false);
  const [pendingResumeFile, setPendingResumeFile] = useState(null);

  // Shared profile state backed by chrome.storage.local
  const [savedProfile, setSavedProfile] = useState(() => createEmptyProfile());
  const [storageType, setStorageType] = useState('chrome.storage.local');

  // Form Scanner & Autofill state
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [statusMessage, setStatusMessage] = useState(
    'Click Auto Fill to populate matching fields, or Inspect to preview first.',
  );
  const [scanResult, setScanResult] = useState(null);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [hasHighlights, setHasHighlights] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors.
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ [THEME_STORAGE_KEY]: theme }).catch(() => {});
    }
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local
        .get(THEME_STORAGE_KEY)
        .then((result) => {
          if (!mounted) return;
          const stored = result[THEME_STORAGE_KEY];
          if (stored === 'dark' || stored === 'light') {
            setTheme(stored);
          }
        })
        .catch(() => {});
    }
    loadProfile()
      .then((result) => {
        if (!mounted) return;
        setSavedProfile(result.profile);
        setStorageType(result.storageType);
      })
      .catch(() => {
        // Leave empty profile state on read failure; user can still edit/save.
      });
    return () => {
      mounted = false;
    };
  }, []);

  function handleToggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  function queueResumeForExtraction(file) {
    if (!file) return;
    setPendingResumeFile({ file, id: `${Date.now()}-${Math.random()}` });
    setActiveTabView('extractor');
    if (quickFileInputRef.current) {
      quickFileInputRef.current.value = '';
    }
  }

  function handleQuickFileChange(event) {
    const file = event.target.files?.[0];
    if (file) queueResumeForExtraction(file);
  }

  function handleQuickDragOver(event) {
    event.preventDefault();
    setIsQuickDragging(true);
  }

  function handleQuickDragLeave(event) {
    event.preventDefault();
    setIsQuickDragging(false);
  }

  function handleQuickDrop(event) {
    event.preventDefault();
    setIsQuickDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) queueResumeForExtraction(file);
  }

  function handleProfileSaved(updatedProfile, nextStorageType) {
    setSavedProfile(updatedProfile);
    if (nextStorageType) {
      setStorageType(nextStorageType);
    }
  }

  async function getValidActiveTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs) {
      setStatus('error');
      setStatusMessage('Chrome extension APIs are unavailable in this preview.');
      return null;
    }

    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!activeTab || typeof activeTab.id !== 'number') {
      setStatus('error');
      setStatusMessage('Could not find an active browser tab.');
      return null;
    }

    if (isRestrictedUrl(activeTab.url)) {
      setStatus('error');
      setStatusMessage(
        'Browser internal pages cannot be inspected. Open a regular webpage or local HTML form.',
      );
      return null;
    }

    return activeTab;
  }

  function handleTabError(error) {
    const message = error instanceof Error ? error.message : 'Unexpected communication error.';
    setStatus('error');
    setStatusMessage(
      message.includes('file://') || message.includes('Cannot access')
        ? 'Access denied on this page. For local HTML files, enable "Allow access to file URLs" in chrome://extensions.'
        : message,
    );
  }

  async function handleInspectClick() {
    setStatus('loading');
    setStatusMessage('Extracting and classifying form fields...');

    try {
      const activeTab = await getValidActiveTab();
      if (!activeTab) return;

      const response = await sendToContentScript(activeTab.id, {
        type: 'EXTRACT_FIELDS',
        profile: savedProfile,
      });

      if (!response || !response.ok) {
        setStatus('error');
        setStatusMessage(response?.error || 'Content script did not return field metadata.');
        return;
      }

      setScanResult(response.data);
      setStatus('success');
      const readyCount = response.data.fields.filter((f) => f.statusHint === 'ready').length;
      setStatusMessage(
        `Inspected ${response.data.fieldCount} field${response.data.fieldCount === 1 ? '' : 's'} (${response.data.requiredCount} required, ${readyCount} ready to fill).`,
      );
    } catch (error) {
      handleTabError(error);
    }
  }

  async function handleAutoFillClick() {
    setStatus('loading');
    setStatusMessage('Classifying and filling matching form fields...');

    try {
      const activeTab = await getValidActiveTab();
      if (!activeTab) return;

      const response = await sendToContentScript(activeTab.id, {
        type: 'AUTOFILL_FIELDS',
        profile: savedProfile,
        overwriteExisting,
        highlightFields: true,
      });

      if (!response || !response.ok) {
        setStatus('error');
        setStatusMessage(response?.error || 'Autofill did not complete.');
        return;
      }

      setScanResult(response.data);
      setHasHighlights(true);
      const s = response.data.summary;
      setStatus('success');
      setStatusMessage(
        `Filled ${s.filledCount} field${s.filledCount === 1 ? '' : 's'}` +
          (s.missingRequiredCount ? ` • ${s.missingRequiredCount} required missing` : '') +
          (s.skippedExistingCount ? ` • ${s.skippedExistingCount} existing kept` : '') +
          (s.manualCount ? ` • ${s.manualCount} manual` : '') +
          '.',
      );
    } catch (error) {
      handleTabError(error);
    }
  }

  async function handleClearHighlights() {
    try {
      const activeTab = await getValidActiveTab();
      if (!activeTab) return;
      await sendToContentScript(activeTab.id, { type: 'CLEAR_HIGHLIGHTS' });
      setHasHighlights(false);
      setStatus('idle');
      setStatusMessage('Removed review highlights from the page.');
    } catch (error) {
      handleTabError(error);
    }
  }

  function handleClear() {
    if (hasHighlights) {
      handleClearHighlights();
    }
    setScanResult(null);
    setStatus('idle');
    setStatusMessage('Click Auto Fill to populate matching fields, or Inspect to preview first.');
  }

  return (
    <div className="popup">
      <Header theme={theme} onToggleTheme={handleToggleTheme} />

      {activeTabView !== 'extractor' && (
        <section
          className={`quick-resume-bar ${isQuickDragging ? 'quick-resume-bar-dragging' : ''}`}
          aria-label="Quick resume upload"
          onDragOver={handleQuickDragOver}
          onDragLeave={handleQuickDragLeave}
          onDrop={handleQuickDrop}
        >
          <input
            ref={quickFileInputRef}
            type="file"
            className="dropzone-input"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleQuickFileChange}
          />
          <div className="quick-resume-text">
            <p className="quick-resume-title">Resume Extractor</p>
            <p className="quick-resume-sub">
              Drop or upload a PDF/DOCX to auto-extract profile details locally.
            </p>
          </div>
          <button
            type="button"
            className="quick-resume-btn"
            onClick={() => quickFileInputRef.current?.click()}
          >
            Upload Resume
          </button>
        </section>
      )}

      <nav className="tab-nav" aria-label="ApplyMate sections">
        <button
          type="button"
          className={`tab-btn ${activeTabView === 'scanner' ? 'tab-btn-active' : ''}`}
          aria-pressed={activeTabView === 'scanner'}
          onClick={() => setActiveTabView('scanner')}
        >
          Form Scanner
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTabView === 'profile' ? 'tab-btn-active' : ''}`}
          aria-pressed={activeTabView === 'profile'}
          onClick={() => setActiveTabView('profile')}
        >
          Profile
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTabView === 'extractor' ? 'tab-btn-active' : ''}`}
          aria-pressed={activeTabView === 'extractor'}
          onClick={() => setActiveTabView('extractor')}
        >
          Resume Extractor
        </button>
      </nav>

      <main className="main">
        {activeTabView === 'scanner' && (
          <>
            <div className={`status-banner status-${status}`} role="status">
              <span className="status-dot" aria-hidden="true" />
              <span className="status-text">{statusMessage}</span>
            </div>

            <div className="actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAutoFillClick}
                disabled={status === 'loading'}
              >
                {status === 'loading' ? 'Working...' : 'Auto Fill'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleInspectClick}
                disabled={status === 'loading'}
              >
                Inspect
              </button>
              {scanResult && (
                <button type="button" className="btn btn-secondary btn-small" onClick={handleClear}>
                  Clear
                </button>
              )}
            </div>

            <div className="scanner-options-row">
              <label className="checkbox-option">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                <span>Overwrite existing field values</span>
              </label>
              {hasHighlights && (
                <button
                  type="button"
                  className="link-btn-muted"
                  onClick={handleClearHighlights}
                >
                  Clear Highlights
                </button>
              )}
            </div>

            <p className="phase-note">
              Review filled and highlighted fields before submitting. ApplyMate never auto-submits
              applications.
            </p>

            {scanResult && (
              <section className="results" aria-label="Extracted form fields">
                <div className="results-header">
                  <div className="results-title-group">
                    <h2 className="results-title">Form Review</h2>
                    <p className="results-page" title={scanResult.pageUrl}>
                      {scanResult.pageTitle}
                    </p>
                  </div>
                  <div className="summary-pills">
                    <span className="summary-pill">{scanResult.fieldCount} total</span>
                    <span className="summary-pill summary-pill-warn">
                      {scanResult.requiredCount} required
                    </span>
                  </div>
                </div>

                {scanResult.summary && (
                  <div className="review-summary-grid">
                    <span className="summary-pill badge-filled">
                      {scanResult.summary.filledCount} filled
                    </span>
                    {scanResult.summary.missingRequiredCount > 0 && (
                      <span className="summary-pill badge-required">
                        {scanResult.summary.missingRequiredCount} missing req.
                      </span>
                    )}
                    {scanResult.summary.skippedExistingCount > 0 && (
                      <span className="summary-pill summary-pill-warn">
                        {scanResult.summary.skippedExistingCount} kept existing
                      </span>
                    )}
                    {scanResult.summary.manualCount > 0 && (
                      <span className="summary-pill summary-pill-warn">
                        {scanResult.summary.manualCount} manual
                      </span>
                    )}
                    {scanResult.summary.unmatchedCount > 0 && (
                      <span className="summary-pill">
                        {scanResult.summary.unmatchedCount} unmatched
                      </span>
                    )}
                  </div>
                )}

                {(scanResult.shadowDomCount > 0 ||
                  scanResult.sameOriginIframeCount > 0 ||
                  scanResult.inaccessibleIframeCount > 0) && (
                  <p className="hint-text">
                    Detected contexts:{' '}
                    {[
                      scanResult.shadowDomCount > 0
                        ? `${scanResult.shadowDomCount} Shadow DOM field${scanResult.shadowDomCount === 1 ? '' : 's'}`
                        : null,
                      scanResult.sameOriginIframeCount > 0
                        ? `${scanResult.sameOriginIframeCount} same-origin iframe${scanResult.sameOriginIframeCount === 1 ? '' : 's'}`
                        : null,
                      scanResult.inaccessibleIframeCount > 0
                        ? `${scanResult.inaccessibleIframeCount} cross-origin iframe${scanResult.inaccessibleIframeCount === 1 ? '' : 's'} (blocked by browser security)`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                )}

                <FieldList fields={scanResult.fields} />
              </section>
            )}
          </>
        )}

        {activeTabView === 'profile' && (
          <ProfileForm
            profile={savedProfile}
            storageType={storageType}
            onProfileSaved={handleProfileSaved}
          />
        )}

        {activeTabView === 'extractor' && (
          <ResumeExtractor
            savedProfile={savedProfile}
            storageType={storageType}
            onProfileSaved={handleProfileSaved}
            incomingFile={pendingResumeFile}
            onIncomingFileHandled={() => setPendingResumeFile(null)}
          />
        )}
      </main>
    </div>
  );
}
