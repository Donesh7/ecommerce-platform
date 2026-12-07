const configuredApiOrigin = import.meta.env.VITE_API_URL?.replace(/\/$/, '');

export const API_BASE_URL = configuredApiOrigin
  ? `${configuredApiOrigin}/api/v1`
  : '/api/v1';
