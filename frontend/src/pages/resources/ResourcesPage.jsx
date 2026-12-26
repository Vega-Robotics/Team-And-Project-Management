import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Plus, Cpu, Users, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, Tabs, StatCard, Badge, ProgressBar, Modal, SkeletonRows, EmptyState } from '../../components/common';

export default function ResourcesPage() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState('utilization');
  const [util, setUtil] = useState(null);
  const [assets, setAssets] = useState([]);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [skillFilter, setSkillFilter] = useState('');

  const [allocOpen, setAllocOpen] = useState(false);
  const [allocForm, setAllocForm] = useState({ user: '', project: '', allocatedHours: 20, notes: '' });
  const [assetOpen, setAssetOpen] = useState(false);
  const [assetForm, setAssetForm] = useState({ name: '', category: 'Laptop', serialNumber: '', condition: 'New', purchaseValue: 0 });
  const [assignModal, setAssignModal] = useState(null);
  const [assignForm, setAssignForm] = useState({ assignedTo: '', project: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, aRes] = await Promise.all([
        axiosClient.get(`/resources/utilization?skill=${encodeURIComponent(skillFilter)}`),
        axiosClient.get('/assets'),
      ]);
      setUtil(uRes.data.data);
      setAssets(aRes.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [skillFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axiosClient.get('/users?limit=100').then((r) => setUsers(r.data.data || [])).catch(() => {});
    axiosClient.get('/projects?limit=100').then((r) => setProjects(r.data.data || [])).catch(() => {});
  }, []);

  const saveAllocation = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post('/resources/allocations', allocForm);
      toast.success('Allocation saved');
      setAllocOpen(false);
      load();
    } catch (err) { toast.error(err.userMessage); }
  };

  const createAsset = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post('/assets', assetForm);
      toast.success('Hardware asset registered');
      setAssetOpen(false);
      load();
    } catch (err) { toast.error(err.userMessage); }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post(`/assets/${assignModal._id}/assign`, assignForm);
      toast.success('Asset assignment updated');
      setAssignModal(null);
      load();
    } catch (err) { toast.error(err.userMessage); }
  };

  const s = util?.summary || {};
  const resources = util?.resources || [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Resource Utilization & Hardware Assets"
        subtitle="Leave-adjusted allocation planning, workload charts, and equipment tracking"
        actions={
          isAdmin && (
            <>
              <button onClick={() => setAllocOpen(true)} className="btn-secondary"><Plus className="w-4 h-4" /> Allocate Hours</button>
              <button onClick={() => setAssetOpen(true)} className="btn-primary"><Cpu className="w-4 h-4" /> Add Asset</button>
            </>
          )
        }
      />

      <Tabs
        tabs={[
          { key: 'utilization', label: 'Team Utilization', count: resources.length },
          { key: 'assets', label: 'Hardware Assets', count: assets.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? <div className="card"><SkeletonRows rows={6} /></div> : tab === 'utilization' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard title="Avg Allocation" value={`${s.avgAllocationPercentage ?? 0}%`} subtitle={`${s.totalAssignedHours ?? 0}h assigned`} icon={Users} color="navy" />
            <StatCard title="Avg Utilization" value={`${s.avgUtilizationPercentage ?? 0}%`} subtitle={`${s.totalLoggedHours ?? 0}h logged`} icon={Users} color="brand" />
            <StatCard title="Overallocated" value={s.overallocatedCount ?? 0} icon={AlertTriangle} color="red" />
            <StatCard title="Available / Under" value={s.underallocatedCount ?? 0} icon={Users} color="emerald" />
          </div>

          <div className="card p-4 flex items-center gap-3">
            <input value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)} placeholder="Filter by skill (e.g. React, STM32, Python)..." className="input-field max-w-sm py-2" />
            <span className="text-xs text-slate-500">Week: {s.weekStartKey} → {s.weekEndKey}</span>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold mb-4">Allocation vs Actual Utilization (%)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resources.slice(0, 12).map((r) => ({ name: r.user.fullName.split(' ')[0], alloc: r.allocationPercentage, util: r.utilizationPercentage }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="alloc" name="Allocation %" fill="#1e295d" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="util" name="Utilization %" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3">Member</th>
                    <th className="text-left px-4 py-3">Avail. (Leave Adj.)</th>
                    <th className="text-left px-4 py-3">Assigned</th>
                    <th className="text-left px-4 py-3">Logged</th>
                    <th className="text-left px-4 py-3">Allocation %</th>
                    <th className="text-left px-4 py-3">Utilization %</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {resources.map((r) => (
                    <tr key={r.user._id}>
                      <td className="px-4 py-3"><p className="font-semibold">{r.user.fullName}</p><p className="text-xs text-slate-400">{(r.user.skills || []).slice(0, 3).join(', ')}</p></td>
                      <td className="px-4 py-3 text-xs">{r.availableHours}h {r.leaveDays > 0 && <span className="text-purple-600">(-{r.leaveDays}d leave)</span>}</td>
                      <td className="px-4 py-3 text-xs">{r.assignedHours}h</td>
                      <td className="px-4 py-3 text-xs font-semibold">{r.loggedHours}h</td>
                      <td className="px-4 py-3 w-36"><ProgressBar value={Math.min(100, r.allocationPercentage)} color={r.allocationPercentage > 100 ? 'red' : 'brand'} /></td>
                      <td className="px-4 py-3 w-36"><ProgressBar value={Math.min(100, r.utilizationPercentage)} color={r.utilizationPercentage > 100 ? 'red' : 'emerald'} /></td>
                      <td className="px-4 py-3"><Badge label={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          {assets.length === 0 ? <EmptyState icon={Cpu} title="No hardware assets registered" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3">Asset ID / Name</th>
                    <th className="text-left px-4 py-3">Category</th>
                    <th className="text-left px-4 py-3">Assigned To</th>
                    <th className="text-left px-4 py-3">Project</th>
                    <th className="text-left px-4 py-3">Condition</th>
                    <th className="text-left px-4 py-3">Status</th>
                    {isAdmin && <th className="text-right px-4 py-3">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {assets.map((a) => (
                    <tr key={a._id}>
                      <td className="px-4 py-3"><p className="font-semibold">{a.name}</p><p className="text-xs font-mono text-slate-400">{a.assetId} {a.serialNumber ? `· S/N ${a.serialNumber}` : ''}</p></td>
                      <td className="px-4 py-3 text-xs">{a.category}</td>
                      <td className="px-4 py-3 text-xs">{a.assignedTo?.fullName || '—'}</td>
                      <td className="px-4 py-3 text-xs">{a.project?.name || '—'}</td>
                      <td className="px-4 py-3 text-xs">{a.condition}</td>
                      <td className="px-4 py-3"><Badge label={a.status} /></td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => { setAssignModal(a); setAssignForm({ assignedTo: a.assignedTo?._id || '', project: a.project?._id || '', notes: '' }); }} className="text-xs font-semibold text-brand-600 hover:underline">
                            {a.assignedTo ? 'Reassign / Return' : 'Assign'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={allocOpen} onClose={() => setAllocOpen(false)} title="Allocate Weekly Hours" size="md">
        <form onSubmit={saveAllocation} className="space-y-4">
          <div><label className="label-text">Member *</label><select required value={allocForm.user} onChange={(e) => setAllocForm({ ...allocForm, user: e.target.value })} className="input-field"><option value="">Select Member</option>{users.map((u) => <option key={u._id} value={u._id}>{u.fullName}</option>)}</select></div>
          <div><label className="label-text">Project *</label><select required value={allocForm.project} onChange={(e) => setAllocForm({ ...allocForm, project: e.target.value })} className="input-field"><option value="">Select Project</option>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></div>
          <div><label className="label-text">Allocated Hours / Week *</label><input type="number" min="0" required value={allocForm.allocatedHours} onChange={(e) => setAllocForm({ ...allocForm, allocatedHours: e.target.value })} className="input-field" /></div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setAllocOpen(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Save</button></div>
        </form>
      </Modal>

      <Modal open={assetOpen} onClose={() => setAssetOpen(false)} title="Register Hardware Asset" size="md">
        <form onSubmit={createAsset} className="space-y-4">
          <div><label className="label-text">Asset Name *</label><input required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} placeholder="MacBook Pro 16 / STM32 Dev Kit" className="input-field" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label-text">Category</label><input value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })} className="input-field" /></div>
            <div><label className="label-text">Serial Number</label><input value={assetForm.serialNumber} onChange={(e) => setAssetForm({ ...assetForm, serialNumber: e.target.value })} className="input-field" /></div>
            <div><label className="label-text">Condition</label><select value={assetForm.condition} onChange={(e) => setAssetForm({ ...assetForm, condition: e.target.value })} className="input-field">{['New', 'Good', 'Fair', 'Needs Repair'].map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="label-text">Value (INR)</label><input type="number" value={assetForm.purchaseValue} onChange={(e) => setAssetForm({ ...assetForm, purchaseValue: e.target.value })} className="input-field" /></div>
          </div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setAssetOpen(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Register</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(assignModal)} onClose={() => setAssignModal(null)} title={`Assign / Return — ${assignModal?.name}`} size="sm">
        <form onSubmit={handleAssign} className="space-y-4">
          <div><label className="label-text">Assign To (leave blank to Return)</label><select value={assignForm.assignedTo} onChange={(e) => setAssignForm({ ...assignForm, assignedTo: e.target.value })} className="input-field"><option value="">— Return to Inventory —</option>{users.map((u) => <option key={u._id} value={u._id}>{u.fullName}</option>)}</select></div>
          <div><label className="label-text">Project (Optional)</label><select value={assignForm.project} onChange={(e) => setAssignForm({ ...assignForm, project: e.target.value })} className="input-field"><option value="">None</option>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></div>
          <div><label className="label-text">Notes</label><input value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} className="input-field" /></div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setAssignModal(null)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Save</button></div>
        </form>
      </Modal>
    </div>
  );
}

