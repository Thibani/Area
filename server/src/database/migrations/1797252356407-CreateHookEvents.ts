import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateHookEvents1797252356407 implements MigrationInterface {
  name = 'CreateHookEvents1797252356407';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "hook_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "workflow_id" uuid NOT NULL, "external_event_id" character varying(255) NOT NULL, "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_hook_events_workflow_external_event" UNIQUE ("workflow_id", "external_event_id"), CONSTRAINT "PK_630ecef7cfed382639f05f2256d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "hook_events" ADD CONSTRAINT "FK_6d40a5e119b8fb129c5af68974b" FOREIGN KEY ("workflow_id") REFERENCES "workflows"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hook_events" DROP CONSTRAINT "FK_6d40a5e119b8fb129c5af68974b"`,
    );
    await queryRunner.query(`DROP TABLE "hook_events"`);
  }
}
