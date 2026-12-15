import { describe, it, expect } from 'vitest';
import { getSafeRedirectPath } from './redirect.js';

describe('getSafeRedirectPath', () => {
  it('allows internal paths', () => {
    expect(getSafeRedirectPath('/dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('/dashboard?tab=projects#top')).toBe(
      '/dashboard?tab=projects#top'
    );
  });

  it('accepts React Router location objects', () => {
    expect(getSafeRedirectPath({ pathname: '/dashboard', search: '?a=1', hash: '' })).toBe(
      '/dashboard?a=1'
    );
  });

  it('rejects protocol-relative URLs', () => {
    expect(getSafeRedirectPath('//evil.example/phish')).toBe('/dashboard');
  });

  it('rejects absolute external URLs', () => {
    expect(getSafeRedirectPath('https://evil.example/phish')).toBe('/dashboard');
  });

  it('rejects backslash tricks', () => {
    expect(getSafeRedirectPath('/\\evil.example')).toBe('/dashboard');
  });

  it('falls back for missing or non-string values', () => {
    expect(getSafeRedirectPath(null)).toBe('/dashboard');
    expect(getSafeRedirectPath(undefined)).toBe('/dashboard');
    expect(getSafeRedirectPath(42)).toBe('/dashboard');
    expect(getSafeRedirectPath('dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('')).toBe('/dashboard');
  });

  it('respects a custom fallback', () => {
    expect(getSafeRedirectPath('//evil.example', '/')).toBe('/');
  });
});
