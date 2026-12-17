import 'dotenv/config';
import 'reflect-metadata';
import '@nestjs/core';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
}

bootstrap();
