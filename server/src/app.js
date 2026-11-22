import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env.js';
import { authRouter } from './modules/auth/router.js';
import { eventsRouter } from './modules/events/router.js';
import { discoveryRouter } from './modules/discovery/router.js';
import { bookingRouter } from './modules/booking/router.js';
import { feedbackRouter } from './modules/feedback-ai/router.js';
import { errorHandler, notFound } from './shared/errors.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: config.origins }));
app.use(express.json({ limit: '64kb' }));
app.get('/api/health', (_, res) => res.json({ status: 'ok', project: 'tickets-ok', stage: 'foundation' }));
app.use('/api/auth', authRouter);                  // M1
app.use('/api', eventsRouter);                     // M2
app.use('/api', discoveryRouter);                  // M3
app.use('/api', bookingRouter);                    // M4
app.use('/api', feedbackRouter);                   // M5
app.use(notFound);
app.use(errorHandler);
