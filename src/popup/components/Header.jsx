import React from 'react';

/**
 * Top branding header for the ApplyMate popup.
 */
export default function Header({ theme, onToggleTheme }) {
  const isDark = theme === 'dark';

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
      <div className="header-actions">
        <span className="phase-badge">Local MV3</span>
        <button
          type="button"
          className="theme-toggle"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? 'Light' : 'Dark'}
        </button>
      </div>
    </header>
  );
}
