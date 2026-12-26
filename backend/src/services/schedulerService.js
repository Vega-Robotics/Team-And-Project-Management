const cron = require('node-cron');
const Organization = require('../models/Organization');
const OrganizationSettings = require('../models/OrganizationSettings');
const ScheduledJob = require('../models/ScheduledJob');
const User = require('../models/User');
const Task = require('../models/Task');
const DailyUpdate = require('../models/DailyUpdate');
const { generateReport } = require('./reportService');
const { notifyMany } = require('./notificationService');
const { sendEmail } = require('./emailService');
const { getDateKey, getWeekBounds, getMonthBounds } = require('../utils/dateUtils');

let started = false;

async function runWithLock(orgId, jobName, runKey, handler) {
  let job;
  try {
    job = await ScheduledJob.create({
      organization: orgId,
      jobName,
      runKey,
      status: 'running',
      startedAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      return { skipped: true, reason: 'already_executed' };
    }
    throw err;
  }

  try {
    const result = await handler();
    job.status = 'completed';
    job.completedAt = new Date();
    job.result = result || {};
    await job.save();
    return { skipped: false, result };
  } catch (err) {
    job.status = 'failed';
    job.completedAt = new Date();
    job.error = err.message;
    await job.save();
    console.error(`[Scheduler:${jobName}] failed for org ${orgId}:`, err.message);
    return { skipped: false, error: err.message };
  }
}

async function runDailyReports() {
  const orgs = await Organization.find({ isActive: true }).lean();
  for (const org of orgs) {
    const settings = await OrganizationSettings.findOne({ organization: org._id }).lean();
    const tz = settings?.timezone || 'Asia/Kolkata';
    const todayKey = getDateKey(new Date(), tz);
    await runWithLock(org._id, 'daily_report', `daily_report:${todayKey}`, async () => {
      const { report, duplicate } = await generateReport({
        orgId: org._id,
        type: 'daily',
        periodStartKey: todayKey,
        periodEndKey: todayKey,
        generationSource: 'scheduled',
        timeZone: tz,
      });
      if (!duplicate) {
        const admins = await User.find({ organization: org._id, role: 'admin', accountStatus: 'Active' }).select('_id email').lean();
        await notifyMany(
          admins.map((a) => a._id),
          {
            organization: org._id,
            type: 'report_generated',
            title: 'Daily Report Generated',
            message: `${report.title} is ready to view and export.`,
            relatedEntityType: 'report',
            relatedEntityId: report._id,
            actionUrl: '/reports',
          }
        );
        if (settings?.allowEmailReports && settings.reportRecipientEmails?.length) {
          await sendEmail({
            to: settings.reportRecipientEmails.join(','),
            subject: `[Vega Robotics] ${report.title}`,
            text: `Daily report generated.\nCompleted Tasks: ${report.summary.completedTasks}\nBlocked: ${report.summary.blockedTasks}\nTotal Hours: ${report.summary.totalActualHours}h`,
          });
        }
      }
      return { reportId: report._id, duplicate };
    });
  }
}

async function runWeeklyReports() {
  const orgs = await Organization.find({ isActive: true }).lean();
  for (const org of orgs) {
    const settings = await OrganizationSettings.findOne({ organization: org._id }).lean();
    const tz = settings?.timezone || 'Asia/Kolkata';
    const { startKey, endKey } = getWeekBounds(new Date(), tz);
    await runWithLock(org._id, 'weekly_report', `weekly_report:${startKey}:${endKey}`, async () => {
      const { report, duplicate } = await generateReport({
        orgId: org._id,
        type: 'weekly',
        periodStartKey: startKey,
        periodEndKey: endKey,
        generationSource: 'scheduled',
        timeZone: tz,
      });
      if (!duplicate) {
        const admins = await User.find({ organization: org._id, role: 'admin', accountStatus: 'Active' }).select('_id').lean();
        await notifyMany(
          admins.map((a) => a._id),
          {
            organization: org._id,
            type: 'report_generated',
            title: 'Weekly Report Generated',
            message: `${report.title} has been automatically generated.`,
            relatedEntityType: 'report',
            relatedEntityId: report._id,
            actionUrl: '/reports',
          }
        );
      }
      return { reportId: report._id, duplicate };
    });
  }
}

async function runMonthlyReports() {
  const orgs = await Organization.find({ isActive: true }).lean();
  for (const org of orgs) {
    const settings = await OrganizationSettings.findOne({ organization: org._id }).lean();
    const tz = settings?.timezone || 'Asia/Kolkata';
    const { startKey, endKey } = getMonthBounds(new Date(), tz);
    const todayKey = getDateKey(new Date(), tz);
    if (todayKey !== endKey) continue; // Only run on actual last day of month
    await runWithLock(org._id, 'monthly_report', `monthly_report:${startKey}:${endKey}`, async () => {
      const { report, duplicate } = await generateReport({
        orgId: org._id,
        type: 'monthly',
        periodStartKey: startKey,
        periodEndKey: endKey,
        generationSource: 'scheduled',
        timeZone: tz,
      });
      return { reportId: report._id, duplicate };
    });
  }
}

async function runDeadlineAndMissingUpdateReminders() {
  const orgs = await Organization.find({ isActive: true }).lean();
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  for (const org of orgs) {
    const settings = await OrganizationSettings.findOne({ organization: org._id }).lean();
    const tz = settings?.timezone || 'Asia/Kolkata';
    const todayKey = getDateKey(now, tz);

    await runWithLock(org._id, 'deadline_reminders', `deadline_reminders:${todayKey}`, async () => {
      const [upcoming, overdue] = await Promise.all([
        Task.find({
          organization: org._id,
          status: { $nin: ['Completed', 'Cancelled'] },
          dueDate: { $gte: now, $lte: tomorrow },
        }).lean(),
        Task.find({
          organization: org._id,
          status: { $nin: ['Completed', 'Cancelled'] },
          dueDate: { $lt: now },
        }).lean(),
      ]);

      for (const task of upcoming) {
        await notifyMany(task.assignees, {
          organization: org._id,
          type: 'task_deadline',
          title: 'Upcoming Task Deadline',
          message: `Task "${task.title}" (${task.taskCode}) is due within 24 hours.`,
          relatedEntityType: 'task',
          relatedEntityId: task._id,
          actionUrl: '/tasks',
        });
      }
      for (const task of overdue) {
        await notifyMany(task.assignees, {
          organization: org._id,
          type: 'task_overdue',
          title: 'Task Overdue',
          message: `Task "${task.title}" (${task.taskCode}) is overdue. Please update status or report blockers.`,
          relatedEntityType: 'task',
          relatedEntityId: task._id,
          actionUrl: '/tasks',
        });
      }
      return { upcomingCount: upcoming.length, overdueCount: overdue.length };
    });

    await runWithLock(org._id, 'missing_update_reminder', `missing_update_reminder:${todayKey}`, async () => {
      const members = await User.find({
        organization: org._id,
        role: 'member',
        accountStatus: 'Active',
      }).select('_id').lean();
      const submitted = await DailyUpdate.distinct('user', {
        organization: org._id,
        dateKey: todayKey,
        status: { $ne: 'Draft' },
      });
      const submittedSet = new Set(submitted.map(String));
      const missingIds = members.filter((m) => !submittedSet.has(String(m._id))).map((m) => m._id);
      if (missingIds.length > 0) {
        await notifyMany(missingIds, {
          organization: org._id,
          type: 'missing_daily_update',
          title: 'Daily Update Reminder',
          message: `Please submit your daily work update for ${todayKey}.`,
          relatedEntityType: 'daily_update',
          actionUrl: '/daily-updates',
        });
      }
      return { remindedCount: missingIds.length };
    });
  }
}

function startScheduler() {
  if (started) return;
  started = true;
  // Daily report at 20:30 IST
  cron.schedule('30 20 * * *', () => runDailyReports(), { timezone: 'Asia/Kolkata' });
  // Weekly report Friday 21:00 IST
  cron.schedule('0 21 * * 5', () => runWeeklyReports(), { timezone: 'Asia/Kolkata' });
  // Monthly report check at 22:00 IST (days 28-31)
  cron.schedule('0 22 28-31 * *', () => runMonthlyReports(), { timezone: 'Asia/Kolkata' });
  // Deadline & missing update reminders at 18:00 IST weekdays
  cron.schedule('0 18 * * 1-5', () => runDeadlineAndMissingUpdateReminders(), { timezone: 'Asia/Kolkata' });
  console.log('Scheduler initialized (daily, weekly, monthly reports & reminders).');
}

module.exports = {
  startScheduler,
  runDailyReports,
  runWeeklyReports,
  runMonthlyReports,
  runDeadlineAndMissingUpdateReminders,
};

