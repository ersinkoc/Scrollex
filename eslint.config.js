import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'website/', 'node_modules/'] },
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      // The hooks deliberately leave callbacks out of some dependency lists (they are read from refs)
      'react-hooks/exhaustive-deps': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // TypeScript checks identifiers; the DOM/Node globals would otherwise need listing here
      'no-undef': 'off',
      // debounce/throttle forward the caller's `this` to the wrapped function
      '@typescript-eslint/no-this-alias': 'off',
    },
  },
  {
    // Smoke tests run in plain Node against the installed package (scripts/check-package.mjs)
    files: ['tests/package/**/*.{mjs,cjs}', 'scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
)
