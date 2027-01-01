import { defineConfig } from 'tsdown'

// Host half only: single entry, ESM for node. Bundle ONLY @apkawa/utils
// (devDependency, workspace:*) so lib/index.js is self-contained; keep
// node:* builtins and the @deepseek-ai/schemastery peer external.
// cordis / dsh-settings imports in src/ are `import type` only and are erased.
// No banner/footer/CSS plugin (unlike the client config in tsdown.config.ts).
// clean: false so this config can share outDir lib/ with the client config.
// dts: false — declarations come from a declaration-only tsc pass
// (`tsc -p tsconfig.json --emitDeclarationOnly`) in the build script;
// tsdown `dts: true` emitted a bogus lib/index.ts instead of lib/index.d.ts.
export default defineConfig({
  entry: { index: './src/index.ts' },
  outDir: 'lib',
  format: 'esm',
  platform: 'node',
  target: 'es2024',
  dts: false,
  clean: false,
  hash: false,
  sourcemap: true,
  deps: {
    alwaysBundle: ['@apkawa/utils'],
    neverBundle: ['@deepseek-ai/schemastery', /^node:/],
  },
  outputOptions: {
    entryFileNames: 'index.js',
  },
})
