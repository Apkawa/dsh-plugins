import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const packageRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))))

function readManifest() {
  return JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
}

describe('image-editor dependency placement', () => {
  it('keeps @apkawa/image-editor out of runtime dependencies and in devDependencies', () => {
    const manifest = readManifest()
    const dependencies = manifest.dependencies ?? {}
    expect(Object.values(dependencies)).not.toContain('workspace:*')
    expect(dependencies).not.toHaveProperty('@apkawa/image-editor')
    expect(manifest.devDependencies?.['@apkawa/image-editor']).toBe('workspace:*')
  })

  it('keeps @apkawa/image-editor inlined in the built client bundle', () => {
    const bundle = readFileSync(join(packageRoot, 'lib/client/index.js'), 'utf8')
    expect(bundle).not.toContain('@apkawa/image-editor')
  })
})
