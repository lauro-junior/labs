import Fastify from 'fastify';
import cors from '@fastify/cors';
import dotenv from 'dotenv';
import whatsappRoutes from './routes/whatsapp';
import webhookRoutes from './routes/webhook';

dotenv.config();

const app = Fastify({ logger: true, bodyLimit: 25 * 1024 * 1024 }); // 25 MB para uploads de mídia

app.register(cors, { origin: true });
app.register(whatsappRoutes, { prefix: '/api' });
app.register(webhookRoutes, { prefix: '/api' });

export default app;
