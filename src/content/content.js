/**
 * ApplyMate Content Script (Phase 1)
 *
 * Runs inside job application webpages and responds to messages from the
 * ApplyMate popup or background service worker.
 */

import { extractFormFields } from './extractor.js';

// Guard against registering duplicate listeners if the script is injected
// dynamically after already loading via manifest.json.
if (!window.__applyMateContentScriptLoaded) {
  window.__applyMateContentScriptLoaded = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') {
      return false;
    }

    if (message.type === 'PING') {
      sendResponse({ ok: true, source: 'content-script' });
      return false;
    }

    if (message.type === 'EXTRACT_FIELDS') {
      try {
        const result = extractFormFields();
        sendResponse({ ok: true, data: result });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to inspect page form fields.',
        });
      }
      return false;
    }

    return false;
  });
}
