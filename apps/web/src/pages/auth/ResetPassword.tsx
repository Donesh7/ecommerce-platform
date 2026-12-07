import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/api';
import { Button } from '../../components/ui/Button';

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!token) return setError('This reset link is missing its token. Request a new link.');
    if (password.length < 8) return setError('Your password must contain at least 8 characters.');
    if (password !== confirmPassword) return setError('The passwords do not match.');

    setSaving(true);
    try {
      await apiClient.auth.resetPassword({ token, password });
      setComplete(true);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'This reset link could not be used. Request a new one and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-secondary-50 px-4 py-12">
      <section className="mx-auto max-w-md rounded-2xl border border-secondary-200 bg-white p-8 shadow-sm">
        <h1 className="heading-3">Reset your password</h1>
        {complete ? (
          <div className="mt-4 space-y-5">
            <p className="text-secondary-600">Your password has been updated. You can now sign in with it.</p>
            <Link to="/login" className="btn-primary inline-flex w-full justify-center">Go to sign in</Link>
          </div>
        ) : (
          <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)}>
            <label className="label block">New password
              <input className="input mt-2" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label className="label block">Confirm new password
              <input className="input mt-2" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </label>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <Button type="submit" className="w-full" loading={saving}>Save new password</Button>
            <p className="text-center text-sm text-secondary-600"><Link className="text-primary-700 hover:underline" to="/forgot-password">Request another reset link</Link></p>
          </form>
        )}
      </section>
    </main>
  );
}

export default ResetPassword;
