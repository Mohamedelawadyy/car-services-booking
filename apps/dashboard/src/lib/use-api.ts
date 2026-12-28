'use client';

import useSWR, { type SWRResponse } from 'swr';
import { api, ApiError } from './api';

/** Reads from the API and keeps the answer fresh. A null path waits. */
export const useApi = <T>(path: string | null, everyMs = 0): SWRResponse<T, ApiError> =>
  useSWR<T, ApiError>(path, api.get, {
    refreshInterval: everyMs,
    shouldRetryOnError: (error: ApiError) => error.status === 0 || error.status >= 500,
  });
