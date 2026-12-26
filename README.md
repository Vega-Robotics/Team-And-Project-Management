# Vega Robotics Pvt Ltd — Team & Project Management Platform

A production-oriented full-stack Team and Project Management web application built for software and hardware engineering companies using **React.js (Vite)**, **Tailwind CSS**, **Node.js**, **Express.js**, and **MongoDB Atlas (Mongoose)**.

---

## Key Features

- **Dual-Portal Authentication** (`Admin / Manager` and `Team Member` tabs) with HTTP-only JWT cookies, CSRF protection, bcrypt hashing, email verification, forgot/reset password flow, password strength indicator, and invite-only / admin-approved registration.
- **Strict Role-Based Access Control (RBAC)** enforced on every backend endpoint (Admin, configurable Project Manager permissions, and Team Member scoping).
- **Executive Admin Dashboard** with real-time database metrics, interactive Recharts visualizations (productivity, task status, project progress, planned vs actual hours), filter bar, overdue tasks, pending approvals, and activity feed.
- **Member Dashboard** with live check-in/out timer, break tracking, assigned projects/tasks, daily update status, leave balances, and personal payments.
- **Project Management** supporting Software, Hardware, AI, Mobile, Website projects; weighted milestone or task-driven progress calculation; team assignment, budget, time logs, documents, and audit trail.
- **Task Management** with drag-and-drop **Kanban board**, List view, Calendar view, mandatory blocker reasons, review/approval workflow, comments, and full task history.
- **Attendance & Working Hours** with live timer, UTC storage, `Asia/Kolkata` display, duplicate check-in prevention, break duration tracking, correction requests, admin audit corrections, and CSV export.
- **Daily & Weekly Work Updates** with draft/submit workflow, missing update tracking on admin dashboard, and manager review/comments.
- **Automated Daily, Weekly & Monthly Reports** generated deterministically from MongoDB with `ScheduledJob` duplicate prevention, preview UI, and **PDF, Excel (.xlsx), and CSV** export.
- **Private Leave Management** strictly isolated between the member and admin, overlap prevention, leave balance deduction, and automatic reflection in attendance.
- **Private Payments & Finance Management** with partial payment tracking, project budget vs actual expenditure chart, CSV export, and member-scoped views.
- **Resource Utilization & Hardware Assets** with leave-adjusted capacity math (zero-safe), skill filtering, overallocated indicators, and equipment assignment/return history.
- **Document Repository** with safe private file upload validation, external links, version history, project access levels, and comments.
- **Notifications & Admin Audit Logs** with unread counts, mark-as-read, entity navigation, and security audit trail.
- **Light & Dark Mode**, responsive desktop/tablet/mobile layout.

---

## Project Structure

```text
Team_management_dashboard/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── config/        # env validation, MongoDB connection
│   │   ├── constants/     # roles, statuses, enums
│   │   ├── controllers/   # 18 REST controllers
│   │   ├── middleware/    # JWT cookie auth, RBAC, CSRF, validation, upload, rate-limit, errors
│   │   ├── models/        # 21 Mongoose schemas with indexes & org scoping
│   │   ├── routes/        # Versioned /api/v1 routes
│   │   ├── scripts/       # setupAdmin.js, seed.js
│   │   ├── services/      # audit, email, notification, progress, reports, resources, scheduler
│   │   ├── utils/         # apiResponse, crypto, dateUtils, pagination
│   │   ├── app.js
│   │   └── server.js
│   └── tests/             # node:test unit tests
├── frontend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── api/           # Axios client with cookies & CSRF token
│       ├── components/    # Common UI primitives, Layout, Attendance timer
│       ├── context/       # AuthContext, ThemeContext
│       ├── hooks/
│       ├── pages/         # Auth, Dashboards, Members, Projects, Tasks, Attendance, Updates, Reports, Leave, Payments, Resources, Documents, Notifications, Audit Logs, Settings, Profile
│       └── utils/
├── API_DOCS.md
└── README.md
```

---

## Local Setup

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set your **MongoDB Atlas** `MONGODB_URI`, a strong `JWT_SECRET` (32+ random characters), and optional SMTP credentials.

### 2. Create Secure Initial Admin (Production-Safe)

```bash
npm run setup:admin
```

Or seed realistic software & hardware sample data for local development:

```bash
npm run seed
```

*(Demo seed password for all accounts: `Vega@12345` — `admin@vegarobotics.local`, `priya@vegarobotics.local`, `aarav@vegarobotics.local`, `rohan@vegarobotics.local`, `ananya@vegarobotics.local`. Org code: `VEGA-2026`.)*

### 3. Start Backend

```bash
npm run dev
```

API health check: `http://localhost:5000/api/v1/health`

### 4. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

---

## Running Scheduled Jobs Reliably in Production

The backend uses `node-cron` with **persistent `ScheduledJob` lock records** in MongoDB (unique index on `organization + jobName + runKey`) to guarantee duplicate prevention even if multiple server instances start.

- **Daily Report**: `20:30` IST every day
- **Weekly Report**: `21:00` IST every Friday
- **Monthly Report**: `22:00` IST on the last day of the month
- **Deadline & Missing Update Reminders**: `18:00` IST Monday–Friday

In horizontally scaled or serverless deployments, set `ENABLE_SCHEDULER=false` on web dynos and run a single dedicated worker process or external cron triggering the scheduler module.

---

## Running Tests

```bash
cd backend
npm test
```

## Production Build & Deployment

1. Build frontend: `cd frontend && npm run build` (deploy `dist/` to Vercel, Netlify, or Nginx).
2. Deploy backend (`node src/server.js`) to Render, Railway, AWS EC2/ECS, or PM2 with `NODE_ENV=production`.
3. Configure HTTPS, set `CLIENT_URL` to your exact frontend origin, and rotate `JWT_SECRET`.
4. Ensure MongoDB Atlas IP access list and dedicated least-privilege database user are configured.
5. For persistent file uploads in ephemeral containers, mount a persistent volume or switch `documentController.js` storage to Cloudinary/S3 using the configured env keys.

