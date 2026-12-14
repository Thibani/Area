import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRunSteps1797258105706 implements MigrationInterface {
  name = 'CreateRunSteps1797258105706';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "run_steps" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "run_id" uuid NOT NULL, "node_id" character varying(64) NOT NULL, "position" integer NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'running', "input" jsonb, "output" jsonb, "error" text, "attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "finished_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_run_steps_run_position" UNIQUE ("run_id", "position"), CONSTRAINT "UQ_run_steps_run_node" UNIQUE ("run_id", "node_id"), CONSTRAINT "CHK_run_steps_output_object" CHECK ("output" IS NULL OR jsonb_typeof("output") = 'object'), CONSTRAINT "CHK_run_steps_input_object" CHECK ("input" IS NULL OR jsonb_typeof("input") = 'object'), CONSTRAINT "CHK_run_steps_attempts" CHECK ("attempts" >= 0), CONSTRAINT "CHK_run_steps_status" CHECK ("status" IN ('running', 'retrying', 'succeeded', 'failed', 'suspended')), CONSTRAINT "PK_2715c16961bdba2e3f7632da164" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_run_steps_next_attempt_at" ON "run_steps"  ("next_attempt_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "run_steps" ADD CONSTRAINT "FK_7f6526c62f033b0b92cbea2b802" FOREIGN KEY ("run_id") REFERENCES "runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "run_steps" DROP CONSTRAINT "FK_7f6526c62f033b0b92cbea2b802"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_run_steps_next_attempt_at"`,
    );
    await queryRunner.query(`DROP TABLE "run_steps"`);
  }
}
