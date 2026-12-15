import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are disabled in this project, so Testing Library's
// automatic cleanup is not registered — unmount after every test
// explicitly, otherwise renders leak between tests in the same file.
afterEach(() => {
  cleanup();
});
