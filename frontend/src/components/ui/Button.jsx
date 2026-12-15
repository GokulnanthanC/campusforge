import React from 'react';

const variants = {
  primary: 'cf-btn-primary',
  secondary: 'cf-btn-secondary',
  ghost: 'cf-btn-ghost',
  danger: 'cf-btn-danger',
};

/**
 * Shared button. `loading` disables the button and shows a spinner so
 * double-submits are impossible while an API call is in flight.
 */
const Button = ({ variant = 'primary', loading = false, type = 'button', className = '', children, ...props }) => (
  <button
    type={type}
    disabled={loading || props.disabled}
    className={`${variants[variant] || variants.primary} ${className}`}
    aria-busy={loading || undefined}
    {...props}
  >
    {loading && (
      <svg
        className="h-4 w-4 animate-spin"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path
          className="opacity-90"
          fill="currentColor"
          d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
        />
      </svg>
    )}
    {children}
  </button>
);

export default Button;
