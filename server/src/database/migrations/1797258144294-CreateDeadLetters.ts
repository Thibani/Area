import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDeadLetters1797258144294 implements MigrationInterface {
  name = 'CreateDeadLetters1797258144294';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "dead_letters" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "run_step_id" uuid NOT NULL, "reason" text NOT NULL, "attempts" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "replayed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_084e63809483fb0a9c48aae607f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dead_letters_run_step_id" ON "dead_letters"  ("run_step_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_dead_letters_open_step" ON "dead_letters"  ("run_step_id") WHERE "replayed_at" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "dead_letters" ADD CONSTRAINT "FK_a9febe2a0c2db9ee53f6c75b2de" FOREIGN KEY ("run_step_id") REFERENCES "run_steps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "dead_letters" DROP CONSTRAINT "FK_a9febe2a0c2db9ee53f6c75b2de"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_dead_letters_open_step"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_dead_letters_run_step_id"`,
    );
    await queryRunner.query(`DROP TABLE "dead_letters"`);
  }
}
