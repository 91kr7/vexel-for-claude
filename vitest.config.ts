import { configDefaults, defineConfig } from 'vitest/config';

// Linux and macOS only: these start the real server and drive it with what Windows lacks (the Node fake CLI started
// directly in a pseudo-terminal, POSIX signals, /proc, `sleep` processes). main-windows and the other *-windows tests cover Windows.
const NOT_ON_WINDOWS = [
  'src/server/main.test.ts',
  'src/server/main-attention.test.ts',
  'src/server/main-ended-external.test.ts',
  'src/server/main-local-access.test.ts',
  'src/server/main-processes.test.ts',
  'src/server/main-shutdown.test.ts',
  'src/server/main-waiting-detail.test.ts',
];

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: process.platform === 'win32' ? [...configDefaults.exclude, ...NOT_ON_WINDOWS] : configDefaults.exclude,
    passWithNoTests: true,
    // At most 4 test workers: a full run must leave the machine usable (knowledge base `limited-test-parallelism`).
    maxWorkers: 4,
    // The servers the tests start never ask GitHub for releases: port 9 refuses.
    env: { AI_CLIENT_RELEASE_SOURCE_URL: 'http://127.0.0.1:9/releases/latest' },
  },
});
