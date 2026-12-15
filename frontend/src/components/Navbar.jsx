import React from 'react';
import { Link } from 'react-router-dom';

const Navbar = () => {
  return (
    <nav className="bg-white shadow-md py-4 px-8 flex justify-between items-center">
      <div className="flex items-center space-x-2">
        <h1 className="text-2xl font-bold text-indigo-600">CampusForge</h1>
      </div>
      <div className="flex space-x-4">
        <Link to="/" className="text-gray-700 hover:text-indigo-600">Home</Link>
        <Link to="/about" className="text-gray-700 hover:text-indigo-600">About</Link>
      </div>
    </nav>
  );
};

export default Navbar;