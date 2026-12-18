import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  // rawBody: webhook signatures are checked on the exact bytes received (#24)
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableCors();
  const config = new DocumentBuilder()
    .setTitle('AREA API')
    .setVersion('0.1.0')
    // "Authorize" button in Swagger UI, for routes marked @ApiBearerAuth()
    .addBearerAuth()
    .build();
  // Browsable UI at /api/docs, raw spec at /api/docs-json (client contract)
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, config),
  );
  await app.listen(process.env.PORT ?? 8080);
}
void bootstrap();
