import React from 'react';
import { Link } from 'react-router-dom';

const Footer = () => {
  return (
    <footer className="bg-gray-800 text-gray-300 py-8 px-8 mt-12">
      <div className="max-w-3xl mx-auto text-center">
        <p className="text-lg mb-4">CampusForge — Building the future of campus collaboration</p>
        <div className="flex justify-center space-x-6 mb-6">
          <Link to="/" className="hover:text-white">Home</Link>
          <Link to="/about" className="hover:text-white">About</Link>
        </div>
        <p className="text-sm text-gray-400">© 2025 CampusForge. All rights reserved.</p>
      </div>
    </footer>
  );
};

export default Footer;