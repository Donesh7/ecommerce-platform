import { useEffect, useRef } from 'react';

interface GoogleCredentialResponse {
  credential?: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; callback: (response: GoogleCredentialResponse) => void }) => void;
          renderButton: (element: HTMLElement, options: { theme: string; size: string; shape: string; width: number; text: string }) => void;
        };
      };
    };
  }
}

const googleClientId = (import.meta as ImportMeta & { env: { VITE_GOOGLE_CLIENT_ID?: string } }).env.VITE_GOOGLE_CLIENT_ID?.trim() || '';

export function GoogleSignInButton({ onCredential, onError }: {
  onCredential: (credential: string) => void | Promise<void>;
  onError: (message: string) => void;
}) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef({ onCredential, onError });
  callbackRef.current = { onCredential, onError };

  useEffect(() => {
    if (!googleClientId || !buttonRef.current) return;
    let disposed = false;

    const renderGoogleButton = () => {
      if (disposed || !buttonRef.current || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: response => {
          if (!response.credential) {
            callbackRef.current.onError('Google did not return a sign-in credential. Please try again.');
            return;
          }
          Promise.resolve(callbackRef.current.onCredential(response.credential)).catch(error => {
            callbackRef.current.onError(error instanceof Error ? error.message : 'Google sign-in failed. Please try again.');
          });
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        width: Math.min(Math.floor(buttonRef.current.clientWidth || 360), 400),
        text: 'continue_with',
      });
    };

    if (window.google) {
      renderGoogleButton();
    } else {
      let script = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentity = 'true';
        document.head.appendChild(script);
      }
      script.addEventListener('load', renderGoogleButton);
      script.addEventListener('error', () => callbackRef.current.onError('Google sign-in could not load. Check your connection and try again.'), { once: true });
      if (window.google) renderGoogleButton();
    }

    return () => { disposed = true; };
  }, []);

  if (!googleClientId) {
    return <p className="text-center text-xs text-secondary-500">Google sign-in needs a Google OAuth client ID in the app configuration.</p>;
  }

  return <div ref={buttonRef} className="flex min-h-10 w-full justify-center" aria-label="Sign in with Google" />;
}
