import React from 'react';

const Spinner = ({ label = 'Loading…', className = '' }) => (
  <div
    role="status"
    aria-live="polite"
    className={`flex items-center justify-center gap-3 py-10 text-sm font-medium text-ink-500 ${className}`}
  >
    <svg
      className="h-6 w-6 animate-spin text-brand-600"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
    <span>{label}</span>
  </div>
);

export default Spinner;
