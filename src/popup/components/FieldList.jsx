import React from 'react';

/**
 * Displays extracted basic form field metadata returned by the content script.
 */
export default function FieldList({ fields }) {
  if (!fields || fields.length === 0) {
    return (
      <div className="empty-state">
        <p className="empty-title">No form fields detected</p>
        <p className="empty-text">
          Try opening a job application form page and clicking Auto Fill again.
        </p>
      </div>
    );
  }

  return (
    <ul className="field-list">
      {fields.map((field) => {
        const displayTitle =
          field.label || field.placeholder || field.name || field.id || `Field #${field.index}`;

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
                {field.disabled && <span className="badge badge-muted">Disabled</span>}
                {!field.isVisible && <span className="badge badge-muted">Hidden</span>}
              </div>
            </div>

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
              {field.placeholder && (
                <span>
                  <strong>placeholder:</strong> {field.placeholder}
                </span>
              )}
              {field.autocomplete && (
                <span>
                  <strong>autocomplete:</strong> {field.autocomplete}
                </span>
              )}
              {field.ariaLabel && !field.label && (
                <span>
                  <strong>aria-label:</strong> {field.ariaLabel}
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
