/**
 * Autofill Engine (Phase 5)
 *
 * Populates matched HTML form controls (inputs, textareas, selects) using the
 * user's locally saved profile, dispatches standard framework-compatible events,
 * protects existing user-entered values unless explicitly allowed, and applies
 * removable visual highlights so users can review everything before submitting.
 *
 * Never submits forms and never logs profile values.
 */

import { getRegisteredElement } from './extractor.js';
import { classifyAndMapFields, resolveProfileValue } from './field-classifier.js';

const HIGHLIGHT_STYLE_ID = 'applymate-highlight-style';
const HIGHLIGHT_ATTR = 'data-applymate-state';

const HIGHLIGHT_CSS = `
  [${HIGHLIGHT_ATTR}="filled"] {
    outline: 2px solid #10b981 !important;
    outline-offset: 1px !important;
    background-color: rgba(16, 185, 129, 0.08) !important;
  }
  [${HIGHLIGHT_ATTR}="missing_required"] {
    outline: 2px solid #ef4444 !important;
    outline-offset: 1px !important;
    background-color: rgba(239, 68, 68, 0.07) !important;
  }
  [${HIGHLIGHT_ATTR}="skipped_existing"],
  [${HIGHLIGHT_ATTR}="manual"] {
    outline: 2px dashed #f59e0b !important;
    outline-offset: 1px !important;
  }
`;

// Track injected style roots and highlighted elements for clean removal.
const highlightedElements = new Set();
const injectedStyleNodes = new Set();

function ensureHighlightStyles(element) {
  if (!element) return;
  const rootNode = typeof element.getRootNode === 'function' ? element.getRootNode() : null;
  const doc = element.ownerDocument || (typeof document !== 'undefined' ? document : null);

  let targetParent = null;
  if (rootNode && rootNode !== doc && typeof rootNode.querySelector === 'function') {
    // Open Shadow DOM root needs its own scoped <style> tag.
    if (!rootNode.querySelector(`#${HIGHLIGHT_STYLE_ID}`)) {
      targetParent = rootNode;
    }
  } else if (doc?.head && !doc.getElementById?.(HIGHLIGHT_STYLE_ID)) {
    targetParent = doc.head;
  }

  if (!targetParent || !doc?.createElement) return;
  const styleEl = doc.createElement('style');
  styleEl.id = HIGHLIGHT_STYLE_ID;
  styleEl.textContent = HIGHLIGHT_CSS;
  targetParent.appendChild(styleEl);
  injectedStyleNodes.add(styleEl);
}

function applyHighlight(element, state) {
  if (!element || typeof element.setAttribute !== 'function') return;
  ensureHighlightStyles(element);
  element.setAttribute(HIGHLIGHT_ATTR, state);
  highlightedElements.add(element);
}

/**
 * Remove all ApplyMate visual review highlights and injected styles from the page.
 */
export function clearHighlights() {
  for (const element of highlightedElements) {
    try {
      element.removeAttribute(HIGHLIGHT_ATTR);
    } catch {
      // Element may have been removed from the DOM (e.g., SPA route change).
    }
  }
  highlightedElements.clear();

  for (const styleEl of injectedStyleNodes) {
    try {
      styleEl.remove();
    } catch {
      // Ignore detached nodes.
    }
  }
  injectedStyleNodes.clear();
}

/**
 * Dispatch bubbling input/change/blur events so React, Vue, and Angular
 * controlled form inputs detect programmatic value updates.
 */
function dispatchFieldEvents(element) {
  const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
  const EventCtor = win?.Event || Event;
  if (typeof element.dispatchEvent !== 'function' || !EventCtor) return;

  element.dispatchEvent(new EventCtor('input', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new EventCtor('change', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new EventCtor('blur', { bubbles: true, cancelable: false }));
}

/**
 * Set value on an <input> or <textarea> using the native prototype setter so
 * framework wrappers (such as React's value tracker) register the change.
 */
function setNativeControlValue(element, tag, value) {
  const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);

  if (tag === 'select') {
    const protoSetter = win?.HTMLSelectElement?.prototype
      ? Object.getOwnPropertyDescriptor(win.HTMLSelectElement.prototype, 'value')?.set
      : null;
    if (protoSetter) {
      protoSetter.call(element, value);
    } else {
      element.value = value;
    }
    return;
  }

  const proto = tag === 'textarea' ? win?.HTMLTextAreaElement?.prototype : win?.HTMLInputElement?.prototype;
  const nativeSetter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;

  if (nativeSetter) {
    nativeSetter.call(element, value);
  } else {
    element.value = value;
  }
}

/**
 * Check if a live DOM element currently contains a user-entered value.
 */
function elementCurrentlyHasValue(element, type) {
  if (type === 'checkbox' || type === 'radio') {
    return Boolean(element.checked);
  }
  return Boolean(element.value && String(element.value).trim().length > 0);
}

/**
 * Populate matched form fields from the saved profile and apply review highlights.
 *
 * @param {object[]} extractedFields - Metadata returned by extractFormFields()
 * @param {object} profile - User's saved ApplyMate profile
 * @param {{
 *   overwriteExisting?: boolean,
 *   highlightFields?: boolean,
 *   resolveElement?: (fieldKey: string) => Element | null
 * }} [options]
 */
export function autofillFields(extractedFields, profile, options = {}) {
  const {
    overwriteExisting = false,
    highlightFields = true,
    resolveElement = getRegisteredElement,
  } = options;

  if (highlightFields) {
    clearHighlights();
  }

  const classifiedFields = classifyAndMapFields(extractedFields, profile);

  const summary = {
    filledCount: 0,
    skippedExistingCount: 0,
    missingRequiredCount: 0,
    manualCount: 0,
    unmatchedCount: 0,
    totalCount: classifiedFields.length,
    missingRequiredFields: [],
    unmatchedFields: [],
    manualFields: [],
  };

  const results = classifiedFields.map((field) => {
    const element = resolveElement(field.fieldKey);
    const displayLabel = field.label || field.placeholder || field.name || field.id || `Field #${field.index}`;

    if (field.type === 'file' || field.fieldType === 'resumeUpload') {
      summary.manualCount += 1;
      summary.manualFields.push(displayLabel);
      if (field.required && !field.hasValue) {
        summary.missingRequiredCount += 1;
        summary.missingRequiredFields.push(displayLabel);
      }
      if (highlightFields && element && field.isVisible) {
        applyHighlight(element, 'manual');
      }
      return {
        ...field,
        autofillStatus: 'manual',
        autofillNote: 'Resume/file upload requires manual selection.',
      };
    }

    if (field.disabled || field.readOnly || !field.isVisible) {
      return {
        ...field,
        autofillStatus: 'skipped_unavailable',
        autofillNote: field.skipReason || 'Field is not editable or visible.',
      };
    }

    if (!element) {
      return {
        ...field,
        autofillStatus: 'missing_element',
        autofillNote: 'Field could not be located in the live DOM (re-scan required).',
      };
    }

    const hasExisting = elementCurrentlyHasValue(element, field.type);

    if (field.fieldType === 'unknown') {
      summary.unmatchedCount += 1;
      summary.unmatchedFields.push(displayLabel);
      if (field.required && !hasExisting) {
        summary.missingRequiredCount += 1;
        summary.missingRequiredFields.push(displayLabel);
        if (highlightFields) applyHighlight(element, 'missing_required');
      }
      return {
        ...field,
        autofillStatus: field.required && !hasExisting ? 'missing_required' : 'unmatched',
        autofillNote: field.skipReason || 'Could not confidently classify field.',
      };
    }

    const rawValue =
      field.tag === 'select' ? field.matchedOptionValue : resolveProfileValue(field.fieldType, profile);

    if (!rawValue || (field.tag === 'select' && !field.matchedOptionValue)) {
      if (field.required && !hasExisting) {
        summary.missingRequiredCount += 1;
        summary.missingRequiredFields.push(displayLabel);
        if (highlightFields) applyHighlight(element, 'missing_required');
      }
      return {
        ...field,
        autofillStatus: field.required && !hasExisting ? 'missing_required' : 'skipped_no_value',
        autofillNote:
          field.tag === 'select' && field.hasProfileValue
            ? 'No matching dropdown option found.'
            : 'No matching value in Profile Manager.',
      };
    }

    if (hasExisting && !overwriteExisting) {
      summary.skippedExistingCount += 1;
      if (highlightFields) applyHighlight(element, 'skipped_existing');
      return {
        ...field,
        autofillStatus: 'skipped_existing',
        autofillNote: 'Preserved existing value (overwrite disabled).',
      };
    }

    try {
      setNativeControlValue(element, field.tag, String(rawValue));
      dispatchFieldEvents(element);
      summary.filledCount += 1;
      if (highlightFields) applyHighlight(element, 'filled');

      return {
        ...field,
        hasValue: true,
        autofillStatus: 'filled',
        autofillNote:
          field.tag === 'select' && field.matchedOptionLabel
            ? `Selected "${field.matchedOptionLabel}".`
            : `Populated from ${field.fieldTypeLabel}.`,
      };
    } catch {
      if (field.required && !hasExisting) {
        summary.missingRequiredCount += 1;
        summary.missingRequiredFields.push(displayLabel);
        if (highlightFields) applyHighlight(element, 'missing_required');
      }
      return {
        ...field,
        autofillStatus: 'error',
        autofillNote: 'Browser prevented updating this field.',
      };
    }
  });

  return {
    implemented: true,
    summary,
    fields: results,
  };
}
