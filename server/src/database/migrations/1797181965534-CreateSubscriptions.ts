import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSubscriptions1797181965534 implements MigrationInterface {
  name = 'CreateSubscriptions1797181965534';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "subscriptions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "service" character varying(64) NOT NULL, "access_token" text NOT NULL, "refresh_token" text, "token_expires_at" TIMESTAMP WITH TIME ZONE, "scope" text, "status" character varying(16) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_subscriptions_user_service" UNIQUE ("user_id", "service"), CONSTRAINT "CHK_subscriptions_status" CHECK ("status" IN ('active', 'expired')), CONSTRAINT "PK_a87248d73155605cf782be9ee5e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_subscriptions_token_expires_at" ON "subscriptions"  ("token_expires_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_d0a95ef8a28188364c546eb65c1" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_d0a95ef8a28188364c546eb65c1"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_subscriptions_token_expires_at"`,
    );
    await queryRunner.query(`DROP TABLE "subscriptions"`);
  }
}
