# CampusForge Setup & Deployment Guide

This guide covers local development, MongoDB Atlas configuration, Render backend deployment, Vercel frontend deployment, and post-deployment verification.

---

## 1. MongoDB Atlas Setup

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) (M0 free tier works).
2. Under **Database Access**, create a database user with read/write permissions on the `campusforge` database.
3. Under **Network Access**:
   - For local development: add your current IP address.
   - For Render hosting: allow Render's outbound IPs or `0.0.0.0/0` (protected by strong database credentials).
4. Click **Connect -> Drivers** and copy the SRV connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster-host>/campusforge?retryWrites=true&w=majority
   ```

---

## 2. Backend Deployment (Render)

You can deploy directly using the included [`render.yaml`](../render.yaml) Blueprint or configure a Web Service manually:

- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

### Production Environment Variables (Render Dashboard)

| Key | Value / Guidance |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `PORT` | `10000` (or Render default) |
| `MONGO_URI` | Your MongoDB Atlas SRV connection string |
| `JWT_SECRET` | Generate a strong random secret: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` |
| `CLIENT_URL` | Your Vercel frontend origin, e.g. `https://campusforge.vercel.app` (comma-separated for multiple origins, **no trailing slash**) |
| `AI_PROVIDER` | `gemini` or `openai` (optional; auto-detected) |
| `GEMINI_API_KEY` | Your Google Gemini API key (optional; AI endpoints return `503` if omitted) |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `OPENAI_API_KEY` | Your OpenAI API key (if using OpenAI instead of Gemini) |
| `OPENAI_MODEL` | `gpt-4o-mini` |
| `AI_TIMEOUT_MS` | `15000` |

---

## 3. Frontend Deployment (Vercel)

[`frontend/vercel.json`](../frontend/vercel.json) is already configured for React Router SPA rewrites and security headers.

1. Import the repository in [Vercel](https://vercel.com/).
2. Set **Root Directory** to `frontend`.
3. Confirm build settings:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add Environment Variable in Vercel:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com/api` *(must include `/api`, no trailing slash)*
5. Deploy, copy your Vercel URL (e.g. `https://campusforge.vercel.app`), and set it as `CLIENT_URL` on Render (then redeploy/restart Render if needed).

---

## 4. Production Verification Checklist

### A. Verify Backend Health & MongoDB Connection
```bash
curl https://<your-render-service>.onrender.com/api/health
```
Expected response:
```json
{ "status": "ok", "database": "connected", "uptime": 12 }
```

### B. Verify CORS
```bash
curl -i -X OPTIONS https://<your-render-service>.onrender.com/api/auth/login \
  -H "Origin: https://<your-vercel-app>.vercel.app" \
  -H "Access-Control-Request-Method: POST"
```
Confirm `Access-Control-Allow-Origin: https://<your-vercel-app>.vercel.app` is present.

### C. Verify Authentication & API Communication
1. Open `https://<your-vercel-app>.vercel.app/register` and create a test student account.
2. Refresh the browser on `/dashboard`, `/projects`, and `/notifications` (verifies `vercel.json` SPA rewrites and JWT `/api/auth/me` persistence).
3. Verify `GET /api/ai/status` returns `{ "configured": true, "provider": "..." }` after setting your AI key on Render.
