export const PARTICIPANT_COOKIE = 'navitrans_session';
export const ADMIN_COOKIE = 'navitrans_admin';

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: false,
  path: '/',
  maxAge: TWO_WEEKS_MS,
};

export const clearCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: false,
  path: '/',
};

export const SESSION_TTL_MS = TWO_WEEKS_MS;
