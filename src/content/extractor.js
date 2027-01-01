/**
 * Form Field Extractor (Phase 3 & Phase 6 — DOM, Shadow DOM, and same-origin iframe extraction)
 *
 * Inspects HTML form controls directly from the DOM without OCR and returns
 * safe metadata only (never returning user-entered field values or URL query strings).
 * Maintains an internal Map linking extracted field indices to live DOM elements
 * so the Autofill Engine can target controls inside Shadow DOM and same-origin iframes.
 */

const NON_FILLABLE_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
]);

const MAX_SELECT_OPTIONS = 80;
const LABEL_SIBLING_TAGS = new Set(['LABEL', 'SPAN', 'DIV', 'P', 'DT', 'TH', 'STRONG', 'SMALL', 'LEGEND']);

// In-memory registry mapping fieldKey -> DOM element for the latest extraction.
const elementRegistry = new Map();

/**
 * Retrieve the live DOM element associated with a fieldKey from the latest scan.
 */
export function getRegisteredElement(fieldKey) {
  return elementRegistry.get(fieldKey) || null;
}

/**
 * Clear the internal DOM element registry.
 */
export function clearElementRegistry() {
  elementRegistry.clear();
}

/**
 * Safely escape a CSS attribute/ID selector value.
 */
function escapeSelectorValue(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, '\\$&');
}

/**
 * Normalize whitespace inside extracted label text.
 */
function cleanText(text) {
  if (!text) return '';
  return String(text).replace(/\s+/g, ' ').trim();
}

/**
 * Extract readable text from a <label> element while stripping nested form controls
 * (fixes <label> wrapping a <select>, which would otherwise include all <option> text).
 */
function getCleanLabelNodeText(labelEl) {
  if (!labelEl) return '';
  if (typeof labelEl.cloneNode !== 'function') {
    return cleanText(labelEl.textContent);
  }
  const clone = labelEl.cloneNode(true);
  clone.querySelectorAll?.('input, textarea, select, button, script, style').forEach((node) => {
    node.remove();
  });
  return cleanText(clone.textContent);
}

/**
 * Query an element by ID within a document or ShadowRoot.
 */
function findElementByIdInRoot(rootNode, id) {
  if (!id || !rootNode) return null;
  if (typeof rootNode.getElementById === 'function') {
    const found = rootNode.getElementById(id);
    if (found) return found;
  }
  if (typeof rootNode.querySelector === 'function') {
    const found = rootNode.querySelector(`#${escapeSelectorValue(id)}`);
    if (found) return found;
  }
  return null;
}

/**
 * Find a concise label-like preceding sibling or parent legend fallback.
 */
function getContextualLabel(element) {
  // Check preceding sibling inside the same field wrapper.
  let sibling = element.previousElementSibling;
  let hops = 0;
  while (sibling && hops < 2) {
    if (LABEL_SIBLING_TAGS.has(sibling.tagName)) {
      const text = cleanText(sibling.textContent);
      if (text && text.length <= 80 && !/^[•\-–—*]+$/.test(text)) {
        return text;
      }
    }
    sibling = sibling.previousElementSibling;
    hops += 1;
  }

  // Table cell layout: <td>Email</td><td><input /></td>
  const td = element.closest?.('td');
  if (td && td.previousElementSibling) {
    const text = cleanText(td.previousElementSibling.textContent);
    if (text && text.length <= 60) {
      return text;
    }
  }

  // Fieldset legend fallback (only when short and descriptive).
  const fieldset = element.closest?.('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector?.('legend');
    const legendText = legend ? cleanText(legend.textContent) : '';
    if (legendText && legendText.length <= 60) {
      return legendText;
    }
  }

  return '';
}

/**
 * Find the most descriptive associated label text for a form element.
 */
function getAssociatedLabel(element, rootNode) {
  // 1. Explicit <label for="elementId">
  const id = element.getAttribute('id');
  if (id) {
    const escaped = escapeSelectorValue(id);
    const labelEl =
      rootNode?.querySelector?.(`label[for="${escaped}"]`) ||
      element.ownerDocument?.querySelector?.(`label[for="${escaped}"]`);
    if (labelEl) {
      const text = getCleanLabelNodeText(labelEl);
      if (text) return text;
    }
  }

  // 2. Implicit wrapping <label><input / select / textarea /></label>
  const parentLabel = element.closest?.('label');
  if (parentLabel) {
    const text = getCleanLabelNodeText(parentLabel);
    if (text) return text;
  }

  // 3. ARIA labelledby reference(s)
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelText = labelledBy
      .split(/\s+/)
      .map((refId) => {
        const refEl =
          findElementByIdInRoot(rootNode, refId) ||
          findElementByIdInRoot(element.ownerDocument, refId);
        return refEl ? cleanText(refEl.textContent) : '';
      })
      .filter(Boolean)
      .join(' ');
    if (labelText) return labelText;
  }

  // 4. Direct aria-label
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) {
    return cleanText(ariaLabel);
  }

  // 5. Contextual sibling / table / fieldset legend fallback
  const contextual = getContextualLabel(element);
  if (contextual) return contextual;

  // 6. title / data-label attributes
  const titleAttr = element.getAttribute('title');
  if (titleAttr && cleanText(titleAttr).length <= 80) {
    return cleanText(titleAttr);
  }
  const dataLabel = element.getAttribute('data-label');
  if (dataLabel && cleanText(dataLabel).length <= 80) {
    return cleanText(dataLabel);
  }

  return '';
}

/**
 * Resolve optional helper description referenced by aria-describedby.
 */
function getDescribedByText(element, rootNode) {
  const describedBy = element.getAttribute('aria-describedby');
  if (!describedBy) return '';
  return describedBy
    .split(/\s+/)
    .map((refId) => {
      const refEl =
        findElementByIdInRoot(rootNode, refId) ||
        findElementByIdInRoot(element.ownerDocument, refId);
      return refEl ? cleanText(refEl.textContent) : '';
    })
    .filter(Boolean)
    .join(' ')
    .slice(0, 120);
}

/**
 * Determine whether a field is marked as required using HTML, ARIA, and label cues.
 */
function isFieldRequired(element, labelText) {
  if (element.required || element.hasAttribute('required')) {
    return true;
  }
  if (element.getAttribute('aria-required') === 'true') {
    return true;
  }
  if (labelText && (/\*\s*$/.test(labelText) || /^\s*\*/.test(labelText) || /\(required\)/i.test(labelText))) {
    return true;
  }
  const wrapper = element.closest?.('[class*="required"], [data-required="true"]');
  if (wrapper && wrapper.getAttribute?.('data-required') === 'true') {
    return true;
  }
  return false;
}

/**
 * Check whether an element is visually hidden via computed CSS.
 */
function isElementVisible(element) {
  try {
    const win = element.ownerDocument?.defaultView || window;
    const style = win.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (style.opacity === '0' && element.getAttribute('type') !== 'file') return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Extract safe non-sensitive option metadata for <select> elements.
 */
function extractSelectOptions(selectEl) {
  const rawOptions = Array.from(selectEl.options || []);
  return rawOptions.slice(0, MAX_SELECT_OPTIONS).map((opt) => ({
    value: String(opt.value ?? ''),
    label: cleanText(opt.textContent || opt.label || ''),
    disabled: Boolean(opt.disabled),
  }));
}

/**
 * Recursively collect form controls across a DOM root, open Shadow DOM roots,
 * and accessible same-origin iframes (without attempting to bypass cross-origin security).
 */
function collectControlsRecursively(rootNode, context, collected, stats) {
  if (!rootNode || typeof rootNode.querySelectorAll !== 'function') return;

  const controls = rootNode.querySelectorAll('input, textarea, select');
  controls.forEach((element) => {
    collected.push({
      element,
      rootNode,
      inShadowDom: context.inShadowDom,
      inIframe: context.inIframe,
    });
  });

  // Walk open Shadow DOM roots inside the current root.
  const allElements = rootNode.querySelectorAll('*');
  allElements.forEach((node) => {
    if (node.shadowRoot) {
      collectControlsRecursively(
        node.shadowRoot,
        { inShadowDom: true, inIframe: context.inIframe },
        collected,
        stats,
      );
    }
  });

  // Walk accessible same-origin iframes only (skip cross-origin safely).
  const iframes = rootNode.querySelectorAll('iframe');
  iframes.forEach((iframe) => {
    try {
      const frameDoc = iframe.contentDocument;
      if (frameDoc && frameDoc.documentElement) {
        stats.sameOriginIframeCount += 1;
        collectControlsRecursively(
          frameDoc,
          { inShadowDom: context.inShadowDom, inIframe: true },
          collected,
          stats,
        );
      } else {
        stats.inaccessibleIframeCount += 1;
      }
    } catch {
      stats.inaccessibleIframeCount += 1;
    }
  });
}

/**
 * Extract metadata for all supported form controls on the current page.
 */
export function extractFormFields(rootDocument = document) {
  elementRegistry.clear();

  const collected = [];
  const stats = {
    sameOriginIframeCount: 0,
    inaccessibleIframeCount: 0,
  };

  collectControlsRecursively(
    rootDocument,
    { inShadowDom: false, inIframe: false },
    collected,
    stats,
  );

  const fields = [];
  let shadowDomCount = 0;

  for (const item of collected) {
    const { element, rootNode, inShadowDom, inIframe } = item;
    const tag = element.tagName.toLowerCase();
    const rawType = element.getAttribute('type');
    const type = tag === 'input' ? (rawType ? rawType.toLowerCase() : 'text') : tag;

    if (tag === 'input' && NON_FILLABLE_INPUT_TYPES.has(type)) {
      continue;
    }

    const label = getAssociatedLabel(element, rootNode);
    const id = element.getAttribute('id') || '';
    const name = element.getAttribute('name') || '';
    const placeholder = element.getAttribute('placeholder') || '';
    const ariaLabel = element.getAttribute('aria-label') || '';
    const ariaLabelledBy = element.getAttribute('aria-labelledby') || '';
    const describedBy = getDescribedByText(element, rootNode);
    const autocomplete = element.getAttribute('autocomplete') || '';
    const dataTestId = element.getAttribute('data-testid') || element.getAttribute('data-test') || '';
    const dataLabel = element.getAttribute('data-label') || '';
    const required = isFieldRequired(element, label);
    const hasValue =
      type === 'checkbox' || type === 'radio'
        ? Boolean(element.checked)
        : Boolean(element.value && String(element.value).trim().length > 0);

    const fieldIndex = fields.length + 1;
    const fieldKey = `am-field-${fieldIndex}`;
    elementRegistry.set(fieldKey, element);

    if (inShadowDom) shadowDomCount += 1;

    const field = {
      index: fieldIndex,
      fieldKey,
      tag,
      type,
      id,
      name,
      placeholder,
      label,
      ariaLabel,
      ariaLabelledBy,
      describedBy,
      autocomplete,
      dataTestId,
      dataLabel,
      required,
      disabled: Boolean(element.disabled),
      readOnly: Boolean(element.readOnly),
      isVisible: isElementVisible(element),
      inShadowDom,
      inIframe,
      hasValue,
    };

    if (tag === 'select') {
      const options = extractSelectOptions(element);
      field.optionsCount = element.options ? element.options.length : options.length;
      field.options = options;
    }

    fields.push(field);
  }

  const requiredCount = fields.filter((field) => field.required).length;
  const win = rootDocument.defaultView || (typeof window !== 'undefined' ? window : null);
  const pageUrl = win?.location ? `${win.location.origin}${win.location.pathname}` : '';

  return {
    pageTitle: rootDocument.title || 'Untitled Page',
    // Strip query string and hash so sensitive URL parameters are not exposed.
    pageUrl,
    fieldCount: fields.length,
    requiredCount,
    shadowDomCount,
    sameOriginIframeCount: stats.sameOriginIframeCount,
    inaccessibleIframeCount: stats.inaccessibleIframeCount,
    fields,
  };
}
