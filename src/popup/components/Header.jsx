import React from 'react';

/**
 * Top branding header for the ApplyMate popup.
 */
export default function Header() {
  return (
    <header className="header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          A
        </div>
        <div>
          <h1 className="brand-title">ApplyMate</h1>
          <p className="brand-subtitle">Smart Job Application Assistant</p>
        </div>
      </div>
      <span className="phase-badge">Local MV3</span>
    </header>
  );
}
