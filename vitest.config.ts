import path from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Unit tests only. Pages are exercised end to end by Playwright (`tests/`)
// against the real stack; that run does not feed this coverage report.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      // SonarQube reads coverage/lcov.info (gha-workflows check.yml).
      reporter: ['text-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      // Generated or bootstrap code; mirrored in the sonar job's
      // coverage-exclusions so both report the same figure.
      exclude: [
        'src/components/ui/**',
        'src/routeTree.gen.ts',
        'src/main.tsx',
        'src/test/**',
        'src/**/*.test.{ts,tsx}',
      ],
    },
  },
})
