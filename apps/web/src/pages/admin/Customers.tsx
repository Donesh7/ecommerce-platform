import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

type Permission = { id: string; name: string; description?: string };
type Role = { id: string; name: string; permissions: { permission: Permission }[] };

export function AdminCustomers() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<any[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selectedRole, setSelectedRole] = useState('ADMIN');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const load = useCallback(async (searchQuery = debouncedSearch) => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.users.adminList({ page: 1, limit: 50, search: searchQuery || undefined });
      setCustomers(response.data.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Could not load customers.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  const loadRoles = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const response = await apiClient.users.listRolesAndPermissions();
      setRoles(response.data.data.roles || []);
      setPermissions(response.data.data.permissions || []);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Could not load role permissions.');
    }
  }, [isSuperAdmin]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadRoles(); }, [loadRoles]);
  useEffect(() => {
    const role = roles.find((item) => item.name === selectedRole);
    setSelectedPermissions(role?.permissions.map((entry) => entry.permission.name) || []);
  }, [roles, selectedRole]);

  const updateCustomer = async (id: string, kind: 'role' | 'status', value: string) => {
    try {
      if (kind === 'role') await apiClient.users.updateAdminRole(id, value);
      else await apiClient.users.updateAdminStatus(id, value);
      showToast({ type: 'success', title: 'Customer updated' });
      await load();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Could not update customer', message: err.response?.data?.error?.message || 'Please try again.' });
      await load();
    }
  };

  const saveRolePermissions = async () => {
    setSaving(true);
    try {
      await apiClient.users.updateRolePermissions(selectedRole, selectedPermissions);
      showToast({ type: 'success', title: 'Permissions saved' });
      await loadRoles();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Could not save permissions', message: err.response?.data?.error?.message || 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="container-custom min-h-[60vh] space-y-8 py-10">
      <header><h1 className="heading-2">Customers & access</h1><p className="mt-2 text-secondary-600">Manage customer accounts and administrator access.</p></header>
      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-secondary-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><h2 className="text-lg font-semibold">Customer accounts</h2><form onSubmit={(event) => { event.preventDefault(); void load(search.trim()); }}><input className="input" placeholder="Search name or email" value={search} onChange={(event) => setSearch(event.target.value)} /></form></div>
        <table className="min-w-full divide-y divide-secondary-200 text-left text-sm">
          <thead className="bg-secondary-50 text-secondary-600"><tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Status</th></tr></thead>
          <tbody className="divide-y divide-secondary-100">
            {customers.map((customer) => <tr key={customer.id}>
              <td className="px-4 py-3">{customer.firstName} {customer.lastName}<br/><span className="text-xs text-secondary-500">{customer.email}</span></td>
              <td className="px-4 py-3">{new Date(customer.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">{isSuperAdmin ? <select className="input py-1" value={customer.role} onChange={(event) => void updateCustomer(customer.id, 'role', event.target.value)}><option value="CUSTOMER">Customer</option><option value="ADMIN">Admin</option><option value="SUPER_ADMIN">Super admin</option></select> : customer.role}</td>
              <td className="px-4 py-3">{isSuperAdmin ? <select className="input py-1" value={customer.status} onChange={(event) => void updateCustomer(customer.id, 'status', event.target.value)}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="SUSPENDED">Suspended</option></select> : customer.status}</td>
            </tr>)}
            {!loading && customers.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-secondary-500">No customers found.</td></tr>}
            {loading && <tr><td colSpan={4} className="px-4 py-8 text-center text-secondary-500">Loading customers…</td></tr>}
          </tbody>
        </table>
      </div>

      {isSuperAdmin && <div className="rounded-xl border border-secondary-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Role permissions</h2>
        <p className="mt-1 text-sm text-secondary-600">Changes take effect on the next API request. Super admins retain full access.</p>
        <label className="mt-4 block max-w-xs text-sm font-medium">Role<select className="input mt-2" value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)}><option value="ADMIN">Admin</option><option value="CUSTOMER">Customer</option><option value="SUPER_ADMIN">Super admin</option></select></label>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {permissions.map((permission) => <label key={permission.id} className="flex items-start gap-2 rounded border border-secondary-200 p-3 text-sm"><input type="checkbox" checked={selectedPermissions.includes(permission.name)} onChange={(event) => setSelectedPermissions((current) => event.target.checked ? [...current, permission.name] : current.filter((name) => name !== permission.name))} /><span><strong>{permission.name}</strong>{permission.description && <span className="block text-secondary-500">{permission.description}</span>}</span></label>)}
        </div>
        <button className="btn-primary mt-5" disabled={saving} onClick={() => void saveRolePermissions()}>{saving ? 'Saving…' : 'Save permissions'}</button>
      </div>}
    </section>
  );
}

export default AdminCustomers;
