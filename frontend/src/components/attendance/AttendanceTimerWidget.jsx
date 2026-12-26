import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Square, Coffee, Clock } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatTime } from '../../utils/formatters';
import { WORK_MODES } from '../../utils/constants';

export default function AttendanceTimerWidget({ onChanged, compact = false }) {
  const [statusData, setStatusData] = useState(null);
  const [workMode, setWorkMode] = useState('Office');
  const [elapsed, setElapsed] = useState('00:00:00');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await axiosClient.get('/attendance/me/status');
      setStatusData(res.data.data);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    load();
  }, []);

  const att = statusData?.attendance;
  const isCheckedIn = Boolean(att?.checkInTime && !att?.checkOutTime);
  const isOnBreak = Boolean(att?.breakStartedAt);

  useEffect(() => {
    if (!isCheckedIn) {
      setElapsed(att?.totalWorkingHours ? `${att.totalWorkingHours} hrs` : '00:00:00');
      return;
    }
    const tick = () => {
      const startMs = new Date(att.checkInTime).getTime();
      const breakMs = (att.breakDurationMinutes || 0) * 60000;
      const activeBreakMs = att.breakStartedAt ? Date.now() - new Date(att.breakStartedAt).getTime() : 0;
      const diff = Math.max(0, Date.now() - startMs - breakMs - activeBreakMs);
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setElapsed(`${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [att, isCheckedIn]);

  const act = async (endpoint, body = {}) => {
    setBusy(true);
    try {
      const res = await axiosClient.post(endpoint, body);
      toast.success(res.data.message);
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`card ${compact ? 'p-4' : 'p-5'} bg-gradient-to-r from-navy-900 to-brand-900 text-white border-0`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6 text-brand-300" />
          </div>
          <div>
            <p className="text-xs text-slate-300 font-medium">
              {isCheckedIn ? (isOnBreak ? 'Currently on Break' : 'Active Shift') : att?.checkOutTime ? 'Shift Completed Today' : 'Not Checked In'}
            </p>
            <p className="text-2xl font-bold font-mono tracking-tight">{elapsed}</p>
            {att?.checkInTime && (
              <p className="text-[11px] text-slate-300">
                In: {formatTime(att.checkInTime)}
                {att.checkOutTime && ` · Out: ${formatTime(att.checkOutTime)}`}
                {att.breakDurationMinutes > 0 && ` · Break: ${att.breakDurationMinutes}m`}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCheckedIn && !att?.checkOutTime && (
            <>
              <select
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-sm outline-none"
              >
                {WORK_MODES.map((m) => (
                  <option key={m} value={m} className="text-slate-900">{m}</option>
                ))}
              </select>
              <button
                disabled={busy}
                onClick={() => act('/attendance/check-in', { workMode })}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4" /> Check In
              </button>
            </>
          )}
          {isCheckedIn && (
            <>
              {!isOnBreak ? (
                <button
                  disabled={busy}
                  onClick={() => act('/attendance/break/start')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition-colors"
                >
                  <Coffee className="w-4 h-4" /> Start Break
                </button>
              ) : (
                <button
                  disabled={busy}
                  onClick={() => act('/attendance/break/end')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold transition-colors"
                >
                  <Play className="w-4 h-4" /> End Break
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => act('/attendance/check-out')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-semibold transition-colors"
              >
                <Square className="w-4 h-4" /> Check Out
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

