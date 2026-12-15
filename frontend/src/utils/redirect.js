/**
 * Validate a post-login redirect target.
 *
 * Only internal paths are honored: the value must be a string path starting
 * with a single '/', with no backslash, and must resolve to the current
 * origin. Protocol-relative URLs ('//evil.example'), absolute URLs, and
 * backslash tricks all fall back to the dashboard. This closes the
 * open-redirect hole where a crafted link bounces a freshly logged-in
 * user to a phishing site.
 */
export const getSafeRedirectPath = (from, fallback = '/dashboard') => {
  const raw =
    typeof from === 'string'
      ? from
      : from && typeof from.pathname === 'string'
        ? `${from.pathname}${from.search || ''}${from.hash || ''}`
        : null;

  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return fallback;
  }

  try {
    const resolved = new URL(raw, window.location.origin);
    if (resolved.origin !== window.location.origin) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
};

export default getSafeRedirectPath;
