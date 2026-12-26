import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Upload, Download, Search, FileText, Archive } from 'lucide-react';
import axiosClient, { API_BASE_URL } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { PageHeader, Badge, Modal, SkeletonRows, EmptyState } from '../../components/common';
import { DOCUMENT_CATEGORIES } from '../../utils/constants';
import { formatBytes, formatDate } from '../../utils/formatters';

export default function DocumentsPage() {
  const { isAdmin, isAdminOrManager } = useAuth();
  const [docs, setDocs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [projectFilter, setProjectFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  const [form, setForm] = useState({
    title: '', description: '', project: '', category: DOCUMENT_CATEGORIES[0],
    externalUrl: '', version: '1.0', accessLevel: 'project',
  });
  const [file, setFile] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (projectFilter) qs.set('project', projectFilter);
      if (categoryFilter) qs.set('category', categoryFilter);
      const res = await axiosClient.get(`/documents?${qs.toString()}`);
      setDocs(res.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, projectFilter, categoryFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axiosClient.get('/projects?limit=100').then((r) => setProjects(r.data.data || [])).catch(() => {});
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('file', file);
      await axiosClient.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Document uploaded');
      setUploadOpen(false);
      setFile(null);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const archiveDoc = async (id) => {
    try {
      await axiosClient.patch(`/documents/${id}/archive`);
      toast.success('Document archived');
      load();
    } catch (err) { toast.error(err.userMessage); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documentation Repository"
        subtitle="Project specifications, architecture docs, hardware schematics, and versioned files"
        actions={
          <button onClick={() => setUploadOpen(true)} className="btn-primary">
            <Upload className="w-4 h-4" /> Upload Document
          </button>
        }
      />

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents..." className="input-field pl-9 py-2" />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Projects</option>
          {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Categories</option>
          {DOCUMENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {loading ? <div className="card"><SkeletonRows rows={5} /></div> : docs.length === 0 ? (
        <div className="card"><EmptyState icon={FileText} title="No documents uploaded yet" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {docs.map((d) => (
            <div key={d._id} className="card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="p-2 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-600"><FileText className="w-5 h-5" /></div>
                  <Badge label={`v${d.currentVersion}`} />
                </div>
                <h3 className="font-semibold text-slate-900 dark:text-white">{d.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{d.project?.name} · {d.category}</p>
                {d.description && <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-2">{d.description}</p>}
              </div>
              <div className="pt-3 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>{d.fileSize ? formatBytes(d.fileSize) : 'External Link'} · {formatDate(d.updatedAt)}</span>
                <div className="flex items-center gap-2">
                  <a
                    href={d.storageType === 'external' ? d.externalUrl : `${API_BASE_URL}/documents/${d._id}/download`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 font-semibold hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" /> Open
                  </a>
                  {isAdmin && (
                    <button onClick={() => archiveDoc(d._id)} title="Archive" className="text-slate-400 hover:text-red-500"><Archive className="w-4 h-4" /></button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Project Document" size="lg">
        <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2"><label className="label-text">Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input-field" /></div>
          <div>
            <label className="label-text">Project *</label>
            <select required value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} className="input-field">
              <option value="">Select Project</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Category</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input-field">
              {DOCUMENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div><label className="label-text">Version</label><input value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} className="input-field" /></div>
          {isAdminOrManager && (
            <div>
              <label className="label-text">Access Level</label>
              <select value={form.accessLevel} onChange={(e) => setForm({ ...form, accessLevel: e.target.value })} className="input-field">
                <option value="project">Project Team</option>
                <option value="managers_and_admin">Managers &amp; Admin Only</option>
                <option value="admin_only">Admin Only</option>
              </select>
            </div>
          )}
          <div className="sm:col-span-2"><label className="label-text">Description</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Upload File (PDF, DOCX, XLSX, IMG, ZIP)</label><input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="input-field text-xs" /></div>
          <div><label className="label-text">Or External Link</label><input type="url" value={form.externalUrl} onChange={(e) => setForm({ ...form, externalUrl: e.target.value })} placeholder="https://..." className="input-field" /></div>
          <div className="sm:col-span-2 flex justify-end gap-2"><button type="button" onClick={() => setUploadOpen(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Upload</button></div>
        </form>
      </Modal>
    </div>
  );
}

