/**
 * Normalize an Axios error into a display-ready shape for the UI.
 *
 * The CampusForge backend returns failures as:
 *   { success: false, message: string, details?: { [field]: string } }
 *
 * Pages consume { message, details } and render both as plain React text.
 * Known statuses are mapped to fixed, safe strings: a 401 never leaks which
 * credential was wrong, and a 5xx never surfaces internal server text.
 */
export const getApiError = (error) => {
  const response = error?.response;
  const data = response?.data;
  const status = response?.status;

  // No response at all -> network failure (offline, DNS, server down).
  if (!response) {
    return {
      message: 'Unable to reach the server. Please check your connection and try again.',
      details: null,
      status: null,
    };
  }

  const serverMessage =
    typeof data?.message === 'string' && data.message.trim() ? data.message : null;
  const details =
    data?.details && typeof data.details === 'object' ? data.details : null;

  switch (status) {
    case 400:
      return {
        message: serverMessage || 'Please check the highlighted fields and try again.',
        details,
        status,
      };
    case 401:
      // Login uses the generic wording; other 401s mean the session expired.
      return {
        message: 'Invalid email or password.',
        details: null,
        status,
      };
    case 409:
      return {
        message: serverMessage || 'That email is already registered.',
        details: null,
        status,
      };
    case 429:
      return {
        message: 'Too many attempts. Please wait a moment and try again.',
        details: null,
        status,
      };
    case 503:
      return {
        message: serverMessage || 'This service is temporarily unavailable. Please try again later.',
        details: null,
        status,
      };
    case 504:
      return {
        message: 'The request timed out. Please try again.',
        details: null,
        status,
      };
    default:
      if (status >= 500) {
        return {
          message: 'Something went wrong on our side. Please try again later.',
          details: null,
          status,
        };
      }
      return {
        message: serverMessage || 'Request failed. Please try again.',
        details,
        status,
      };
  }
};

export default getApiError;
