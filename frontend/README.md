# CampusForge Frontend

AI-powered student collaboration platform frontend, built with React + Vite.

## Tech Stack
- Vite + React (JavaScript)
- Tailwind CSS
- React Router DOM
- Axios

## Setup

```bash
cd frontend
npm install
npm run dev
```

Vite dev server runs on http://localhost:5173 and proxies `/api` to the backend at http://localhost:5000.

Notes: API base URL is configured in `src/api/axiosInstance.js` (uses `/api` via Vite proxy). Auth state is managed via `AuthContext`.