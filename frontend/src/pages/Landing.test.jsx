import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import Landing from './Landing';

describe('Landing page', () => {
  it('renders hero headline inside AuthProvider', () => {
    const value = {
      user: null,
      refreshUser: () => {},
      login: () => {},
      logout: () => {},
    };

    render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<Landing />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByText(/Turn campus ideas into/i)).toBeInTheDocument();
  });
});
