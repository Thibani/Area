import { Module } from '@nestjs/common';
import { AboutController } from './about.controller';
import { RegistryService, SERVICES } from './registry.service';
import { ALL_SERVICES } from './services';

@Module({
  controllers: [AboutController],
  providers: [RegistryService, { provide: SERVICES, useValue: ALL_SERVICES }],
  exports: [RegistryService],
})
export class RegistryModule {}
