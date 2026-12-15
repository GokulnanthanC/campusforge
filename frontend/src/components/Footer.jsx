import React from 'react';
import { Link } from 'react-router-dom';

const Footer = () => (
  <footer className="border-t border-ink-800 bg-ink-900 py-10 text-ink-300">
    <div className="container flex flex-col items-center gap-5 text-center">
      <p className="text-base font-semibold text-white">
        Campus<span className="text-brand-400">Forge</span>
        <span className="mt-1 block text-sm font-normal text-ink-400">
          Building the future of campus collaboration
        </span>
      </p>
      <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm" aria-label="Footer">
        <Link to="/" className="transition-colors hover:text-white">
          Home
        </Link>
        <Link to="/about" className="transition-colors hover:text-white">
          About
        </Link>
        <Link to="/register" className="transition-colors hover:text-white">
          Create account
        </Link>
        <Link to="/login" className="transition-colors hover:text-white">
          Log in
        </Link>
      </nav>
      <p className="text-xs text-ink-500">
        © {new Date().getFullYear()} CampusForge. All rights reserved.
      </p>
    </div>
  </footer>
);

export default Footer;
