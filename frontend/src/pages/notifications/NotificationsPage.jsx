import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bell, CheckCheck } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { PageHeader, EmptyState, SkeletonRows } from '../../components/common';
import { formatDateTime } from '../../utils/formatters';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get('/notifications');
      setItems(res.data.data.notifications || []);
      setUnread(res.data.data.unreadCount || 0);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const markRead = async (n) => {
    if (!n.isRead) {
      await axiosClient.patch(`/notifications/${n._id}/read`).catch(() => {});
    }
    if (n.actionUrl) navigate(n.actionUrl);
    else load();
  };

  const markAll = async () => {
    try {
      await axiosClient.patch('/notifications/read-all');
      toast.success('All notifications marked as read');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle={`${unread} unread notification(s)`}
        actions={
          unread > 0 && (
            <button onClick={markAll} className="btn-secondary">
              <CheckCheck className="w-4 h-4" /> Mark All Read
            </button>
          )
        }
      />
      <div className="card overflow-hidden">
        {loading ? <SkeletonRows rows={5} /> : items.length === 0 ? <EmptyState icon={Bell} title="You're all caught up!" /> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((n) => (
              <div
                key={n._id}
                onClick={() => markRead(n)}
                className={`p-4 cursor-pointer flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${!n.isRead ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''}`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-2 h-2 rounded-full mt-2 shrink-0 ${!n.isRead ? 'bg-brand-600' : 'bg-transparent'}`} />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">{formatDateTime(n.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

