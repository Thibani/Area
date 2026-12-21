import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CryptoModule } from './crypto/crypto.module';
import { HooksModule } from './hooks/hooks.module';
import { RegistryModule } from './registry/registry.module';
import { ReviewsModule } from './reviews/reviews.module';
import { RunsModule } from './runs/runs.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { databaseOptions } from './database/database.options';
import { validateEnv } from './env.validation';
import { UsersModule } from './users/users.module';
import { WorkflowsModule } from './workflows/workflows.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
      validate: validateEnv,
    }),
    TypeOrmModule.forRoot({
      ...databaseOptions(),
      autoLoadEntities: true,
      // Pending migrations are applied at startup: a clean `docker compose up`
      // creates the schema with no manual step
      migrationsRun: true,
      // Tests fail fast with the real error instead of retrying for 30 s
      retryAttempts: process.env.NODE_ENV === 'test' ? 0 : undefined,
    }),
    CryptoModule,
    RegistryModule,
    UsersModule,
    AuthModule,
    SubscriptionsModule,
    WorkflowsModule,
    HooksModule,
    RunsModule,
    ReviewsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Validates every DTO (here rather than in main.ts, so e2e tests get it too)
    { provide: APP_PIPE, useValue: new ValidationPipe({ whitelist: true }) },
  ],
})
export class AppModule {}
