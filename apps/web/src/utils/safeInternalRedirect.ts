const REDIRECT_BASE = 'https://shop.invalid';

/** Keep post-auth navigation on the storefront origin. */
export function safeInternalRedirect(candidate: unknown): string {
  if (
    typeof candidate !== 'string' ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\')
  ) {
    return '/';
  }

  try {
    const target = new URL(candidate, REDIRECT_BASE);
    if (target.origin !== REDIRECT_BASE) return '/';
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return '/';
  }
}
