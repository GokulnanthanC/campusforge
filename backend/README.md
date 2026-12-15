# CampusForge Backend

CampusForge is an AI-powered student collaboration platform. This backend is the API server for the CampusForge MERN application, built with Node.js, Express, MongoDB (Mongoose), and JWT authentication.

## Tech Stack
- Node.js
- Express.js
- MongoDB & Mongoose
- JWT (jsonwebtoken)
- bcrypt
- dotenv
- cors

## Setup

```bash
cd backend
npm install
```

## Environment Variables

Create a `.env` file based on `.env.example`:

```
PORT=5000
MONGO_URI=mongodb+srv://...
JWT_SECRET=your-secret-key
```

## Scripts

- `npm run dev` - Start the development server with nodemon
- `npm start` - Start the production server
- `npm test` - Run tests (Jest)

## Health Check

GET `/api/health` → `{ "status": "ok" }`

Notes: never commit real secrets; use Atlas for MongoDB; auth uses bcrypt + JWT.