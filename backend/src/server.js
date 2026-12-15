import dotenv from 'dotenv';
import app from './app.js';
import connectDB from './config/db.js';
import { validateJwtSecret } from './utils/token.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Fail fast with a clear message instead of cryptic auth/DB errors later.
  if (!process.env.MONGO_URI) {
    console.error('Error: MONGO_URI is not set. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }

  try {
    validateJwtSecret();
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }

  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
