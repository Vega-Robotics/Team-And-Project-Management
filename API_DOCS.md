# Vega Robotics Pvt Ltd REST API Documentation (`/api/v1`)

All protected routes authenticate via the HTTP-only `vega_robotics_token` cookie (or `Authorization: Bearer <token>` header). State-changing cookie-authenticated requests support `X-CSRF-Token` matching the `vega_robotics_csrf` cookie.

Response envelope:
```json
{
  "success": true,
  "message": "Human readable status",
  "data": {},
  "meta": { "total": 42, "page": 1, "limit": 20, "totalPages": 3 }
}
```

## Health
- `GET /api/v1/health`

## Authentication (`/api/v1/auth`)
- `POST /register` — Register with invitation or organization code (never allows self-assigned admin).
- `POST /login` — Sign in (`portalTab`: `admin` | `member`).
- `POST /logout` — Clear auth cookies.
- `GET /me` — Current authenticated user + org settings.
- `POST /verify-email` — Verify email token.
- `POST /forgot-password` — Issue time-limited reset token via email.
- `POST /reset-password` — Reset password and revoke existing sessions.

## Dashboard (`/api/v1/dashboard`)
- `GET /admin` — Filterable real-time org metrics, charts, and lists (`project`, `member`, `department`, `startDate`, `endDate`).
- `GET /member` — Scoped member dashboard stats, active tasks, projects, leave balances, recent payments.

## Users & Invitations (`/api/v1/users`, `/api/v1/invitations`)
- `GET /users` — Paginated, searchable, filterable team list.
- `GET /users/:id` — Detailed profile with role-gated financial/leave tabs.
- `POST /users` — Admin creates member directly.
- `PUT /users/:id` — Update profile (self fields vs admin-only fields).
- `PATCH /users/:id/status` — Admin changes status (`Pending`, `Active`, `Suspended`, `Deactivated`).
- `GET /invitations`, `POST /invitations`, `PATCH /invitations/:id/revoke` — Admin invitation management.

## Projects (`/api/v1/projects`)
- `GET /projects`, `GET /projects/:id`, `POST /projects`, `PUT /projects/:id`, `PATCH /projects/:id/archive`
- `POST /projects/:id/members`, `DELETE /projects/:id/members/:userId`
- `POST /projects/:id/milestones`, `PUT /projects/:id/milestones/:milestoneId`, `DELETE /projects/:id/milestones/:milestoneId`

## Tasks (`/api/v1/tasks`)
- `GET /tasks`, `GET /tasks/:id`, `POST /tasks`, `PUT /tasks/:id`, `DELETE /tasks/:id`
- `POST /tasks/:id/review` — Approve completion or request changes.
- `POST /tasks/:id/comments` — Append comment and history entry.

## Attendance & Time Logs (`/api/v1/attendance`, `/api/v1/time-logs`)
- `GET /attendance/me/status`
- `POST /attendance/check-in`
- `POST /attendance/break/start`, `POST /attendance/break/end`
- `POST /attendance/check-out`
- `GET /attendance` — Filtered attendance list (scoped to self for members).
- `POST /attendance/:id/correction-request`
- `PATCH /attendance/:id/correct` — Admin correction with full audit history.
- `GET /attendance/export` — CSV export.
- `GET /time-logs`, `POST /time-logs`, `DELETE /time-logs/:id`

## Daily & Weekly Updates (`/api/v1/daily-updates`)
- `GET /daily-updates` — Includes `missingMembers` for admin/managers.
- `POST /daily-updates` — Save draft or submit update (syncs task hours into TimeLog).
- `PATCH /daily-updates/:id/review` — Manager/Admin review & comment.

## Reports (`/api/v1/reports`)
- `GET /reports`, `GET /reports/:id`, `DELETE /reports/:id`
- `POST /reports/generate` — Deterministic daily/weekly/monthly/custom generation with duplicate prevention.
- `GET /reports/:id/export?format=pdf|xlsx|csv`
- `GET /reports/jobs` — Admin scheduled job execution log.

## Leave Requests (`/api/v1/leave-requests`)
- `GET /leave-requests`, `GET /leave-requests/:id` (strictly private to requester & authorized approver).
- `POST /leave-requests` — Multipart upload supported (`attachment`), overlap & balance checks.
- `PATCH /leave-requests/:id/review` — Approve/Reject (reflects approved leave in Attendance).
- `PATCH /leave-requests/:id/cancel`

## Payments (`/api/v1/payments`)
- `GET /payments` — Admin/authorized managers see all + budget expenditure; members see only their own.
- `POST /payments`, `PUT /payments/:id`
- `POST /payments/:id/partial` — Record partial/full payment installment.
- `GET /payments/export` — CSV export.

## Resources & Assets (`/api/v1/resources`, `/api/v1/assets`)
- `GET /resources/utilization` — Leave-adjusted allocation & utilization metrics.
- `POST /resources/allocations`, `DELETE /resources/allocations/:id`
- `GET /assets`, `POST /assets`, `PUT /assets/:id`, `POST /assets/:id/assign`, `DELETE /assets/:id`

## Documents (`/api/v1/documents`)
- `GET /documents`, `POST /documents` (multipart `file` or `externalUrl`)
- `POST /documents/:id/versions` — Add version snapshot.
- `GET /documents/:id/download` — Authorized download/preview.
- `POST /documents/:id/comments`, `PATCH /documents/:id/archive`

## Notifications, Audit Logs & Settings
- `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- `GET /audit-logs` (Admin only)
- `GET /settings`, `PUT /settings` (Admin only)

