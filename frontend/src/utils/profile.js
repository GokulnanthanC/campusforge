/**
 * Shared profile presentation helpers (used by Dashboard, MyProfile,
 * EditProfile, and StudentCard).
 */

/**
 * Validate a profile picture URL before rendering it.
 * Only plain https: URLs are shown, and only via <img src> (never as a
 * clickable href). Anything else falls back to initials.
 */
export const getSafeProfilePicture = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};

export const getInitials = (fullName) =>
  (fullName || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';

export const YEAR_LABELS = { 1: '1st year', 2: '2nd year', 3: '3rd year', 4: '4th year' };

export const getYearLabel = (yearOfStudy) => YEAR_LABELS[yearOfStudy] ?? null;

export default { getSafeProfilePicture, getInitials, YEAR_LABELS, getYearLabel };
