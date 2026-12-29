import { type NextRequest, NextResponse } from 'next/server';
import {
  accessOf,
  API_URL,
  clearTokens,
  forwardedFor,
  isOwnPage,
  refresh,
  refreshOf,
  setTokens,
  type Tokens,
} from '@/lib/session';

const answer = (status: number, code: string) => NextResponse.json({ code }, { status });

/** Passes a call on to the API with the session from the cookies. */
async function pass(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const reads = request.method === 'GET';
  if (!reads && !isOwnPage(request)) return answer(403, 'forbidden');
  const path = (await params).path.map(encodeURIComponent).join('/');
  const url = `${API_URL}/${path}${request.nextUrl.search}`;
  const type = request.headers.get('content-type');
  const body = reads ? undefined : await request.arrayBuffer();

  const call = (token: string | undefined) =>
    fetch(url, {
      method: request.method,
      headers: {
        ...forwardedFor(request),
        ...(type && body?.byteLength ? { 'content-type': type } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body?.byteLength ? body : undefined,
      cache: 'no-store',
    });

  try {
    let token = accessOf(request);
    let tokens: Tokens | null = null;
    const renew = async () => {
      const refreshToken = refreshOf(request);
      tokens = refreshToken ? await refresh(refreshToken) : null;
      token = tokens?.accessToken;
    };
    if (!token) await renew();
    let result = token ? await call(token) : null;
    if (result?.status === 401 && !tokens) {
      await renew();
      result = token ? await call(token) : null;
    }
    if (!result) {
      const signedOut = answer(401, 'session_ended');
      clearTokens(signedOut);
      return signedOut;
    }
    // The name of a file, such as an invoice.
    const name = result.headers.get('content-disposition');
    const response = new NextResponse(result.status === 204 ? null : result.body, {
      status: result.status,
      headers: {
        'content-type': result.headers.get('content-type') ?? 'application/json',
        'cache-control': 'private, no-store',
        ...(name ? { 'content-disposition': name } : {}),
      },
    });
    if (tokens) setTokens(request, response, tokens);
    return response;
  } catch (error) {
    console.error(`${request.method} /${path} failed:`, error);
    return answer(502, 'offline');
  }
}

export { pass as GET, pass as POST, pass as PUT, pass as PATCH, pass as DELETE };
