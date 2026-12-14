import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HooksModule } from './hooks/hooks.module';
import { RegistryModule } from './registry/registry.module';
import { ReviewsModule } from './reviews/reviews.module';
import { RunsModule } from './runs/runs.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { databaseOptions } from './database/database.options';
import { UsersModule } from './users/users.module';
import { WorkflowsModule } from './workflows/workflows.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      ...databaseOptions(),
      autoLoadEntities: true,
      // Pending migrations are applied at startup: a clean `docker compose up`
      // creates the schema with no manual step
      migrationsRun: true,
    }),
    RegistryModule,
    UsersModule,
    SubscriptionsModule,
    WorkflowsModule,
    HooksModule,
    RunsModule,
    ReviewsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
