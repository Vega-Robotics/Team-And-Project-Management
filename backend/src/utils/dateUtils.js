/**
 * Timezone-aware date utilities.
 * Timestamps are stored in UTC in MongoDB and formatted/grouped in the org timezone (default Asia/Kolkata).
 */

function getDateKey(date = new Date(), timeZone = 'Asia/Kolkata') {
  const d = new Date(date);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(d); // YYYY-MM-DD
}

function getMonthKey(date = new Date(), timeZone = 'Asia/Kolkata') {
  return getDateKey(date, timeZone).slice(0, 7); // YYYY-MM
}

function getWeekBounds(date = new Date(), timeZone = 'Asia/Kolkata') {
  const key = getDateKey(date, timeZone);
  const [y, m, d] = key.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const day = utcDate.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(utcDate);
  monday.setUTCDate(utcDate.getUTCDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = (dt) => dt.toISOString().slice(0, 10);
  return { startKey: fmt(monday), endKey: fmt(sunday), startDate: monday, endDate: new Date(sunday.getTime() + 86399999) };
}

function getMonthBounds(date = new Date(), timeZone = 'Asia/Kolkata') {
  const key = getDateKey(date, timeZone);
  const [y, m] = key.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  return {
    startKey: start.toISOString().slice(0, 10),
    endKey: end.toISOString().slice(0, 10),
    startDate: start,
    endDate: end,
  };
}

function dateKeyToUtcRange(startKey, endKey) {
  const start = startKey ? new Date(`${startKey}T00:00:00.000Z`) : null;
  const end = endKey ? new Date(`${endKey}T23:59:59.999Z`) : null;
  return { start, end };
}

function hoursBetween(start, end, breakMinutes = 0) {
  if (!start || !end) return 0;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms <= 0) return 0;
  const totalMinutes = Math.max(0, ms / 60000 - Math.max(0, Number(breakMinutes) || 0));
  return Math.round((totalMinutes / 60) * 100) / 100;
}

function countWorkingDaysBetween(startKey, endKey, workingDays = [1, 2, 3, 4, 5]) {
  if (!startKey || !endKey) return 0;
  const start = new Date(`${startKey}T00:00:00.000Z`);
  const end = new Date(`${endKey}T00:00:00.000Z`);
  if (end < start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    if (workingDays.includes(cur.getUTCDay())) count += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

function formatInTimezone(date, timeZone = 'Asia/Kolkata') {
  if (!date) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(date));
}

module.exports = {
  getDateKey,
  getMonthKey,
  getWeekBounds,
  getMonthBounds,
  dateKeyToUtcRange,
  hoursBetween,
  countWorkingDaysBetween,
  formatInTimezone,
};

