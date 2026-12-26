/**
 * Development Seed Script — populates MongoDB with realistic Software & Hardware company data.
 * Do NOT run in production unless intended.
 * Usage: npm run seed
 */
const bcrypt = require('bcryptjs');
const { connectDB } = require('../config/db');
const Organization = require('../models/Organization');
const OrganizationSettings = require('../models/OrganizationSettings');
const User = require('../models/User');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Milestone = require('../models/Milestone');
const Task = require('../models/Task');
const Attendance = require('../models/Attendance');
const TimeLog = require('../models/TimeLog');
const DailyUpdate = require('../models/DailyUpdate');
const LeaveRequest = require('../models/LeaveRequest');
const Payment = require('../models/Payment');
const Asset = require('../models/Asset');
const { recalculateProjectProgress } = require('../services/projectProgressService');
const { getDateKey } = require('../utils/dateUtils');

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run dev seed script in production!');
  }
  await connectDB();

  let org = await Organization.findOne({ code: 'VEGA-2026' });
  if (!org) {
    org = await Organization.create({
      name: 'Vega Robotics Pvt Ltd',
      code: 'VEGA-2026',
      industry: 'Software & Hardware Development',
      email: 'ops@vegarobotics.local',
      website: 'https://vegarobotics.local',
    });
  }
  await OrganizationSettings.findOneAndUpdate(
    { organization: org._id },
    { $setOnInsert: { organization: org._id, timezone: 'Asia/Kolkata', defaultCurrency: 'INR' } },
    { upsert: true }
  );

  const hash = await bcrypt.hash('Vega@12345', 10);

  async function upsertUser(data) {
    const existing = await User.findOne({ email: data.email });
    if (existing) return existing;
    return User.create({ organization: org._id, passwordHash: hash, emailVerified: true, accountStatus: 'Active', ...data });
  }

  const admin = await upsertUser({
    employeeId: 'ADM-0001',
    fullName: 'Vikram Mehta',
    email: 'admin@vegarobotics.local',
    designation: 'Director of Engineering',
    department: 'Operations & Finance',
    role: 'admin',
    skills: ['Architecture', 'Operations', 'Budgeting'],
    permissions: { canAccessPayments: true, canApproveLeave: true, canManageProjects: true, canManageTasks: true, canViewOrgReports: true, canManageDocuments: true },
  });

  const manager = await upsertUser({
    employeeId: 'MGR-0002',
    fullName: 'Priya Nair',
    email: 'priya@vegarobotics.local',
    designation: 'Project Manager',
    department: 'Project Management',
    role: 'manager',
    skills: ['Agile', 'Hardware Lifecycle', 'Risk Planning'],
    permissions: { canAccessPayments: false, canApproveLeave: true, canManageProjects: true, canManageTasks: true, canViewOrgReports: true, canManageDocuments: true },
  });

  const dev1 = await upsertUser({
    employeeId: 'EMP-1001',
    fullName: 'Aarav Sharma',
    email: 'aarav@vegarobotics.local',
    designation: 'Senior Full-Stack Engineer',
    department: 'Engineering - Software',
    role: 'member',
    skills: ['React', 'Node.js', 'MongoDB', 'TypeScript'],
    weeklyCapacityHours: 40,
  });

  const hw1 = await upsertUser({
    employeeId: 'EMP-1002',
    fullName: 'Rohan Kulkarni',
    email: 'rohan@vegarobotics.local',
    designation: 'Embedded Hardware Engineer',
    department: 'Engineering - Hardware',
    role: 'member',
    skills: ['STM32', 'ESP32', 'KiCad', 'CAN Bus'],
    weeklyCapacityHours: 40,
  });

  const ai1 = await upsertUser({
    employeeId: 'EMP-1003',
    fullName: 'Ananya Verma',
    email: 'ananya@vegarobotics.local',
    designation: 'AI / ML Engineer',
    department: 'AI & Data Science',
    role: 'member',
    skills: ['Python', 'PyTorch', 'Edge AI', 'Computer Vision'],
    weeklyCapacityHours: 40,
  });

  // Projects
  async function upsertProject(data) {
    const existing = await Project.findOne({ organization: org._id, projectCode: data.projectCode });
    if (existing) return existing;
    return Project.create({ organization: org._id, createdBy: admin._id, ...data });
  }

  const now = new Date();
  const nextMonth = new Date(now.getTime() + 45 * 86400000);
  const p1 = await upsertProject({
    projectCode: 'PRJ-BMS2',
    name: 'Smart BMS IoT Controller v2',
    description: 'ESP32-based battery management hardware paired with cloud telemetry dashboard.',
    clientName: 'VoltDrive Motors',
    projectType: 'Hardware',
    department: 'Engineering - Hardware',
    projectManager: manager._id,
    teamMembers: [manager._id, hw1._id, dev1._id],
    startDate: new Date(now.getTime() - 20 * 86400000),
    expectedCompletionDate: nextMonth,
    priority: 'High',
    status: 'Active',
    budget: 1850000,
    estimatedHours: 320,
    technologies: ['ESP32', 'KiCad', 'MQTT', 'React', 'Node.js'],
  });

  const p2 = await upsertProject({
    projectCode: 'PRJ-AIV1',
    name: 'DefectSight Vision QA Platform',
    description: 'Automated PCB inspection using Edge AI cameras and defect analytics portal.',
    clientName: 'Apex Electronics',
    projectType: 'AI',
    department: 'AI & Data Science',
    projectManager: manager._id,
    teamMembers: [manager._id, ai1._id, dev1._id],
    startDate: new Date(now.getTime() - 15 * 86400000),
    expectedCompletionDate: nextMonth,
    priority: 'Critical',
    status: 'Active',
    budget: 2400000,
    estimatedHours: 400,
    technologies: ['Python', 'PyTorch', 'FastAPI', 'React', 'MongoDB'],
  });

  // ProjectMember links
  for (const [proj, uid, hrs, role] of [
    [p1, hw1._id, 28, 'Hardware Lead'],
    [p1, dev1._id, 18, 'Cloud Dashboard Dev'],
    [p2, ai1._id, 30, 'ML Lead'],
    [p2, dev1._id, 16, 'Frontend Integration'],
  ]) {
    await ProjectMember.findOneAndUpdate(
      { organization: org._id, project: proj._id, user: uid },
      { $setOnInsert: { projectRole: role, allocatedHoursPerWeek: hrs, assignedBy: admin._id } },
      { upsert: true }
    );
  }

  // Milestones
  for (const [proj, title, days, weight, status] of [
    [p1, 'PCB Schematic Freeze', 5, 2, 'Completed'],
    [p1, 'Firmware CAN Telemetry Beta', 20, 3, 'In Progress'],
    [p2, 'Dataset Labeling & Training', 2, 2, 'Completed'],
    [p2, 'Edge Inference Deployment', 25, 3, 'Pending'],
  ]) {
    const exists = await Milestone.findOne({ project: proj._id, title });
    if (!exists) {
      await Milestone.create({
        organization: org._id,
        project: proj._id,
        title,
        dueDate: new Date(now.getTime() + days * 86400000),
        weight,
        status,
        progressPercentage: status === 'Completed' ? 100 : status === 'In Progress' ? 55 : 0,
        createdBy: manager._id,
      });
    }
  }

  // Tasks
  const sampleTasks = [
    { taskCode: 'TSK-1001', project: p1._id, title: 'Design 4-layer BMS power regulation PCB', assignees: [hw1._id], status: 'Completed', progressPercentage: 100, priority: 'High', dueDays: -2, estimatedHours: 24, actualHours: 22, completionDate: now },
    { taskCode: 'TSK-1002', project: p1._id, title: 'Implement MQTT battery cell telemetry stream', assignees: [hw1._id], status: 'In Progress', progressPercentage: 60, priority: 'High', dueDays: 6, estimatedHours: 20, actualHours: 12 },
    { taskCode: 'TSK-1003', project: p1._id, title: 'Build live voltage heatmap React component', assignees: [dev1._id], status: 'In Review', progressPercentage: 90, priority: 'Medium', dueDays: 4, estimatedHours: 16, actualHours: 14, reviewStatus: 'Pending Review' },
    { taskCode: 'TSK-1004', project: p1._id, title: 'Resolve thermal enclosure vendor delay', assignees: [hw1._id], status: 'Blocked', progressPercentage: 30, priority: 'Critical', dueDays: -1, estimatedHours: 8, actualHours: 3, blockerReason: 'Awaiting aluminum CNC prototype quote from supplier' },
    { taskCode: 'TSK-1005', project: p2._id, title: 'Train YOLOv8 solder bridge defect model', assignees: [ai1._id], status: 'Completed', progressPercentage: 100, priority: 'High', dueDays: -3, estimatedHours: 32, actualHours: 30, completionDate: now },
    { taskCode: 'TSK-1006', project: p2._id, title: 'Optimize TensorRT pipeline for Jetson Orin', assignees: [ai1._id], status: 'In Progress', progressPercentage: 45, priority: 'Critical', dueDays: 8, estimatedHours: 28, actualHours: 11 },
    { taskCode: 'TSK-1007', project: p2._id, title: 'Connect QA defect dashboard filters to API', assignees: [dev1._id], status: 'To Do', progressPercentage: 0, priority: 'Medium', dueDays: 10, estimatedHours: 12, actualHours: 0 },
  ];

  for (const t of sampleTasks) {
    const exists = await Task.findOne({ organization: org._id, taskCode: t.taskCode });
    if (!exists) {
      await Task.create({
        organization: org._id,
        assignedBy: manager._id,
        dueDate: new Date(now.getTime() + t.dueDays * 86400000),
        ...t,
      });
    }
  }

  // Recent 5 days of Attendance + TimeLogs
  for (let i = 0; i < 5; i++) {
    const dk = getDateKey(new Date(now.getTime() - i * 86400000), 'Asia/Kolkata');
    for (const [u, mode, hrs] of [
      [dev1, 'Remote', 8.2],
      [hw1, 'Office', 8.5],
      [ai1, 'Hybrid', 7.8],
    ]) {
      await Attendance.findOneAndUpdate(
        { organization: org._id, user: u._id, dateKey: dk },
        {
          $setOnInsert: {
            checkInTime: new Date(`${dk}T04:00:00.000Z`),
            checkOutTime: new Date(`${dk}T12:30:00.000Z`),
            breakDurationMinutes: 30,
            totalWorkingHours: hrs,
            workMode: mode,
            status: 'Present',
          },
        },
        { upsert: true }
      );
    }
  }

  // Daily update sample
  const todayKey = getDateKey(now, 'Asia/Kolkata');
  await DailyUpdate.findOneAndUpdate(
    { organization: org._id, user: dev1._id, project: p1._id, dateKey: todayKey, reportType: 'daily' },
    {
      $setOnInsert: {
        workCompletedToday: 'Completed voltage heatmap chart tooltips and submitted PR for review.',
        workInProgress: 'Connecting real-time WebSocket fallback polling.',
        totalHours: 7.5,
        progressPercentage: 90,
        planForTomorrow: 'Integrate DefectSight API filters.',
        status: 'Submitted',
        submittedAt: now,
      },
    },
    { upsert: true }
  );

  // Sample time logs
  for (const [u, p, hrs, desc] of [
    [hw1, p1, 22, 'BMS schematic & layout'],
    [dev1, p1, 14, 'Telemetry UI dashboard'],
    [ai1, p2, 30, 'YOLOv8 training'],
  ]) {
    const exists = await TimeLog.findOne({ organization: org._id, user: u._id, project: p._id, description: desc });
    if (!exists) {
      await TimeLog.create({ organization: org._id, user: u._id, project: p._id, dateKey: todayKey, hours: hrs, description: desc });
    }
  }

  // Sample LeaveRequest
  const lvExists = await LeaveRequest.findOne({ organization: org._id, user: ai1._id });
  if (!lvExists) {
    const nextWk = getDateKey(new Date(now.getTime() + 7 * 86400000), 'Asia/Kolkata');
    await LeaveRequest.create({
      organization: org._id,
      user: ai1._id,
      leaveType: 'Casual',
      startDateKey: nextWk,
      endDateKey: nextWk,
      durationType: 'Full Day',
      totalDays: 1,
      reason: 'Family function',
      handoverNotes: 'Training run logs shared with Priya.',
      status: 'Pending',
    });
  }

  // Sample Payments
  for (const [code, u, p, type, base, paid] of [
    ['PAY-DEMO01', dev1, p1, 'Salary', 95000, 95000],
    ['PAY-DEMO02', hw1, p1, 'Salary', 88000, 44000],
    ['PAY-DEMO03', ai1, p2, 'Salary', 105000, 0],
  ]) {
    const exists = await Payment.findOne({ organization: org._id, paymentCode: code });
    if (!exists) {
      await Payment.create({
        organization: org._id,
        paymentCode: code,
        user: u._id,
        project: p._id,
        paymentType: type,
        paymentPeriod: todayKey.slice(0, 7),
        currency: 'INR',
        baseAmount: base,
        amountPaid: paid,
        createdBy: admin._id,
      });
    }
  }

  // Sample Hardware Assets
  for (const [assetId, name, cat, user, proj] of [
    ['AST-001', 'MacBook Pro 16" M3', 'Laptop', dev1._id, p1._id],
    ['AST-002', 'Rigol MSO5074 Oscilloscope', 'Test Equipment', hw1._id, p1._id],
    ['AST-003', 'NVIDIA Jetson AGX Orin Kit', 'Dev Kit', ai1._id, p2._id],
  ]) {
    const exists = await Asset.findOne({ organization: org._id, assetId });
    if (!exists) {
      await Asset.create({
        organization: org._id,
        assetId,
        name,
        category: cat,
        assignedTo: user,
        project: proj,
        issueDate: now,
        condition: 'Good',
        status: 'Assigned',
        history: [{ action: 'Assigned', user, project: proj, condition: 'Good', actor: admin._id }],
      });
    }
  }

  await recalculateProjectProgress(p1._id);
  await recalculateProjectProgress(p2._id);

  console.log('\n✅ Seed complete! Demo credentials (password for all: Vega@12345):');
  console.log('   Admin   : admin@vegarobotics.local   (use Admin / Manager tab)');
  console.log('   Manager : priya@vegarobotics.local   (use Admin / Manager tab)');
  console.log('   Member  : aarav@vegarobotics.local   (use Team Member tab)');
  console.log('   Member  : rohan@vegarobotics.local   (use Team Member tab)');
  console.log('   Member  : ananya@vegarobotics.local  (use Team Member tab)');
  console.log('   Org Code: VEGA-2026\n');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

