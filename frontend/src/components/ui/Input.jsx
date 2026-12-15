import React, { forwardRef } from 'react';

/**
 * Labelled text input with per-field error text.
 * The error and hint are announced via aria-describedby/aria-invalid.
 */
const Input = forwardRef(
  ({ id, label, error, hint, className = '', ...props }, ref) => {
    const errorId = error ? `${id}-error` : undefined;
    const hintId = hint && !error ? `${id}-hint` : undefined;
    const describedBy = errorId || hintId;

    return (
      <div className={className}>
        {label && (
          <label htmlFor={id} className="cf-label">
            {label}
          </label>
        )}
        <input
          id={id}
          ref={ref}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`cf-input ${error ? 'cf-input-error' : ''}`}
          {...props}
        />
        {error ? (
          <p id={errorId} role="alert" className="cf-field-error">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="mt-1.5 text-sm text-ink-500">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
