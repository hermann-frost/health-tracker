import { defineConfig } from 'vitest/config';

// Date logic works in local time; tests run in a fixed zone (with DST) to be deterministic.
process.env.TZ = 'Europe/Berlin';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/core/**', 'src/domain/**', 'src/storage/**', 'build/csp.ts', 'build/service-worker.ts'],
      reporter: ['text', 'html'],
      thresholds: { statements: 95, branches: 85, functions: 95, lines: 95 },
    },
  },
});
