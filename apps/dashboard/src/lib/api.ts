import { errorText } from './texts';

/** What the API refused, with the text to show for it. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(errorText(code));
  }
}

async function read<T>(response: Response): Promise<T> {
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T;
  const body = (await response.json().catch(() => ({}))) as { code?: string };
  const code = body.code ?? (response.status === 400 ? 'invalid_input' : 'unknown');
  if (response.status === 401 && code !== 'wrong_credentials') location.assign('/login');
  throw new ApiError(response.status, code);
}

const send = async (path: string, init?: RequestInit): Promise<Response> => {
  try {
    return await fetch(path, init);
  } catch {
    throw new ApiError(0, 'offline');
  }
};

const withBody =
  (method: string) =>
  async <T = void>(path: string, body: unknown = {}): Promise<T> =>
    read<T>(
      await send(`/api${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );

export const api = {
  get: async <T>(path: string): Promise<T> => read<T>(await send(`/api${path}`)),
  post: withBody('POST'),
  put: withBody('PUT'),
  patch: withBody('PATCH'),
  delete: async <T = void>(path: string): Promise<T> =>
    read<T>(await send(`/api${path}`, { method: 'DELETE' })),
  upload: async <T>(path: string, form: FormData): Promise<T> =>
    read<T>(await send(`/api${path}`, { method: 'POST', body: form })),
  signIn: async (email: string, password: string) =>
    read<{ mustChangePassword: boolean }>(
      await send('/session', { method: 'POST', body: JSON.stringify({ email, password }) }),
    ),
  signOut: async () => read<void>(await send('/session', { method: 'DELETE' })),
};

export const query = (values: Record<string, string | boolean | undefined>): string => {
  const used = Object.entries(values).filter(([, v]) => v !== undefined && v !== '');
  return used.length ? `?${new URLSearchParams(used.map(([k, v]) => [k, String(v)]))}` : '';
};
