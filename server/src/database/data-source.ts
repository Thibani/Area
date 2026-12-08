import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database.options';

// Used by the TypeORM CLI only (npm run migration:*), which runs outside
// NestJS: load the repository's .env so it finds the same credentials.
const rootEnv = join(__dirname, '..', '..', '..', '.env');
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

export default new DataSource({
  ...databaseOptions(),
  entities: [join(__dirname, '..', '**', '*.entity.ts')],
});
