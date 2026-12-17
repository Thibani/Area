import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegistryModule } from '../registry/registry.module';
import { HookEvent } from './entities/hook-event.entity';
import { HooksScheduler } from './hooks.scheduler';

@Module({
  imports: [TypeOrmModule.forFeature([HookEvent]), RegistryModule],
  providers: [HooksScheduler],
  exports: [TypeOrmModule],
})
export class HooksModule {}
