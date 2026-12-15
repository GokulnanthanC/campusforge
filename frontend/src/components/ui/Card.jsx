import React from 'react';

const Card = ({ title, description, className = '', children, ...props }) => (
  <section className={`cf-card p-5 sm:p-6 ${className}`} {...props}>
    {(title || description) && (
      <header className="mb-4">
        {title && <h2 className="text-base font-semibold text-ink-900">{title}</h2>}
        {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      </header>
    )}
    {children}
  </section>
);

export default Card;
