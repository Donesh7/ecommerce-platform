import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../services/api';

type AuditRecord = {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  oldValues: unknown;
  newValues: unknown;
  createdAt: string;
  user?: { email: string; firstName: string; lastName: string } | null;
};

export function AdminAuditLogs() {
  const [rows, setRows] = useState<AuditRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.auditLogs.list({ page, limit: 25, action: action.trim() || undefined, entity: entity.trim() || undefined });
      setRows(response.data.data.data || []);
      setTotalPages(response.data.data.meta.totalPages || 1);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Could not load audit history.');
    } finally {
      setLoading(false);
    }
  }, [page, action, entity]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="container-custom min-h-[60vh] py-10">
      <h1 className="heading-2">Audit history</h1>
      <p className="mt-2 text-secondary-600">Review recorded administrative actions and their changes.</p>
      <form className="mt-6 flex flex-wrap gap-3" onSubmit={(event) => { event.preventDefault(); setPage(1); void load(); }}>
        <input className="input max-w-xs" aria-label="Filter by action" placeholder="Filter action" value={action} onChange={(event) => { setPage(1); setAction(event.target.value); }} />
        <input className="input max-w-xs" aria-label="Filter by entity" placeholder="Filter entity" value={entity} onChange={(event) => { setPage(1); setEntity(event.target.value); }} />
      </form>
      {error && <p role="alert" className="mt-5 rounded border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}
      <div className="mt-6 overflow-x-auto rounded-xl border border-secondary-200 bg-white">
        <table className="min-w-full divide-y divide-secondary-200 text-left text-sm">
          <thead className="bg-secondary-50 text-secondary-600"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th><th className="px-4 py-3">Change details</th></tr></thead>
          <tbody className="divide-y divide-secondary-100">
            {rows.map((row) => <tr key={row.id}>
              <td className="whitespace-nowrap px-4 py-3">{new Date(row.createdAt).toLocaleString()}</td>
              <td className="px-4 py-3">{row.user?.email || 'System'}</td>
              <td className="px-4 py-3 font-medium">{row.action}</td>
              <td className="px-4 py-3">{row.entity}<br/><span className="text-xs text-secondary-500">{row.entityId}</span></td>
              <td className="max-w-sm px-4 py-3"><details><summary className="cursor-pointer text-primary-700">View values</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify({ old: row.oldValues, new: row.newValues }, null, 2)}</pre></details></td>
            </tr>)}
            {!loading && rows.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-secondary-500">No audit records found.</td></tr>}
            {loading && <tr><td colSpan={5} className="px-4 py-10 text-center text-secondary-500">Loading audit history…</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span>Page {page} of {totalPages}</span>
        <div className="flex gap-2">
          <button className="btn-outline" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <button className="btn-outline" disabled={page >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </div>
    </section>
  );
}

export default AdminAuditLogs;
