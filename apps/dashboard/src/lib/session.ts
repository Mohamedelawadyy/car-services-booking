import 'server-only';
import type { NextRequest, NextResponse } from 'next/server';

export const API_URL = process.env['API_URL'] ?? 'http://localhost:3000/v1';

const ACCESS = 'access';
const REFRESH = 'refresh';
const REFRESH_DAYS = 7;
/** Requests that left before the new cookies arrived still carry the old token. */
const REUSE_MS = 20_000;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** The browser never sees the tokens: scripts cannot read these cookies. */
export function setTokens(request: NextRequest, response: NextResponse, tokens: Tokens): void {
  const proto = request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol;
  const common = {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    secure: proto.startsWith('https'),
  } as const;
  response.cookies.set(ACCESS, tokens.accessToken, { ...common, maxAge: tokens.expiresIn - 30 });
  response.cookies.set(REFRESH, tokens.refreshToken, { ...common, maxAge: REFRESH_DAYS * 86_400 });
}

export function clearTokens(response: NextResponse): void {
  response.cookies.delete(ACCESS);
  response.cookies.delete(REFRESH);
}

export const accessOf = (request: NextRequest) => request.cookies.get(ACCESS)?.value;
export const refreshOf = (request: NextRequest) => request.cookies.get(REFRESH)?.value;

/** The API limits sign-in attempts by address, so it must see the real one. */
export function forwardedFor(request: NextRequest): Record<string, string> {
  const value = request.headers.get('x-forwarded-for');
  return value ? { 'x-forwarded-for': value } : {};
}

/** Changes are taken only from the dashboard's own pages. */
export const isOwnPage = (request: NextRequest): boolean =>
  (request.headers.get('sec-fetch-site') ?? 'same-origin') === 'same-origin';

const refreshing = new Map<string, Promise<Tokens | null>>();

/** Several requests with the same ended session share one refresh. */
export function refresh(refreshToken: string): Promise<Tokens | null> {
  const known = refreshing.get(refreshToken);
  if (known) return known;
  const result = fetch(`${API_URL}/staff/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  }).then(async (r) => {
    if (r.ok) return (await r.json()) as Tokens;
    if (r.status === 401) return null;
    throw new Error(`Refresh answered ${r.status}`);
  });
  refreshing.set(refreshToken, result);
  const forget = () => refreshing.delete(refreshToken);
  result.then(() => setTimeout(forget, REUSE_MS).unref(), forget);
  return result;
}
