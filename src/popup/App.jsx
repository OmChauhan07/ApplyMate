import React, { useEffect, useState } from 'react';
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
async function requestFormExtraction(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'EXTRACT_FIELDS' });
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

    return await chrome.tabs.sendMessage(tabId, { type: 'EXTRACT_FIELDS' });
  }
}

export default function App() {
  const [activeTabView, setActiveTabView] = useState('scanner'); // scanner | profile | extractor

  // Shared profile state backed by chrome.storage.local
  const [savedProfile, setSavedProfile] = useState(() => createEmptyProfile());
  const [storageType, setStorageType] = useState('chrome.storage.local');

  // Existing Phase 1 Form Scanner state
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [statusMessage, setStatusMessage] = useState(
    'Click Auto Fill to inspect form fields on the active tab.',
  );
  const [scanResult, setScanResult] = useState(null);

  useEffect(() => {
    let mounted = true;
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

  function handleProfileSaved(updatedProfile, nextStorageType) {
    setSavedProfile(updatedProfile);
    if (nextStorageType) {
      setStorageType(nextStorageType);
    }
  }

  async function handleAutoFillClick() {
    setStatus('loading');
    setStatusMessage('Communicating with content script...');

    try {
      if (typeof chrome === 'undefined' || !chrome.tabs) {
        setStatus('error');
        setStatusMessage('Chrome extension APIs are unavailable in this preview.');
        return;
      }

      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!activeTab || typeof activeTab.id !== 'number') {
        setStatus('error');
        setStatusMessage('Could not find an active browser tab.');
        return;
      }

      if (isRestrictedUrl(activeTab.url)) {
        setStatus('error');
        setStatusMessage(
          'Browser internal pages cannot be inspected. Open a regular webpage or local HTML form.',
        );
        return;
      }

      const response = await requestFormExtraction(activeTab.id);

      if (!response || !response.ok) {
        setStatus('error');
        setStatusMessage(response?.error || 'Content script did not return field metadata.');
        return;
      }

      setScanResult(response.data);
      setStatus('success');
      setStatusMessage(
        `Scanned ${response.data.fieldCount} form field${response.data.fieldCount === 1 ? '' : 's'} (${response.data.requiredCount} required).`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected communication error.';
      setStatus('error');
      setStatusMessage(
        message.includes('file://') || message.includes('Cannot access')
          ? 'Access denied on this page. For local HTML files, enable "Allow access to file URLs" in chrome://extensions.'
          : message,
      );
    }
  }

  function handleClear() {
    setScanResult(null);
    setStatus('idle');
    setStatusMessage('Click Auto Fill to inspect form fields on the active tab.');
  }

  return (
    <div className="popup">
      <Header />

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
                {status === 'loading' ? 'Inspecting...' : 'Auto Fill'}
              </button>
              {scanResult && (
                <button type="button" className="btn btn-secondary" onClick={handleClear}>
                  Clear
                </button>
              )}
            </div>

            <p className="phase-note">
              Form Scanner inspects DOM form metadata only. Use Profile or Resume Extractor to store
              your details locally. Applications are never auto-submitted.
            </p>

            {scanResult && (
              <section className="results" aria-label="Extracted form fields">
                <div className="results-header">
                  <div className="results-title-group">
                    <h2 className="results-title">Detected Form Fields</h2>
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
          />
        )}
      </main>
    </div>
  );
}
