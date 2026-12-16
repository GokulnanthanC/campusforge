# CampusForge API Documentation

**Base URL**
- Local development: `http://localhost:5000/api`
- Production: `https://<your-backend-domain>/api`

**Authentication**
Protected routes require an `Authorization: Bearer <token>` header.

**Error Format**
```json
{
  "success": false,
  "message": "Error summary",
  "details": {
    "field": "Field-level error message"
  }
}
```

---

## Health

### `GET /api/health`
Public health check reporting API and MongoDB connection state.
- **200 OK**: `{ "status": "ok", "database": "connected", "uptime": 42 }`

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
Registers a student account (`role` always defaults to `student`).
- **Body**: `{ "fullName": "Ada Lovelace", "email": "ada@example.com", "password": "password123", "collegeName"?: "", "department"?: "", "yearOfStudy"?: 1..4, "skills"?: [], "interests"?: [], "bio"?: "" }`
- **201 Created**: `{ "success": true, "token": "...", "user": { ... } }`
- **409 Conflict**: Email already registered.

### `POST /api/auth/login`
Authenticates an existing user.
- **Body**: `{ "email": "ada@example.com", "password": "password123" }`
- **200 OK**: `{ "success": true, "token": "...", "user": { ... } }`
- **401 Unauthorized**: Invalid credentials.

### `GET /api/auth/me` *(Protected)*
Returns the currently authenticated user profile.
- **200 OK**: `{ "success": true, "user": { ... } }`

---

## Users & Discovery (`/api/users`)

All routes require authentication.

- `GET /api/users/me` — Get caller's full profile (includes `email`).
- `PUT /api/users/me` — Update allowlisted profile fields (`fullName`, `collegeName`, `department`, `yearOfStudy`, `skills`, `interests`, `profilePicture`, `bio`).
- `GET /api/users` — Discover other students (`?search=&college=&department=&skills=&interests=&year=&page=&limit=`). Excludes `email`, `role`, and `password`.
- `GET /api/users/:id` — Get public profile projection for a student.

---

## Projects (`/api/projects`)

All routes require authentication.

- `POST /api/projects` — Create a project (`title`, `description`, `category`, `requiredSkills`, `techStack`, `teamSize`, `status`, `deadline`). `owner` and initial `teamMembers` are set from the JWT user.
- `GET /api/projects` — Browse, search, filter, sort, and paginate projects.
  - Query params: `search` (title), `category`, `technology` (comma-separated), `skills`, `status` (`open|in_progress|completed|archived`), `owner` (`me` or user ID), `mine` (`true`), `sort` (`newest|oldest|deadline|title_asc|title_desc|team_size`), `page`, `limit`.
- `GET /api/projects/:id` — Get project details, populated `owner` and `teamMembers`, plus `myJoinRequest` and `pendingRequestCount`.
- `PUT /api/projects/:id` — Update a project (**project owner only**, `403` otherwise).
- `DELETE /api/projects/:id` — Delete a project and its related tasks/requests/notifications (**project owner only**, `403` otherwise).

---

## Join Requests (`/api/projects/:id/*`, `/api/join-requests/*`)

All routes require authentication.

- `POST /api/projects/:id/join` — Send a join request (`{ "message"?: "..." }`). Blocks owners (`400`), closed/completed projects (`400`), existing members (`409`), and duplicate requests (`409`). Notifies the project owner.
- `GET /api/join-requests/my` — List the caller's sent join requests (`?status=pending|accepted|rejected&page=&limit=`).
- `GET /api/projects/:id/requests` — List incoming join requests for a project (**owner only**, `403` otherwise).
- `PUT /api/join-requests/:id/accept` — Accept a pending request (**owner only**). Rejects (`400`) if team is full (`teamMembers.length >= teamSize`) or already processed. Adds student to `project.teamMembers` and notifies the student.
- `PUT /api/join-requests/:id/reject` — Reject a pending request (**owner only**). Notifies the student.

---

## Tasks (`/api/projects/:projectId/tasks`, `/api/tasks/*`)

All routes require authentication. Accessible only to the project owner and team members (`403` otherwise).

- `POST /api/projects/:projectId/tasks` — Create a task (**owner only**). Validates `assignedTo` is a current team member. Sends a `task_assigned` notification if assigned to another user.
- `GET /api/projects/:projectId/tasks` — List/filter project tasks (`?status=todo|in_progress|completed&assignedTo=me|unassigned|<id>&priority=low|medium|high|urgent&search=&sort=newest|oldest|due_date&page=&limit=`). Returns `tasks`, `project`, `summary`, and `pagination`.
- `GET /api/tasks/:id` — Get a single task (project members only).
- `PUT /api/tasks/:id` — Update a task (`owner`: all fields; `team member`: `status` only on tasks assigned to them or unassigned).
- `PATCH /api/tasks/:id/status` — Update task status (`{ "status": "todo|in_progress|completed" }`). Triggers `task_status_changed` notifications.
- `PATCH /api/tasks/:id/assign` — Assign/unassign a task (`{ "assignedTo": "<userId>|null" }`, **owner only**). Triggers `task_assigned` notification.
- `DELETE /api/tasks/:id` — Delete a task (**owner only**).

---

## Notifications (`/api/notifications`)

All routes require authentication. Users can only view, update, or delete their own notifications (`403` otherwise).

- `GET /api/notifications` — List caller's notifications (`?unreadOnly=true&type=&page=&limit=`) plus `unreadCount`.
- `POST /api/notifications` — Create a notification (`title`, `message`, `type`, optional related IDs). Non-admins cannot target other users (`403`).
- `PUT /api/notifications/:id/read` — Mark a single notification as read.
- `PUT /api/notifications/read-all` — Mark all unread notifications for the caller as read.
- `DELETE /api/notifications/:id` — Delete a notification.

---

## AI Features (`/api/ai`)

All routes require authentication and are rate-limited (`25` requests per 15 minutes per IP). Returns `503` if neither `GEMINI_API_KEY` nor `OPENAI_API_KEY` is configured.

- `GET /api/ai/status` — Returns `{ "success": true, "configured": boolean, "provider": "gemini"|"openai"|null }`.
- `POST /api/ai/project-ideas` — Body: `{ "interests": [...], "technologies": [...], "count"?: 1..5 }`.
- `POST /api/ai/project-description` — Body: `{ "title": "...", "category"?: "...", "details"?: "...", "requiredSkills"?: [...], "techStack"?: [...] }`.
- `POST /api/ai/skill-recommendations` — Body: `{ "projectId": "..." }` (or `{ "requiredSkills": [...], "techStack": [...] }`). Returns `matchScore`, `matchedSkills`, `missingSkills`, `recommendations`, `summary`, and `learningPath`.
- `POST /api/ai/teammate-matches` — Body: `{ "projectId": "...", "limit"?: 1..10 }` (**project owner only**). Returns ranked student matches with transparent `matchScore`, `matchedSkills`, `missingSkills`, `suggestedRole`, and `fitReason`.
