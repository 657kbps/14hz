import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: {
    entry: ['src/index.ts'],
    dts: false,
    clean: true,
    format: ['esm'],
    platform: 'node',
    target: 'node22',
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
