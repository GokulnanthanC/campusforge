import React from 'react';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';

const Home = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4">
        <div className="text-center max-w-2xl">
          <h1 className="text-4xl font-bold mb-4 text-gray-900">
            Welcome to CampusForge
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            AI-powered student collaboration platform
          </p>
          <a href="/about" className="inline-block bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 transition-colors">
            Learn More
          </a>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Home;