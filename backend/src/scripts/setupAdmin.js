/**
 * Secure initial Organization + Admin setup script.
 * Usage:
 *   npm run setup:admin
 * Reads credentials from backend/.env (INITIAL_ORG_NAME, INITIAL_ORG_CODE, INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD, INITIAL_ADMIN_NAME)
 */
const bcrypt = require('bcryptjs');
const { connectDB } = require('../config/db');
const Organization = require('../models/Organization');
const OrganizationSettings = require('../models/OrganizationSettings');
const User = require('../models/User');
const { ROLES, ACCOUNT_STATUS } = require('../constants/roles');
const { generateCode } = require('../utils/crypto');

async function run() {
  await connectDB();

  const orgName = process.env.INITIAL_ORG_NAME || 'Vega Robotics Pvt Ltd';
  const orgCode = (process.env.INITIAL_ORG_CODE || 'VEGA-2026').toUpperCase();
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@vegarobotics.local').toLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  const adminName = process.env.INITIAL_ADMIN_NAME || 'System Administrator';

  if (!adminPassword || adminPassword.length < 8) {
    throw new Error('INITIAL_ADMIN_PASSWORD must be set in backend/.env and be at least 8 characters.');
  }

  let org = await Organization.findOne({ code: orgCode });
  if (!org) {
    org = await Organization.create({
      name: orgName,
      code: orgCode,
      industry: 'Software & Hardware Development',
      email: adminEmail,
    });
    console.log(`Created organization: ${org.name} (code: ${org.code})`);
  } else {
    console.log(`Using existing organization: ${org.name} (${org.code})`);
  }

  let settings = await OrganizationSettings.findOne({ organization: org._id });
  if (!settings) {
    settings = await OrganizationSettings.create({
      organization: org._id,
      timezone: process.env.ORGANIZATION_TIMEZONE || 'Asia/Kolkata',
    });
    console.log('Initialized organization settings.');
  }

  const existingAdmin = await User.findOne({ email: adminEmail });
  if (existingAdmin) {
    console.log(`Admin user already exists: ${adminEmail}`);
    process.exit(0);
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);
  const admin = await User.create({
    organization: org._id,
    employeeId: generateCode('ADM', 4),
    fullName: adminName,
    email: adminEmail,
    passwordHash,
    designation: 'Chief Executive / Admin',
    department: 'Operations & Finance',
    role: ROLES.ADMIN,
    accountStatus: ACCOUNT_STATUS.ACTIVE,
    emailVerified: true,
    permissions: {
      canAccessPayments: true,
      canApproveLeave: true,
      canManageProjects: true,
      canManageTasks: true,
      canViewOrgReports: true,
      canManageDocuments: true,
    },
  });

  org.createdBy = admin._id;
  await org.save();

  console.log(`Secure Admin created successfully: ${admin.email}`);
  process.exit(0);
}

run().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});

