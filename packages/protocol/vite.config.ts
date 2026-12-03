import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: {
    entry: ['src/index.ts'],
    dts: true,
    clean: false,
    format: ['esm'],
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
