import React from 'react';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';

const About = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-3xl mx-auto px-4 py-12">
        <h1 className="text-4xl font-bold mb-6">About CampusForge</h1>
        <p className="text-lg text-gray-700 mb-4">
          AI-powered student collaboration platform designed to enhance learning and teamwork.
        </p>
        <p className="text-gray-600">
          This is the Phase 1 starter template. Features will be added incrementally.
        </p>
      </main>
      <Footer />
    </div>
  );
};

export default About;