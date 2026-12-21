import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EngineModule } from '../engine/engine.module';
import { RegistryModule } from '../registry/registry.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { HookEvent } from './entities/hook-event.entity';
import { HooksController } from './hooks.controller';
import { HooksScheduler } from './hooks.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([HookEvent]),
    RegistryModule,
    EngineModule,
    SubscriptionsModule,
  ],
  controllers: [HooksController],
  providers: [HooksScheduler],
  exports: [TypeOrmModule],
})
export class HooksModule {}
