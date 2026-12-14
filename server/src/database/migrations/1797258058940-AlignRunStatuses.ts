import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlignRunStatuses1797258058940 implements MigrationInterface {
  name = 'AlignRunStatuses1797258058940';

  // Statuses of #19 (+ AI-REVIEW): a run is created when it starts, so no
  // "pending" (and no started_at: created_at is the start); "waiting" becomes
  // "suspended". TypeORM does not detect CHECK changes: written by hand.
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "runs" DROP CONSTRAINT "CHK_runs_status"`,
    );
    await queryRunner.query(
      `UPDATE "runs" SET "status" = CASE "status" WHEN 'pending' THEN 'running' WHEN 'waiting' THEN 'suspended' ELSE "status" END`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" ADD CONSTRAINT "CHK_runs_status" CHECK ("status" IN ('running', 'suspended', 'succeeded', 'failed', 'rejected'))`,
    );
    await queryRunner.query(`ALTER TABLE "runs" DROP COLUMN "started_at"`);
    await queryRunner.query(
      `ALTER TABLE "runs" ALTER COLUMN "status" SET DEFAULT 'running'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "runs" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" ADD "started_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" DROP CONSTRAINT "CHK_runs_status"`,
    );
    await queryRunner.query(
      `UPDATE "runs" SET "status" = CASE "status" WHEN 'suspended' THEN 'waiting' WHEN 'rejected' THEN 'failed' ELSE "status" END`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" ADD CONSTRAINT "CHK_runs_status" CHECK ("status" IN ('pending', 'running', 'waiting', 'succeeded', 'failed'))`,
    );
  }
}
