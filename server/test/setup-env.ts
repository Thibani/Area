import { applyTestEnv } from './test-env';

// Runs inside each test file's own environment (Jest gives every file a copy)
applyTestEnv(process.env);
