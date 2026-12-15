import React from 'react';

/**
 * Honest placeholder for sections whose data does not exist yet
 * (e.g. projects/notifications before their backend phase).
 * Renders title, explanation, and an optional action as plain text.
 */
const EmptyState = ({ title, message, action = null, className = '' }) => (
  <div
    className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-ink-200 bg-ink-50/60 px-4 py-8 text-center ${className}`}
  >
    <div
      className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600"
      aria-hidden="true"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    </div>
    {title && <h3 className="text-sm font-semibold text-ink-800">{title}</h3>}
    {message && <p className="mt-1 max-w-sm text-sm text-ink-500">{message}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export default EmptyState;
