import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegistryModule } from '../registry/registry.module';
import { Workflow } from './entities/workflow.entity';
import { WorkflowsController } from './workflows.controller';
import { WorkflowsService } from './workflows.service';

@Module({
  imports: [TypeOrmModule.forFeature([Workflow]), RegistryModule],
  controllers: [WorkflowsController],
  providers: [WorkflowsService],
  exports: [TypeOrmModule, WorkflowsService],
})
export class WorkflowsModule {}
