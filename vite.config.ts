import { defineConfig } from 'vite-plus'

export default defineConfig({
  defaultPackage: 'apps/web',

  fmt: {
    singleQuote: true,
    semi: false,
    tabWidth: 2,
    trailingComma: 'all',
    ignorePatterns: ['dist/**', '_upstream/**', 'apps/web/src-tauri/target/**'],
  },

  lint: {
    plugins: ['typescript', 'react'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      'no-console': ['warn', { allow: ['info', 'warn', 'error', 'debug'] }],
    },
    ignorePatterns: ['dist/**', '_upstream/**', 'apps/web/src-tauri/**'],
  },

  check: {
    fmt: true,
    lint: true,
  },

  staged: {
    '*.{ts,tsx,js,jsx,css,json}': 'vp check --fix',
  },

  run: {
    cache: {
      scripts: true,
      tasks: true,
    },
  },
})
