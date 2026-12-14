import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRuns1797257313875 implements MigrationInterface {
  name = 'CreateRuns1797257313875';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "runs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "workflow_id" uuid NOT NULL, "hook_event_id" uuid, "status" character varying(16) NOT NULL DEFAULT 'pending', "definition" jsonb NOT NULL, "error" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "started_at" TIMESTAMP WITH TIME ZONE, "finished_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_runs_hook_event_id" UNIQUE ("hook_event_id"), CONSTRAINT "CHK_runs_definition_object" CHECK (jsonb_typeof("definition") = 'object'), CONSTRAINT "CHK_runs_status" CHECK ("status" IN ('pending', 'running', 'waiting', 'succeeded', 'failed')), CONSTRAINT "PK_46d6a1e257c38ba58f1a3c30836" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_runs_status" ON "runs"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_runs_workflow_created_at" ON "runs"  ("workflow_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" ADD CONSTRAINT "FK_eb87ec7998d1c9fbe0d0a2b84ed" FOREIGN KEY ("workflow_id") REFERENCES "workflows"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" ADD CONSTRAINT "FK_0fb07bb36eb32169e994832b916" FOREIGN KEY ("hook_event_id") REFERENCES "hook_events"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "runs" DROP CONSTRAINT "FK_0fb07bb36eb32169e994832b916"`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" DROP CONSTRAINT "FK_eb87ec7998d1c9fbe0d0a2b84ed"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_runs_workflow_created_at"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_runs_status"`);
    await queryRunner.query(`DROP TABLE "runs"`);
  }
}
