import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, Search } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useDebounce } from '../../hooks/useDebounce';
import { PageHeader, Badge, SkeletonRows, EmptyState } from '../../components/common';
import { formatDateTime } from '../../utils/formatters';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [entityType, setEntityType] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (entityType) qs.set('entityType', entityType);
      const res = await axiosClient.get(`/audit-logs?${qs.toString()}`);
      setLogs(res.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, entityType]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-5">
      <PageHeader title="Audit Logs" subtitle="Admin-only security trail of actions, permission edits, approvals, and financial changes" />

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search actions, actor, description..." className="input-field pl-9 py-2" />
        </div>
        <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Entities</option>
          {['User', 'Project', 'Task', 'Attendance', 'LeaveRequest', 'Payment', 'Document', 'Report', 'Asset', 'OrganizationSettings'].map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
      </div>

      <div className="card overflow-hidden">
        {loading ? <SkeletonRows rows={6} /> : logs.length === 0 ? <EmptyState icon={ShieldCheck} title="No audit logs found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Timestamp</th>
                  <th className="text-left px-4 py-3">Actor</th>
                  <th className="text-left px-4 py-3">Action</th>
                  <th className="text-left px-4 py-3">Entity</th>
                  <th className="text-left px-4 py-3">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((l) => (
                  <tr key={l._id}>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                    <td className="px-4 py-3 text-xs font-medium">{l.actorName} <span className="text-slate-400 capitalize">({l.actorRole})</span></td>
                    <td className="px-4 py-3"><Badge label={l.action} /></td>
                    <td className="px-4 py-3 text-xs">{l.entityType}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{l.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

