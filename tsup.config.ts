import { defineConfig } from 'tsup'

// One build for both entry points with code splitting: the kernel and the core plugins that `.` and
// `./plugins` both export live in a shared chunk, so `@oxog/scrollex` and `@oxog/scrollex/plugins` hand
// out the same functions and share module state (e.g. the per-kernel infinite loader state). With two
// separate builds each entry bundled its own copy.
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'plugins/index': 'src/plugins/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  // `npm run build` cleans `dist` before tsup starts.
  clean: false,
  treeshake: true,
  splitting: true,
  minify: false,
  external: ['react', 'react-dom'],
  esbuildOptions(options) {
    options.jsx = 'automatic'
  },
})
