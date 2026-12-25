import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
    // At most 4 test workers: a full run must leave the machine usable (knowledge base `limited-test-parallelism`).
    maxWorkers: 4,
    env: {
      // The servers the tests start never ask GitHub for releases: port 9 refuses.
      AI_CLIENT_RELEASE_SOURCE_URL: 'http://127.0.0.1:9/releases/latest',
      // They never read the user's own data, nor open a remote access port on the network.
      AI_CLIENT_DATA_DIR: path.join(os.tmpdir(), 'ai-client-vitest-data'),
      AI_CLIENT_REMOTE_HOST: '127.0.0.1',
    },
  },
});
