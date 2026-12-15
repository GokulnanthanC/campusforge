import React from 'react';
import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="container py-20 text-center">
    <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">404</p>
    <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-900">Page not found</h1>
    <p className="mx-auto mt-3 max-w-md text-ink-600">
      The page you are looking for does not exist or may have moved.
    </p>
    <Link to="/" className="cf-btn-primary mt-8 !px-6 !py-3">
      Back to home
    </Link>
  </div>
);

export default NotFound;
