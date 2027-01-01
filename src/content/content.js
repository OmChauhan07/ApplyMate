/**
 * ApplyMate Content Script (Phases 1–6)
 *
 * Runs inside job application webpages, handles DOM extraction, rule-based
 * classification, autofill, review highlighting, and optional dynamic-form
 * observation (MutationObserver) for SPA / multi-step forms.
 *
 * Never auto-submits applications and never logs sensitive profile data.
 */

import { extractFormFields } from './extractor.js';
import { classifyAndMapFields } from './field-classifier.js';
import { autofillFields, clearHighlights } from './autofill.js';

// Guard against registering duplicate listeners if injected dynamically after manifest load.
if (!window.__applyMateContentScriptLoaded) {
  window.__applyMateContentScriptLoaded = true;

  let dynamicObserver = null;
  let dynamicFormChanges = 0;

  function setDynamicWatch(enabled) {
    if (!enabled) {
      if (dynamicObserver) {
        dynamicObserver.disconnect();
        dynamicObserver = null;
      }
      return { watching: false, changesDetected: dynamicFormChanges };
    }

    if (dynamicObserver) {
      return { watching: true, changesDetected: dynamicFormChanges };
    }

    if (typeof MutationObserver === 'undefined' || !document.body) {
      return { watching: false, changesDetected: 0 };
    }

    dynamicFormChanges = 0;
    dynamicObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!node || node.nodeType !== 1) continue;
          const tag = node.tagName;
          if (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            node.querySelector?.('input, textarea, select')
          ) {
            dynamicFormChanges += 1;
          }
        }
      }
    });

    dynamicObserver.observe(document.body, { childList: true, subtree: true });
    return { watching: true, changesDetected: dynamicFormChanges };
  }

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
        const fields = message.profile
          ? classifyAndMapFields(result.fields, message.profile)
          : result.fields;
        sendResponse({
          ok: true,
          data: {
            ...result,
            fields,
            dynamicChangesDetected: dynamicFormChanges,
          },
        });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to inspect page form fields.',
        });
      }
      return false;
    }

    if (message.type === 'AUTOFILL_FIELDS') {
      try {
        const extracted = extractFormFields();
        const outcome = autofillFields(extracted.fields, message.profile || null, {
          overwriteExisting: Boolean(message.overwriteExisting),
          highlightFields: message.highlightFields !== false,
        });
        dynamicFormChanges = 0;
        sendResponse({
          ok: true,
          data: {
            ...extracted,
            fields: outcome.fields,
            summary: outcome.summary,
          },
        });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to autofill page form fields.',
        });
      }
      return false;
    }

    if (message.type === 'CLEAR_HIGHLIGHTS') {
      clearHighlights();
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'SET_DYNAMIC_WATCH') {
      const state = setDynamicWatch(Boolean(message.enabled));
      sendResponse({ ok: true, data: state });
      return false;
    }

    return false;
  });
}
