const ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  MEMBER: 'member',
};

const ACCOUNT_STATUS = {
  PENDING: 'Pending',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
};

const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Intern', 'Freelancer', 'Contract'];
const EXPERIENCE_LEVELS = ['Junior', 'Mid', 'Senior', 'Lead', 'Principal'];
const AVAILABILITY_STATUS = ['Available', 'Busy', 'Partially Available', 'On Leave', 'Unavailable'];

const PROJECT_TYPES = ['Software', 'Hardware', 'Mobile App', 'Website', 'AI', 'Other'];
const PROJECT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed', 'Archived'];

const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const TASK_STATUSES = ['To Do', 'In Progress', 'In Review', 'Blocked', 'Completed', 'Cancelled'];
const TASK_REVIEW_STATUSES = ['Not Submitted', 'Pending Review', 'Approved', 'Changes Requested'];

const WORK_MODES = ['Office', 'Remote', 'Hybrid'];
const ATTENDANCE_STATUSES = ['Present', 'Absent', 'On Leave', 'Half Day', 'Pending Correction'];

const LEAVE_TYPES = ['Casual', 'Sick', 'Emergency', 'Planned', 'Unpaid', 'Other'];
const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'];

const PAYMENT_TYPES = ['Salary', 'Stipend', 'Hourly', 'Contract', 'Project-based'];
const PAYMENT_STATUSES = ['Pending', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'];

const DOCUMENT_CATEGORIES = [
  'Project requirements',
  'Software requirement specifications',
  'Technical architecture',
  'API documentation',
  'Meeting notes',
  'Design files',
  'Hardware specifications',
  'Testing reports',
  'User manuals',
  'Invoices and contracts',
  'Project deliverables',
];

const ASSET_CONDITIONS = ['New', 'Good', 'Fair', 'Needs Repair', 'Retired'];

const MANAGER_PERMISSION_KEYS = [
  'canAccessPayments',
  'canApproveLeave',
  'canManageProjects',
  'canManageTasks',
  'canViewOrgReports',
  'canManageDocuments',
];

const ALLOWED_FILE_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.ppt',
  '.pptx',
  '.txt',
  '.md',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.zip',
];

module.exports = {
  ROLES,
  ACCOUNT_STATUS,
  EMPLOYMENT_TYPES,
  EXPERIENCE_LEVELS,
  AVAILABILITY_STATUS,
  PROJECT_TYPES,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_REVIEW_STATUSES,
  WORK_MODES,
  ATTENDANCE_STATUSES,
  LEAVE_TYPES,
  LEAVE_STATUSES,
  PAYMENT_TYPES,
  PAYMENT_STATUSES,
  DOCUMENT_CATEGORIES,
  ASSET_CONDITIONS,
  MANAGER_PERMISSION_KEYS,
  ALLOWED_FILE_EXTENSIONS,
};

