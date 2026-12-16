import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsObject, IsString, MaxLength } from 'class-validator';
import type { WorkflowDefinition } from '../workflow.types';

export class CreateWorkflowDto {
  @ApiProperty({ example: 'Hourly ping', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  // Only "an object" here: its content is checked by validateWorkflow (ADR-0003)
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Node chain, format in docs/adr/0003-workflow-engine.md',
  })
  @IsObject()
  definition: WorkflowDefinition;
}
