import axios from 'axios';
import { API_BASE_URL } from '../config/api';

let csrfToken: string | null = null;
let csrfTokenRequest: Promise<string> | null = null;
let csrfTokenGeneration = 0;

export function resetCsrfToken(): void {
  csrfTokenGeneration += 1;
  csrfToken = null;
  csrfTokenRequest = null;
}

export async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  if (!csrfTokenRequest) {
    const generation = csrfTokenGeneration;
    csrfTokenRequest = axios.get(`${API_BASE_URL}/auth/csrf-token`, { withCredentials: true })
      .then(response => {
        const receivedToken = response.data?.data?.csrfToken as string | undefined;
        if (!receivedToken) throw new Error('Unable to initialize request security token');
        if (generation === csrfTokenGeneration) csrfToken = receivedToken;
        return receivedToken;
      })
      .finally(() => {
        if (generation === csrfTokenGeneration) csrfTokenRequest = null;
      });
  }
  return csrfTokenRequest;
}

export async function csrfHeaders(): Promise<Record<string, string>> {
  return { 'X-CSRF-Token': await getCsrfToken() };
}
