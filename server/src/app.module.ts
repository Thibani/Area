import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RegistryModule } from './registry/registry.module';
import { databaseOptions } from './database/database.options';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      ...databaseOptions(),
      autoLoadEntities: true,
      // Pending migrations are applied at startup: a clean `docker compose up`
      // creates the schema with no manual step
      migrationsRun: true,
      // Tests fail fast with the real error instead of retrying for 30 s
      retryAttempts: process.env.NODE_ENV === 'test' ? 0 : undefined,
    }),
    RegistryModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
