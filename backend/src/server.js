import dotenv from 'dotenv';
import mongoose from 'mongoose';
import app from './app.js';
import connectDB from './config/db.js';
import { validateJwtSecret } from './utils/token.js';

dotenv.config();

const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

const startServer = async () => {
  // Fail fast with a clear message instead of cryptic auth/DB errors later.
  const mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri) {
    console.error('Error: MONGO_URI is not set. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  if (mongoUri.includes('example.mongodb.net') || mongoUri.includes('user:password@cluster.mongodb.net')) {
    console.error(
      'Error: MONGO_URI in backend/.env is still a placeholder. Replace it with a real MongoDB Atlas SRV string or local MongoDB URI.'
    );
    process.exit(1);
  }

  try {
    validateJwtSecret();
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }

  await connectDB();
  const server = app.listen(PORT, HOST, () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on ${HOST}:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Closing server gracefully...`);
    server.close(async () => {
      await mongoose.connection.close().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

startServer();
