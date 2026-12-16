import mongoose from 'mongoose';

const healthRoutes = (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.json({
    status: 'ok',
    database: dbReady ? 'connected' : 'disconnected',
    uptime: Math.round(process.uptime()),
  });
};

export default healthRoutes;
