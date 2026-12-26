const Project = require('../models/Project');
const Task = require('../models/Task');
const Milestone = require('../models/Milestone');
const TimeLog = require('../models/TimeLog');

async function recalculateProjectProgress(projectId) {
  const project = await Project.findById(projectId);
  if (!project) return null;

  const [tasks, milestones, timeAgg] = await Promise.all([
    Task.find({ project: projectId, status: { $ne: 'Cancelled' } }).select('status progressPercentage actualHours').lean(),
    Milestone.find({ project: projectId }).select('status weight progressPercentage').lean(),
    TimeLog.aggregate([
      { $match: { project: project._id } },
      { $group: { _id: null, total: { $sum: '$hours' } } },
    ]),
  ]);

  let progress = 0;
  if (project.progressMode === 'weighted_milestones' && milestones.length > 0) {
    const totalWeight = milestones.reduce((s, m) => s + (Number(m.weight) || 1), 0);
    const weightedSum = milestones.reduce((s, m) => {
      const pct = m.status === 'Completed' ? 100 : Number(m.progressPercentage) || 0;
      return s + pct * (Number(m.weight) || 1);
    }, 0);
    progress = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  } else if (tasks.length > 0) {
    const sum = tasks.reduce((s, t) => {
      if (t.status === 'Completed') return s + 100;
      return s + (Number(t.progressPercentage) || 0);
    }, 0);
    progress = Math.round(sum / tasks.length);
  }

  const timeLogHours = Math.round(((timeAgg[0]?.total || 0)) * 100) / 100;
  const taskHours = Math.round(tasks.reduce((s, t) => s + (Number(t.actualHours) || 0), 0) * 100) / 100;

  project.progressPercentage = Math.min(100, Math.max(0, progress));
  project.actualHours = Math.max(timeLogHours, taskHours);
  if (project.progressPercentage === 100 && project.status === 'Active' && tasks.length > 0) {
    const allDone = tasks.every((t) => t.status === 'Completed');
    if (allDone && !project.actualCompletionDate) {
      project.actualCompletionDate = new Date();
    }
  }
  await project.save();
  return project;
}

module.exports = { recalculateProjectProgress };

