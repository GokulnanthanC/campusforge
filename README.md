# CampusForge

CampusForge is a full-stack MERN student collaboration platform that helps university students discover teammates, launch campus projects, manage team join requests, track project tasks, receive real-time in-app notifications, and leverage AI-assisted project ideation and skill matching.

---

## Main Features

- **Authentication & Student Profiles**
  - JWT-based registration, login, and protected routes with bcrypt password hashing (`12` salt rounds).
  - Editable student profiles (college, department, year of study, skills, interests, bio, profile picture URL).
  - Searchable, filterable, paginated Student Discovery directory (public profile projections only; emails and roles are never exposed to peers).
- **Project Management**
  - Create, browse, search (by title), filter (by category, technology, status, owner), sort, paginate, edit, and delete projects.
  - Role-enforced ownership checks so only project owners can edit or delete their projects.
- **Team Collaboration & Join Requests**
  - Students can send join requests with a joining message; duplicate requests and owner self-requests are blocked.
  - Project owners review incoming requests and accept or reject them, automatically adding accepted students to project team members while enforcing team size limits.
- **Project-Based Task Management**
  - Project owners create, edit, assign, and delete tasks with priorities (`low`, `medium`, `high`, `urgent`), due dates, and statuses (`todo`, `in_progress`, `completed`).
  - Team members view project tasks, filter by status/assignee, and update status on tasks assigned to them. Non-members are blocked (`403`).
- **In-App Notification System**
  - Automatic notifications for incoming join requests, accepted/rejected requests, task assignments, and task status changes.
  - Header notification bell with unread count badge, dropdown menu, and dedicated Notifications inbox (`/notifications`).
- **AI-Powered Assistance (External LLM via Backend)**
  - **AI Project Idea Generator**: Generates project ideas from student interests and preferred technologies.
  - **AI Project Description Generator**: Drafts professional project descriptions from a title and notes.
  - **AI Skill Recommendation**: Compares project requirements with a student's skills to highlight missing skills and learning steps.
  - **AI Teammate Matching**: Computes transparent skill-match scores and pairs them with LLM collaboration fit insights.

---

## Technology Stack

- **Frontend:** React 18, Vite 7, React Router v6, Tailwind CSS 3, Axios, Vitest + React Testing Library
- **Backend:** Node.js (ESM), Express 5, Mongoose 9, MongoDB Atlas, `jsonwebtoken`, `bcrypt`, `cors`, `express-rate-limit`
- **AI Integration:** Server-side REST integration supporting Google Gemini (`gemini-2.5-flash`) or OpenAI (`gpt-4o-mini`) via native `fetch`
- **Deployment Targets:** Vercel (Frontend) + Render (Backend) + MongoDB Atlas (Database)

---

## Architecture Overview

```text
+--------------------------+          HTTPS + Bearer JWT          +-------------------------------+
|   Frontend (Vercel)      | -----------------------------------> |   Backend API (Render)        |
|   React + Vite + Axios   | <----------------------------------- |   Express 5 + Rate Limiters   |
|   VITE_API_BASE_URL      |          JSON + CORS Allowlist       +---------------+---------------+
+--------------------------+                                                      |
                                                                    +-------------+-------------+
                                                                    |                           |
                                                                    v                           v
                                                        +----------------------+    +-----------------------+
                                                        |   MongoDB Atlas      |    |   External LLM API    |
                                                        |   (Mongoose Models)  |    |   (Gemini / OpenAI)   |
                                                        +----------------------+    +-----------------------+
```

- All authentication uses signed JWTs (`Authorization: Bearer <token>`) verified per request against MongoDB.
- API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `JWT_SECRET`, `MONGO_URI`) live strictly on the backend and are never exposed to the client bundle.

---

## Folder Structure

```text
CampusForge/
├── backend/
│   ├── src/
│   │   ├── config/          # MongoDB connection (db.js)
│   │   ├── controllers/     # Route handlers (auth, users, projects, joinRequests, tasks, notifications, ai)
│   │   ├── middleware/      # JWT auth protection & centralized error handler
│   │   ├── models/          # Mongoose schemas (User, Project, JoinRequest, Task, Notification)
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # External LLM integration (aiService.js)
│   │   ├── utils/           # Token, validation, and notification helpers
│   │   ├── app.js           # Express app, CORS, rate limiting, and route mounting
│   │   └── server.js        # Production/dev server bootstrap & graceful shutdown
│   ├── tests/               # Node test runner suites + in-memory test helpers
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios instance, error mapper, and domain API services
│   │   ├── components/      # Shared UI primitives, layouts, cards, NotificationBell
│   │   ├── context/         # AuthContext session state
│   │   ├── pages/           # Auth, Dashboard, Profile, Discovery, Projects, Requests, Tasks, Notifications, AI
│   │   └── utils/           # Profile, project, and redirect utilities
│   ├── .env.example
│   ├── vercel.json          # Vercel SPA rewrites & security headers
│   └── package.json
├── docs/
│   ├── API.md               # Complete REST API reference
│   └── SETUP_GUIDE.md       # Step-by-step local & production deployment guide
├── .env.example             # Root environment variable template
├── render.yaml              # Render web service blueprint
└── README.md
```

---

## Installation & Local Setup

### Prerequisites
- Node.js 20+ and npm
- A MongoDB Atlas cluster (or local MongoDB URI)
- Optional: a Google Gemini or OpenAI API key for AI features

### 1. Clone and install dependencies
```bash
git clone <your-repo-url>
cd CampusForge

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment variables
Copy the templates (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

See [`.env.example`](.env.example) and [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for variable details.

| Variable | Location | Description |
| :--- | :--- | :--- |
| `PORT` | Backend | HTTP port (default `5000`; Render sets `10000`) |
| `MONGO_URI` | Backend | MongoDB Atlas connection string |
| `JWT_SECRET` | Backend | Random secret (minimum 32 characters) |
| `JWT_EXPIRES_IN` | Backend | Token lifetime (default `7d`) |
| `CLIENT_URL` | Backend | Comma-separated allowed frontend origins (e.g. `https://your-app.vercel.app`) |
| `NODE_ENV` | Backend | `development`, `test`, or `production` |
| `AI_PROVIDER` | Backend | `gemini` or `openai` (auto-detected if omitted) |
| `GEMINI_API_KEY` | Backend | Google Gemini API key (optional) |
| `OPENAI_API_KEY` | Backend | OpenAI-compatible API key (optional) |
| `VITE_API_BASE_URL` | Frontend | Backend API base URL ending with `/api` (leave unset locally to use Vite proxy) |

### 3. Run backend and frontend in development

Terminal 1 (Backend):
```bash
cd backend
npm run dev
```

Terminal 2 (Frontend):
```bash
cd frontend
npm run dev
```

Vite serves the frontend at `http://localhost:5173` and proxies `/api` requests to `http://localhost:5000`.

---

## API Endpoints Overview

See the full request/response reference in [docs/API.md](docs/API.md).

- **Health:** `GET /api/health`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- **Users:** `GET /api/users/me`, `PUT /api/users/me`, `GET /api/users`, `GET /api/users/:id`
- **Projects:** `POST /api/projects`, `GET /api/projects`, `GET /api/projects/:id`, `PUT /api/projects/:id`, `DELETE /api/projects/:id`
- **Join Requests:** `POST /api/projects/:id/join`, `GET /api/join-requests/my`, `GET /api/projects/:id/requests`, `PUT /api/join-requests/:id/accept`, `PUT /api/join-requests/:id/reject`
- **Tasks:** `POST /api/projects/:projectId/tasks`, `GET /api/projects/:projectId/tasks`, `GET /api/tasks/:id`, `PUT /api/tasks/:id`, `PATCH /api/tasks/:id/status`, `PATCH /api/tasks/:id/assign`, `DELETE /api/tasks/:id`
- **Notifications:** `GET /api/notifications`, `POST /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all`, `DELETE /api/notifications/:id`
- **AI:** `GET /api/ai/status`, `POST /api/ai/project-ideas`, `POST /api/ai/project-description`, `POST /api/ai/skill-recommendations`, `POST /api/ai/teammate-matches`

---

## Testing Instructions

### Backend Tests
```bash
cd backend
npm test
```
Runs Node's native test runner (`node --test tests/*.test.js`) covering authentication, profiles, project CRUD, join requests, task management, notifications, and AI endpoints.

### Frontend Tests & Production Build
```bash
cd frontend
npm test
npm run build
```
Runs Vitest + React Testing Library and builds the production bundle into `frontend/dist/`.

---

## Deployment Instructions

CampusForge is pre-configured for **Render** (`render.yaml`) and **Vercel** (`frontend/vercel.json`) with **MongoDB Atlas**.

1. **Database (MongoDB Atlas):** Create a cluster, create a database user, allow network access (`0.0.0.0/0` or Render outbound IPs), and copy the SRV `MONGO_URI`.
2. **Backend (Render):** Deploy the `backend/` directory using `render.yaml` (`npm install`, `npm start`, health check `/api/health`), and set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your Vercel URL), and optional AI keys.
3. **Frontend (Vercel):** Deploy the `frontend/` directory (`npm run build`, output `dist`, SPA rewrites via `frontend/vercel.json`), and set `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`.
4. **Update CORS:** Ensure `CLIENT_URL` on Render matches your exact Vercel production URL (without a trailing slash).

Full step-by-step instructions and verification commands are in [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md).
