import { defineConfig } from 'vitest/config';

// The simulator tests generate whole public and hidden sets; on a busy machine or a CI runner they can exceed
// vitest's 5 s default, so the per-test timeout is raised. A real hang still fails.
export default defineConfig({ test: { environment: 'node', include: ['src/**/*.test.ts'], testTimeout: 60_000 } });
