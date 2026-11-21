import js from '@eslint/js'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist/**', 'coverage/**', 'node_modules/**', 'public/**']),
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Use the Axios client from @/api/apiClient.' },
        { name: 'XMLHttpRequest', message: 'Use the Axios client from @/api/apiClient.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-router',
              importNames: ['Link', 'Navigate', 'useNavigate', 'redirect', 'replace'],
              message: 'Use NavLink for application navigation.',
            },
            {
              name: 'react-router-dom',
              importNames: ['Link', 'Navigate', 'useNavigate', 'redirect', 'replace'],
              message: 'Use NavLink from react-router for application navigation.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['src/components/**/*.tsx', 'src/layouts/**/*.tsx', 'src/pages/**/*.tsx'],
    extends: [reactRefresh.configs.vite],
  },
  {
    files: ['*.config.{js,ts}', 'scripts/**/*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
  eslintConfigPrettier,
])
