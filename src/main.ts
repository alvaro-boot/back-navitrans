import './config/env.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const port = Number(process.env.PORT) || 3001;
  await app.listen(port);
  console.log(`NAVITRANS API lista en http://127.0.0.1:${port}`);
}
void bootstrap();
