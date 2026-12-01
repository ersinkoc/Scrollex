import reactHooks from 'eslint-plugin-react-hooks'
import { oxogConfig } from './eslint.base.mjs'

export default [
  // Browser globals: the virtualizers measure and scroll DOM elements.
  ...oxogConfig({ browser: true }),
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      // The hooks deliberately leave callbacks out of some dependency lists (they are read from refs);
      // each such list carries a one-line disable with the reason
      'react-hooks/exhaustive-deps': 'error',
      // debounce/throttle forward the caller's `this` to the wrapped function
      '@typescript-eslint/no-this-alias': 'off',
    },
  },
]
