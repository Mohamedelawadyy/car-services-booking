import { type NextRequest, NextResponse } from 'next/server';
import {
  accessOf,
  API_URL,
  clearTokens,
  forwardedFor,
  isOwnPage,
  setTokens,
  type Tokens,
} from '@/lib/session';

/** Signs in, and keeps the tokens in cookies. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isOwnPage(request)) return NextResponse.json({ code: 'forbidden' }, { status: 403 });
  let result: Response;
  try {
    result = await fetch(`${API_URL}/staff/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': request.headers.get('user-agent') ?? '',
        ...forwardedFor(request),
      },
      body: await request.text(),
    });
  } catch (error) {
    console.error('Sign-in failed:', error);
    return NextResponse.json({ code: 'offline' }, { status: 502 });
  }
  const body = (await result.json()) as { tokens: Tokens; mustChangePassword: boolean };
  if (!result.ok) return NextResponse.json(body, { status: result.status });
  const response = NextResponse.json({ mustChangePassword: body.mustChangePassword });
  setTokens(request, response, body.tokens);
  return response;
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  if (!isOwnPage(request)) return NextResponse.json({ code: 'forbidden' }, { status: 403 });
  const token = accessOf(request);
  if (token) {
    await fetch(`${API_URL}/staff/auth/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    }).catch((error: unknown) => console.error('Sign-out failed:', error));
  }
  const response = new NextResponse(null, { status: 204 });
  clearTokens(response);
  return response;
}
