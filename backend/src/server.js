process.env.TZ = process.env.TZ || 'Asia/Kolkata';
require('dotenv').config();
require('moment-timezone').tz.setDefault(process.env.TZ || 'Asia/Kolkata');
const jwt = require('jsonwebtoken');
const { promisify } = require('util');

process.on('uncaughtException', err => {
  console.log('UNCAUGHT EXCEPTION! 💥 Shutting down...');
  console.log(err.name, err.message, err.stack);
  process.exit(1);
});

const app = require('./app');
const db = require('./config/database');

const port = process.env.PORT || 3000;
const server = app.listen(port, () => {
  console.log(`App running on port ${port} in ${process.env.NODE_ENV} mode...`);
  try {
    const { startReportScheduler } = require('./modules/fieldOperations/reportScheduler');
    startReportScheduler();
  } catch (err) {
    console.warn('[Server] Could not start IST report scheduler:', err.message);
  }
});

const { Server } = require('socket.io');
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:4200,http://localhost:4300')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  }
});
app.set('io', io);
try {
  const { startOfflineMonitor } = require('./modules/workAreaTracking/workAreaTracking.service');
  startOfflineMonitor(io);
} catch (err) {
  console.warn('[Server] Could not start 5-min offline monitor:', err.message);
}

io.use(async (socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '') ||
      socket.handshake.query?.token;

    if (!token) {
      return next(new Error('Authentication required'));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret || secret === 'your_jwt_secret_key') {
      return next(new Error('Server JWT misconfigured'));
    }

    const decoded = await promisify(jwt.verify)(token, secret);
    const { rows } = await db.query(
      `SELECT u.id, u.is_active, r.name as role,
              COALESCE(u.company_id, e.company_id) as company_id,
              COALESCE(u.branch_id, e.branch_id) as branch_id
       FROM users u
       JOIN roles r ON u.role_id = r.id
       LEFT JOIN employees e ON u.id = e.user_id AND e.deleted_at IS NULL
       WHERE u.id = $1 AND u.deleted_at IS NULL`,
      [decoded.id]
    );

    if (!rows[0] || !rows[0].is_active) {
      return next(new Error('Invalid user'));
    }

    socket.user = rows[0];
    next();
  } catch (err) {
    next(new Error('Authentication failed'));
  }
});

io.on('connection', (socket) => {
  console.log('A user connected via socket', socket.id);

  // Auto-join tenant & role rooms based on authenticated user
  socket.join(`user_${socket.user.id}`);
  const roleNorm = String(socket.user.role || '').toUpperCase().replace(/\s+/g, '_');
  if (roleNorm === 'SUPER_ADMIN' || roleNorm === 'ADMIN') {
    socket.join('super_admin');
  }
  if (socket.user.company_id) {
    socket.join(String(socket.user.company_id));
  }
  if (socket.user.branch_id) {
    socket.join(String(socket.user.branch_id));
  }

  socket.on('joinRoom', (room) => {
    const allowed = [
      String(socket.user.company_id || ''),
      String(socket.user.branch_id || ''),
    ].filter(Boolean);

    if (allowed.includes(String(room))) {
      socket.join(String(room));
      console.log(`Socket ${socket.id} joined room ${room}`);
    } else {
      console.warn(`Socket ${socket.id} denied joinRoom for ${room}`);
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected', socket.id);
  });
});

process.on('unhandledRejection', err => {
  console.log('UNHANDLED REJECTION! 💥 Shutting down...');
  console.log(err.name, err.message);
  server.close(() => {
    process.exit(1);
  });
});
