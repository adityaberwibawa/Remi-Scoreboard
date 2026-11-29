import { DEFAULT_BASE_URL } from '../api/client';
import { AccountApi } from '../auth/accountApi';

/**
 * Instance klien backend untuk push. Null bila build tidak punya URL backend
 * yang valid; UI menampilkan status "backend belum dikonfigurasi".
 */
export const PUSH_API: AccountApi | null = (() => {
  if (!DEFAULT_BASE_URL) return null;
  try {
    return new AccountApi(DEFAULT_BASE_URL);
  } catch {
    return null;
  }
})();

export function isPushBackendConfigured(): boolean {
  return PUSH_API !== null;
}
