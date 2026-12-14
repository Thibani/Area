import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeadLetter } from './entities/dead-letter.entity';
import { RunStep } from './entities/run-step.entity';
import { Run } from './entities/run.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Run, RunStep, DeadLetter])],
  exports: [TypeOrmModule],
})
export class RunsModule {}
