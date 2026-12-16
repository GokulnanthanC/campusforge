import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App.jsx';

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
});

describe('App top-level routing', () => {
  it('renders Landing page components inside PublicLayout at /', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(await screen.findByText(/Turn campus ideas into/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Create free account/i }).length).toBeGreaterThan(0);
  });

  it('renders Login page components inside PublicLayout at /login', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Welcome back/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email/i)).toBeInTheDocument();
  });

  it('renders Register page components inside PublicLayout at /register', async () => {
    window.history.pushState({}, '', '/register');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Create your account/i })).toBeInTheDocument();
  });

  it('renders About page components inside PublicLayout at /about', async () => {
    window.history.pushState({}, '', '/about');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /About CampusForge/i })).toBeInTheDocument();
  });
});
