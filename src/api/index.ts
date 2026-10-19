import { createMockRepository } from './mock';
import { createRemoteRepository } from './remote';
import type { Repository } from './types';

/** Standart: "/api/v1" — dev/preview da Vite proxy, productionda nginx/Vercel orqali backendga uzatiladi. */
export const API_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');
export const IS_MOCK = import.meta.env.VITE_MOCK === '1';
export const APP_VERSION = '3.0.0';

export function createRepository(onUnauthorized: () => void): Repository {
  return IS_MOCK ? createMockRepository() : createRemoteRepository(API_URL, onUnauthorized);
}

export * from './types';
