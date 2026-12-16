import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { apiClient } from '../services/api';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { UserRound, Mail, Phone, Package, Heart, ShoppingBag, ArrowRight, ShieldCheck, CircleCheck, Sparkles, MapPin, Bell, Check } from 'lucide-react';

type ProfileForm = { firstName: string; lastName: string; phone: string };
type AccountNotification = { id: string; type: string; title: string; message: string; isRead: boolean; createdAt: string };

export function Account() {
  const { user, refreshUser, logout } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState<ProfileForm>({ firstName: '', lastName: '', phone: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<AccountNotification[]>([]);
  const [notificationsError, setNotificationsError] = useState('');
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [notificationPage, setNotificationPage] = useState(1);
  const [hasMoreNotifications, setHasMoreNotifications] = useState(false);
  const [loadingMoreNotifications, setLoadingMoreNotifications] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient.users.getProfile()
      .then(response => {
        const profile = response.data.data.user;
        if (active) setForm({ firstName: profile.firstName || '', lastName: profile.lastName || '', phone: profile.phone || '' });
      })
      .catch(requestError => {
        if (active) setError(requestError?.response?.data?.error?.message || 'Could not load your profile. Please try again.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    apiClient.notifications.list({ page: 1, limit: 10 })
      .then(response => {
        if (!active) return;
        setNotifications(response.data.data.data);
        setNotificationPage(response.data.data.meta.page);
        setHasMoreNotifications(response.data.data.meta.hasNext);
      })
      .catch(requestError => { if (active) setNotificationsError(requestError?.response?.data?.error?.message || 'Could not load notifications.'); });
    return () => { active = false; };
  }, []);

  const loadMoreNotifications = async () => {
    setLoadingMoreNotifications(true);
    setNotificationsError('');
    try {
      const nextPage = notificationPage + 1;
      const response = await apiClient.notifications.list({ page: nextPage, limit: 10 });
      setNotifications(current => [...current, ...response.data.data.data]);
      setNotificationPage(response.data.data.meta.page);
      setHasMoreNotifications(response.data.data.meta.hasNext);
    } catch (requestError: any) {
      setNotificationsError(requestError?.response?.data?.error?.message || 'Could not load more notifications.');
    } finally {
      setLoadingMoreNotifications(false);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    try {
      await apiClient.notifications.markAsRead(notificationId);
      setNotifications(current => current.map(item => item.id === notificationId ? { ...item, isRead: true } : item));
    } catch (requestError: any) {
      setNotificationsError(requestError?.response?.data?.error?.message || 'Could not update notification.');
    }
  };

  const markAllNotificationsRead = async () => {
    setMarkingAllRead(true);
    setNotificationsError('');
    try {
      await apiClient.notifications.markAllAsRead();
      setNotifications(current => current.map(item => ({ ...item, isRead: true })));
    } catch (requestError: any) {
      setNotificationsError(requestError?.response?.data?.error?.message || 'Could not update notifications.');
    } finally {
      setMarkingAllRead(false);
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiClient.users.updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || null,
      });
      await refreshUser();
      showToast({ type: 'success', title: 'Profile saved', message: 'Your account details were updated.' });
    } catch (requestError: any) {
      setError(requestError?.response?.data?.error?.message || requestError?.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" /></div>;

  const shortcuts = [
    { label: 'My orders', detail: 'Track and manage purchases', to: '/account/orders', icon: Package, color: 'bg-blue-50 text-blue-600' },
    { label: 'Wishlist', detail: 'Products you have saved', to: '/wishlist', icon: Heart, color: 'bg-rose-50 text-rose-600' },
    { label: 'Shopping cart', detail: 'Continue to checkout', to: '/cart', icon: ShoppingBag, color: 'bg-emerald-50 text-emerald-600' },
    { label: 'Browse products', detail: 'Find something you love', to: '/products', icon: Sparkles, color: 'bg-amber-50 text-amber-600' },
  ];

  return (
    <main className="min-h-[70vh] bg-secondary-50/70 py-8 sm:py-12">
      <div className="container-custom">
        <section className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-r from-primary-700 via-primary-600 to-emerald-500 px-6 py-8 text-white shadow-lg sm:px-9">
          <div className="absolute -right-8 -top-16 h-56 w-56 rounded-full bg-white/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <UserRound className="h-9 w-9" aria-hidden="true" />
              </div>
              <div>
                <p className="flex items-center gap-2 text-sm text-white/80"><CircleCheck className="h-4 w-4" /> Your Doomsday account</p>
                <h1 className="mt-1 text-3xl font-bold">Hi, {form.firstName || user?.firstName || 'there'}!</h1>
                <p className="mt-1 text-sm text-white/85">Manage your profile and get to your shopping shortcuts.</p>
              </div>
            </div>
            <Button type="button" variant="outline" className="border-white/50 bg-white/10 text-white hover:bg-white/20" onClick={() => void logout()}>
              Sign out
            </Button>
          </div>
        </section>

        <section aria-label="Account shortcuts" className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {shortcuts.map(({ label, detail, to, icon: Icon, color }) => (
            <Link key={label} to={to} className="group flex items-center gap-4 rounded-2xl border border-secondary-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${color}`}><Icon className="h-6 w-6" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold text-secondary-900">{label}</span><span className="mt-1 block text-xs text-secondary-500">{detail}</span></span>
              <ArrowRight className="h-4 w-4 text-secondary-400 transition group-hover:translate-x-1 group-hover:text-primary-600" aria-hidden="true" />
            </Link>
          ))}
        </section>

        <section aria-labelledby="notifications-heading" className="mb-8 rounded-2xl border border-secondary-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-secondary-100 pb-4">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700"><Bell className="h-5 w-5" /></span><div><h2 id="notifications-heading" className="text-xl font-semibold text-secondary-900">Notifications</h2><p className="text-sm text-secondary-500">Order and account updates.</p></div></div>
            {notifications.some(item => !item.isRead) && <Button type="button" variant="outline" loading={markingAllRead} onClick={() => void markAllNotificationsRead()}>Mark all read</Button>}
          </div>
          {notificationsError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{notificationsError}</p>}
          {notifications.length ? <><ul className="divide-y divide-secondary-100">{notifications.map(item => <li key={item.id} className={`flex items-start gap-4 py-4 ${item.isRead ? '' : 'bg-primary-50/40'}`}>
            <span className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${item.isRead ? 'bg-secondary-100 text-secondary-500' : 'bg-primary-100 text-primary-700'}`}><Bell className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-medium text-secondary-900">{item.title}</h3>{!item.isRead && <span className="rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-800">New</span>}</div><p className="mt-1 text-sm text-secondary-600">{item.message}</p><time className="mt-2 block text-xs text-secondary-500" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></div>
            {!item.isRead && <button type="button" onClick={() => void markNotificationRead(item.id)} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary-700 hover:bg-primary-100" aria-label={`Mark ${item.title} as read`}><Check className="h-4 w-4" /> Mark read</button>}
          </li>)}</ul>{hasMoreNotifications && <div className="pt-4 text-center"><Button type="button" variant="outline" loading={loadingMoreNotifications} onClick={() => void loadMoreNotifications()}>Load more</Button></div>}</> : <p className="py-6 text-center text-sm text-secondary-500">You’re all caught up. New updates will appear here.</p>}
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(270px,0.8fr)]">
          <form onSubmit={saveProfile} className="rounded-2xl border border-secondary-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6 flex items-center gap-3 border-b border-secondary-100 pb-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700"><UserRound className="h-5 w-5" /></span>
              <div><h2 className="text-xl font-semibold text-secondary-900">Profile details</h2><p className="text-sm text-secondary-500">Keep your contact information up to date.</p></div>
            </div>
            {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <label className="label flex items-center gap-2"><Mail className="h-4 w-4 text-secondary-400" /> Email address<input className="input mt-2" value={user?.email || ''} readOnly /></label>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="label">First name<input className="input mt-2" required maxLength={50} value={form.firstName} onChange={event => setForm(current => ({ ...current, firstName: event.target.value }))} /></label>
              <label className="label">Last name<input className="input mt-2" required maxLength={50} value={form.lastName} onChange={event => setForm(current => ({ ...current, lastName: event.target.value }))} /></label>
            </div>
            <label className="label mt-5 block"><span className="flex items-center gap-2"><Phone className="h-4 w-4 text-secondary-400" /> Phone number</span><input className="input mt-2" type="tel" autoComplete="tel" placeholder="+ country code and number" value={form.phone} onChange={event => setForm(current => ({ ...current, phone: event.target.value }))} /><span className="mt-1 block text-xs font-normal text-secondary-500">Use international format, for example +14155552671.</span></label>
            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-secondary-100 pt-5">
              <p className="flex items-center gap-2 text-xs text-secondary-500"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Your account information is private.</p>
              <Button type="submit" loading={saving}>Save profile</Button>
            </div>
          </form>

          <aside className="h-fit rounded-2xl border border-secondary-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><MapPin className="h-5 w-5" /></span><div><h2 className="font-semibold text-secondary-900">Need a hand?</h2><p className="text-xs text-secondary-500">Jump to a useful page.</p></div></div>
            <div className="space-y-2">
              {shortcuts.map(({ label, to, icon: Icon }) => <Link key={label} to={to} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-secondary-700 hover:bg-secondary-50 hover:text-primary-700"><Icon className="h-4 w-4" />{label}<ArrowRight className="ml-auto h-4 w-4 text-secondary-400" /></Link>)}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

export default Account;
