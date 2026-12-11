import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import authRoutes from './routes/auth.js';
import groupRoutes from './routes/groups.js';
import dashboardRoutes from './routes/dashboard.js';
import { errorHandler, notFound } from './middleware/error.js';
import compression from 'compression';

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(compression());
app.use(cors({ origin: env.clientUrl.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '100kb' }));
app.use(mongoSanitize()); // strips $ and . operators from input (NoSQL injection)
if (env.nodeEnv !== 'test') app.use(morgan('dev'));

const limiter = (limit) => rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests, please try again later' } });
app.use('/api', limiter(1000));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', limiter(50), authRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
