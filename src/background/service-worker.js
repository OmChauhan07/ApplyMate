/**
 * ApplyMate Background Service Worker (Manifest V3 — Phase 1)
 *
 * Coordinates extension lifecycle events and basic status messaging.
 */

chrome.runtime.onInstalled.addListener((details) => {
  console.info(`ApplyMate installed (${details.reason}). Phase 1 ready.`);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'GET_STATUS') {
    sendResponse({
      ok: true,
      phase: 1,
      version: chrome.runtime.getManifest().version,
    });
    return false;
  }

  return false;
});
