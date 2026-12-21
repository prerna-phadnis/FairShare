import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client.js';

/** A 4xx won't change by asking again; network failures (status 0) and 5xx get two more tries. */
function shouldRetry(failureCount, error) {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000 },
      mutations: { retry: false },
    },
  });
}
