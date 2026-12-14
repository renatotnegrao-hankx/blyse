import { defineConfig } from 'vitest/config';
// Testes de integração: rodam contra o emulador do Firestore (npm run test:int)
export default defineConfig({ test: { include: ['test/**/*.int.test.ts'], testTimeout: 30_000, hookTimeout: 30_000, fileParallelism: false } });
