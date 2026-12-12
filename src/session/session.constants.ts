import type { Request } from 'express';

export const PARTICIPANT_COOKIE = 'navitrans_session';
export const ADMIN_COOKIE = 'navitrans_admin';

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

function isSecure(request: Request) {
  const forwarded = request.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return request.secure || proto === 'https';
}

export function cookieOptionsFor(request: Request) {
  const secure = isSecure(request);
  return {
    httpOnly: true,
    sameSite: secure ? ('none' as const) : ('lax' as const),
    secure,
    path: '/',
    maxAge: TWO_WEEKS_MS,
  };
}

export function clearCookieOptionsFor(request: Request) {
  const { maxAge: _maxAge, ...options } = cookieOptionsFor(request);
  return options;
}

export const SESSION_TTL_MS = TWO_WEEKS_MS;
