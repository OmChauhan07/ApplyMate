/**
 * Form Field Extractor (Phase 1 — basic DOM metadata extraction)
 *
 * Inspects standard HTML form controls directly in the DOM without OCR
 * and returns safe metadata only (never returning user-entered field values).
 */

const NON_FILLABLE_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
]);

/**
 * Safely escape a CSS attribute/ID selector value.
 * Falls back to a simple escape if CSS.escape is unavailable.
 */
function escapeSelectorValue(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

/**
 * Normalize whitespace inside extracted label text.
 */
function cleanText(text) {
  if (!text) return '';
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Find the most descriptive associated label text for a form element.
 */
function getAssociatedLabel(element) {
  // 1. Explicit <label for="elementId">
  const id = element.getAttribute('id');
  if (id) {
    const labelEl = document.querySelector(`label[for="${escapeSelectorValue(id)}"]`);
    if (labelEl) {
      return cleanText(labelEl.textContent);
    }
  }

  // 2. Implicit wrapping <label><input ... /></label>
  const parentLabel = element.closest('label');
  if (parentLabel) {
    return cleanText(parentLabel.textContent);
  }

  // 3. ARIA labelledby reference(s)
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelText = labelledBy
      .split(/\s+/)
      .map((refId) => {
        const refEl = document.getElementById(refId);
        return refEl ? cleanText(refEl.textContent) : '';
      })
      .filter(Boolean)
      .join(' ');
    if (labelText) return labelText;
  }

  // 4. Fallback to aria-label
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) {
    return cleanText(ariaLabel);
  }

  return '';
}

/**
 * Determine whether a field is marked as required using HTML/ARIA cues.
 */
function isFieldRequired(element, labelText) {
  if (element.required || element.hasAttribute('required')) {
    return true;
  }
  if (element.getAttribute('aria-required') === 'true') {
    return true;
  }
  if (labelText && /\*\s*$/.test(labelText)) {
    return true;
  }
  return false;
}

/**
 * Check whether an element is visually hidden via inline/computed CSS.
 */
function isElementVisible(element) {
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

/**
 * Extract metadata for all supported form controls on the current page.
 */
export function extractFormFields() {
  const elements = document.querySelectorAll('input, textarea, select');
  const fields = [];

  elements.forEach((element) => {
    const tag = element.tagName.toLowerCase();
    const rawType = element.getAttribute('type');
    const type = tag === 'input' ? (rawType ? rawType.toLowerCase() : 'text') : tag;

    if (tag === 'input' && NON_FILLABLE_INPUT_TYPES.has(type)) {
      return;
    }

    const label = getAssociatedLabel(element);
    const id = element.getAttribute('id') || '';
    const name = element.getAttribute('name') || '';
    const placeholder = element.getAttribute('placeholder') || '';
    const ariaLabel = element.getAttribute('aria-label') || '';
    const ariaLabelledBy = element.getAttribute('aria-labelledby') || '';
    const autocomplete = element.getAttribute('autocomplete') || '';
    const required = isFieldRequired(element, label);

    const field = {
      index: fields.length + 1,
      tag,
      type,
      id,
      name,
      placeholder,
      label,
      ariaLabel,
      ariaLabelledBy,
      autocomplete,
      required,
      disabled: Boolean(element.disabled),
      isVisible: isElementVisible(element),
      hasValue:
        type === 'checkbox' || type === 'radio'
          ? Boolean(element.checked)
          : Boolean(element.value && element.value.trim().length > 0),
    };

    if (tag === 'select') {
      field.optionsCount = element.options ? element.options.length : 0;
    }

    fields.push(field);
  });

  const requiredCount = fields.filter((field) => field.required).length;

  return {
    pageTitle: document.title || 'Untitled Page',
    // Strip query string and hash so sensitive URL parameters are not exposed.
    pageUrl: `${window.location.origin}${window.location.pathname}`,
    fieldCount: fields.length,
    requiredCount,
    fields,
  };
}
