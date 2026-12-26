import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Download, Wallet, CheckSquare, AlertCircle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, StatCard, Badge, Modal, SkeletonRows, EmptyState } from '../../components/common';
import { PAYMENT_TYPES } from '../../utils/constants';
import { formatCurrency, downloadBlob } from '../../utils/formatters';

export default function PaymentsPage() {
  const { canAccessPayments } = useAuth();
  const [params] = useSearchParams();
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({});
  const [expenditure, setExpenditure] = useState([]);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openCreate, setOpenCreate] = useState(params.get('new') === '1');
  const [partialTarget, setPartialTarget] = useState(null);
  const [partialForm, setPartialForm] = useState({ amount: '', paymentMethod: 'Bank Transfer', transactionReference: '', note: '' });

  const [form, setForm] = useState({
    user: '', project: '', paymentType: 'Salary', paymentPeriod: new Date().toISOString().slice(0, 7),
    currency: 'INR', baseAmount: 0, bonus: 0, reimbursement: 0, deductions: 0, amountPaid: 0,
    dueDate: '', paymentMethod: 'Bank Transfer', transactionReference: '', adminNotes: '', isVisibleToMember: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get('/payments');
      setPayments(res.data.data.payments || []);
      setSummary(res.data.data.summary || {});
      setExpenditure(res.data.data.projectExpenditure || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (canAccessPayments) {
      axiosClient.get('/users?limit=100').then((r) => setUsers(r.data.data || [])).catch(() => {});
      axiosClient.get('/projects?limit=100').then((r) => setProjects(r.data.data || [])).catch(() => {});
    }
  }, [canAccessPayments]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post('/payments', form);
      toast.success('Payment record created');
      setOpenCreate(false);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handlePartial = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post(`/payments/${partialTarget._id}/partial`, partialForm);
      toast.success('Payment recorded');
      setPartialTarget(null);
      setPartialForm({ amount: '', paymentMethod: 'Bank Transfer', transactionReference: '', note: '' });
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const exportCSV = async () => {
    try {
      const res = await axiosClient.get('/payments/export', { responseType: 'blob' });
      downloadBlob(res.data, 'payments-report.csv');
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={canAccessPayments ? 'Payments & Finance Management' : 'My Payments'}
        subtitle={canAccessPayments ? 'Record salaries, stipends, contracts, partial payments, and project expenditure' : 'View your personal payment records'}
        actions={
          canAccessPayments && (
            <>
              <button onClick={exportCSV} className="btn-secondary"><Download className="w-4 h-4" /> Export CSV</button>
              <button onClick={() => setOpenCreate(true)} className="btn-primary"><Plus className="w-4 h-4" /> Add Payment</button>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Payable" value={formatCurrency(summary.totalPayable)} icon={Wallet} color="navy" />
        <StatCard title="Total Paid" value={formatCurrency(summary.totalPaid)} subtitle={`${summary.paidCount || 0} settled`} icon={CheckSquare} color="emerald" />
        <StatCard title="Outstanding" value={formatCurrency(summary.totalOutstanding)} subtitle={`${summary.overdueCount || 0} overdue`} icon={AlertCircle} color="amber" />
      </div>

      {canAccessPayments && expenditure.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold mb-4">Project Budget vs Actual Expenditure</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={expenditure}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="projectCode" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Legend />
                <Bar dataKey="budget" name="Budget" fill="#1e295d" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualPaid" name="Actual Paid" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? <SkeletonRows rows={5} /> : payments.length === 0 ? <EmptyState title="No payment records" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Code / Period</th>
                  <th className="text-left px-4 py-3">Member / Project</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-right px-4 py-3">Net Payable</th>
                  <th className="text-right px-4 py-3">Paid</th>
                  <th className="text-right px-4 py-3">Outstanding</th>
                  <th className="text-left px-4 py-3">Status</th>
                  {canAccessPayments && <th className="text-right px-4 py-3">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td className="px-4 py-3"><p className="font-mono text-xs font-semibold">{p.paymentCode}</p><p className="text-xs text-slate-500">{p.paymentPeriod}</p></td>
                    <td className="px-4 py-3"><p className="font-medium">{p.user?.fullName}</p><p className="text-xs text-slate-400">{p.project?.name || 'General'}</p></td>
                    <td className="px-4 py-3 text-xs">{p.paymentType}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatCurrency(p.netPayableAmount, p.currency)}</td>
                    <td className="px-4 py-3 text-right text-emerald-600">{formatCurrency(p.amountPaid, p.currency)}</td>
                    <td className="px-4 py-3 text-right text-amber-600">{formatCurrency(p.outstandingAmount, p.currency)}</td>
                    <td className="px-4 py-3"><Badge label={p.status} /></td>
                    {canAccessPayments && (
                      <td className="px-4 py-3 text-right">
                        {p.outstandingAmount > 0 && (
                          <button onClick={() => { setPartialTarget(p); setPartialForm((f) => ({ ...f, amount: p.outstandingAmount })); }} className="text-xs font-semibold text-brand-600 hover:underline">Record Payment</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title="Create Payment Record" size="lg">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-text">Team Member *</label>
            <select required value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} className="input-field">
              <option value="">Select Member</option>
              {users.map((u) => <option key={u._id} value={u._id}>{u.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Project (Optional)</label>
            <select value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} className="input-field">
              <option value="">General / Overhead</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Type</label>
            <select value={form.paymentType} onChange={(e) => setForm({ ...form, paymentType: e.target.value })} className="input-field">
              {PAYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div><label className="label-text">Payment Period *</label><input required value={form.paymentPeriod} onChange={(e) => setForm({ ...form, paymentPeriod: e.target.value })} placeholder="2026-12" className="input-field" /></div>
          <div><label className="label-text">Base Amount *</label><input type="number" min="0" required value={form.baseAmount} onChange={(e) => setForm({ ...form, baseAmount: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Bonus</label><input type="number" min="0" value={form.bonus} onChange={(e) => setForm({ ...form, bonus: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Reimbursement</label><input type="number" min="0" value={form.reimbursement} onChange={(e) => setForm({ ...form, reimbursement: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Deductions</label><input type="number" min="0" value={form.deductions} onChange={(e) => setForm({ ...form, deductions: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Amount Already Paid</label><input type="number" min="0" value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Due Date</label><input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label-text">Transaction Ref / Notes</label><input value={form.transactionReference} onChange={(e) => setForm({ ...form, transactionReference: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2 flex justify-end gap-2"><button type="button" onClick={() => setOpenCreate(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Save Record</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(partialTarget)} onClose={() => setPartialTarget(null)} title={`Record Payment — ${partialTarget?.paymentCode}`} size="sm">
        <form onSubmit={handlePartial} className="space-y-4">
          <div><label className="label-text">Amount ({partialTarget?.currency}) *</label><input type="number" step="0.01" required value={partialForm.amount} onChange={(e) => setPartialForm({ ...partialForm, amount: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Method</label><input value={partialForm.paymentMethod} onChange={(e) => setPartialForm({ ...partialForm, paymentMethod: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Transaction Reference</label><input value={partialForm.transactionReference} onChange={(e) => setPartialForm({ ...partialForm, transactionReference: e.target.value })} className="input-field" /></div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setPartialTarget(null)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Record</button></div>
        </form>
      </Modal>
    </div>
  );
}

