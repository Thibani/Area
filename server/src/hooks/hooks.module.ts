import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HookEvent } from './entities/hook-event.entity';

@Module({
  imports: [TypeOrmModule.forFeature([HookEvent])],
  exports: [TypeOrmModule],
})
export class HooksModule {}
