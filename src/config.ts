const defaultHost = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';

export const API_BASE_URL: string =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  `http://${defaultHost}:8000`;
