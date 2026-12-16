import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

/** Shell for public pages (landing, about, login, register). */
const PublicLayout = ({ children }) => (
  <div className="flex min-h-screen flex-col">
    <Navbar />
    <main className="flex-1">{children ?? <Outlet />}</main>
    <Footer />
  </div>
);

export default PublicLayout;
