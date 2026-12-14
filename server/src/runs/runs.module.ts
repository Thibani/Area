import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Run } from './entities/run.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Run])],
  exports: [TypeOrmModule],
})
export class RunsModule {}
