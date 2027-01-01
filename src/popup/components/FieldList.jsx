import React from 'react';

const STATUS_META = {
  filled: { label: 'Filled', className: 'badge-filled' },
  missing_required: { label: 'Missing Req.', className: 'badge-required' },
  skipped_existing: { label: 'Kept Existing', className: 'badge-warn' },
  manual: { label: 'Manual', className: 'badge-warn' },
  unmatched: { label: 'Unmatched', className: 'badge-muted' },
  skipped_no_value: { label: 'No Profile Data', className: 'badge-muted' },
  skipped_unavailable: { label: 'Unavailable', className: 'badge-muted' },
  error: { label: 'Error', className: 'badge-required' },
  ready: { label: 'Ready', className: 'badge-filled' },
  existing: { label: 'Has Value', className: 'badge-warn' },
  missing_profile: { label: 'No Profile Data', className: 'badge-muted' },
  no_option: { label: 'No Option Match', className: 'badge-warn' },
  disabled: { label: 'Disabled', className: 'badge-muted' },
  hidden: { label: 'Hidden', className: 'badge-muted' },
};

/**
 * Displays extracted, classified, and autofill-reviewed form field metadata.
 */
export default function FieldList({ fields }) {
  if (!fields || fields.length === 0) {
    return (
      <div className="empty-state">
        <p className="empty-title">No form fields detected</p>
        <p className="empty-text">
          Try opening a job application form page and clicking Inspect or Auto Fill again.
        </p>
      </div>
    );
  }

  return (
    <ul className="field-list">
      {fields.map((field) => {
        const displayTitle =
          field.label || field.placeholder || field.name || field.id || `Field #${field.index}`;
        const statusKey = field.autofillStatus || field.statusHint;
        const statusBadge = statusKey ? STATUS_META[statusKey] : null;

        return (
          <li key={`${field.index}-${field.id}-${field.name}`} className="field-card">
            <div className="field-card-top">
              <span className="field-name" title={displayTitle}>
                {displayTitle}
              </span>
              <div className="field-badges">
                <span className="badge badge-type">
                  {field.tag === 'input' ? field.type : field.tag}
                </span>
                {field.required && <span className="badge badge-required">Required</span>}
                {statusBadge && (
                  <span className={`badge ${statusBadge.className}`}>{statusBadge.label}</span>
                )}
              </div>
            </div>

            {field.fieldType && field.fieldType !== 'unknown' && (
              <div className="field-mapping-row">
                <span className="field-mapping-target">
                  → <strong>{field.fieldTypeLabel || field.fieldType}</strong>
                </span>
                {field.confidence && (
                  <span className="badge badge-confidence">{field.confidence}</span>
                )}
              </div>
            )}

            {field.autofillNote && <p className="field-note">{field.autofillNote}</p>}
            {!field.autofillNote && field.skipReason && (
              <p className="field-note">{field.skipReason}</p>
            )}

            <div className="field-meta">
              {field.name && (
                <span>
                  <strong>name:</strong> {field.name}
                </span>
              )}
              {field.id && (
                <span>
                  <strong>id:</strong> {field.id}
                </span>
              )}
              {field.autocomplete && (
                <span>
                  <strong>autocomplete:</strong> {field.autocomplete}
                </span>
              )}
              {field.inShadowDom && (
                <span>
                  <strong>context:</strong> Shadow DOM
                </span>
              )}
              {field.inIframe && (
                <span>
                  <strong>context:</strong> iframe
                </span>
              )}
              {typeof field.optionsCount === 'number' && (
                <span>
                  <strong>options:</strong> {field.optionsCount}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
