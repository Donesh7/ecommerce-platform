import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/api';
import { Button } from '../../components/ui/Button';

type VerificationState = 'ready' | 'verifying' | 'verified' | 'error';

export function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [state, setState] = useState<VerificationState>(token ? 'verifying' : 'ready');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiClient.auth.verifyEmail(token)
      .then(() => {
        if (active) setState('verified');
      })
      .catch((error: any) => {
        if (active) {
          setState('error');
          setMessage(error.response?.data?.error?.message || 'This verification link is invalid or expired. Request a new one below.');
        }
      });
    return () => { active = false; };
  }, [token]);

  const resend = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setSending(true);
    try {
      await apiClient.auth.resendVerification(email);
      setMessage('If this account needs verification, a new link has been sent. Check your inbox and spam folder.');
      setState('ready');
    } catch (error: any) {
      setMessage(error.response?.data?.error?.message || 'The verification email could not be sent. Please try again later.');
      setState('error');
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="min-h-[70vh] bg-secondary-50 px-4 py-12">
      <section className="mx-auto max-w-md rounded-2xl border border-secondary-200 bg-white p-8 text-center shadow-sm">
        {state === 'verifying' ? (
          <>
            <h1 className="heading-3">Verifying your email</h1>
            <p className="mt-3 text-secondary-600">Please wait while we confirm your email address.</p>
          </>
        ) : state === 'verified' ? (
          <>
            <h1 className="heading-3">Email verified</h1>
            <p className="mt-3 text-secondary-600">Your account is active. You can now sign in.</p>
            <Link to="/login" className="btn-primary mt-6 inline-flex w-full justify-center">Continue to sign in</Link>
          </>
        ) : (
          <>
            <h1 className="heading-3">Verify your email</h1>
            <p className="mt-3 text-secondary-600">We’ll send a one-use verification link. It expires after 24 hours.</p>
            {message && <p role={state === 'error' ? 'alert' : 'status'} className={`mt-4 text-sm ${state === 'error' ? 'text-red-600' : 'text-green-700'}`}>{message}</p>}
            <form onSubmit={(event) => void resend(event)} className="mt-6 space-y-4 text-left">
              <label className="label block">Email address
                <input className="input mt-2" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <Button type="submit" className="w-full" loading={sending}>Resend verification email</Button>
            </form>
            <p className="mt-5 text-sm text-secondary-600"><Link to="/login" className="text-primary-700 hover:underline">Back to sign in</Link></p>
          </>
        )}
      </section>
    </main>
  );
}

export default VerifyEmail;
