export interface GuestSessionCrypto {
  randomUUID?: () => string;
  getRandomValues: (values: Uint8Array) => Uint8Array;
}

export function createGuestSessionId(cryptoSource: GuestSessionCrypto): string {
  if (cryptoSource.randomUUID) {
    return cryptoSource.randomUUID();
  }

  const randomBytes = cryptoSource.getRandomValues(new Uint8Array(16));
  const token = Array.from(randomBytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `guest-${token}`;
}
