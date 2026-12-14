import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReviews1797258191014 implements MigrationInterface {
  name = 'CreateReviews1797258191014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "reviews" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "run_step_id" uuid NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'pending', "proposed_value" jsonb NOT NULL, "final_value" jsonb, "decided_by" uuid, "decided_at" TIMESTAMP WITH TIME ZONE, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_reviews_run_step_id" UNIQUE ("run_step_id"), CONSTRAINT "CHK_reviews_status" CHECK ("status" IN ('pending', 'approved', 'rejected', 'expired')), CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reviews_decided_by" ON "reviews"  ("decided_by") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reviews_pending_expires_at" ON "reviews"  ("expires_at") WHERE "status" = 'pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "FK_5a4272acebb2156538f1a7bf23e" FOREIGN KEY ("run_step_id") REFERENCES "run_steps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "FK_1c5225b39451fb71ec4a94e54a1" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reviews" DROP CONSTRAINT "FK_1c5225b39451fb71ec4a94e54a1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" DROP CONSTRAINT "FK_5a4272acebb2156538f1a7bf23e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_reviews_pending_expires_at"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_reviews_decided_by"`);
    await queryRunner.query(`DROP TABLE "reviews"`);
  }
}
