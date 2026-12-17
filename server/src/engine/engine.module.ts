import { Module } from '@nestjs/common';
import { RegistryModule } from '../registry/registry.module';
import { RunsModule } from '../runs/runs.module';
import { EngineService, RUN_STORE } from './engine.service';
import { TypeOrmRunStore } from './typeorm-runstore';

@Module({
  imports: [RegistryModule, RunsModule],
  providers: [EngineService, { provide: RUN_STORE, useClass: TypeOrmRunStore }],
  exports: [EngineService],
})
export class EngineModule {}
