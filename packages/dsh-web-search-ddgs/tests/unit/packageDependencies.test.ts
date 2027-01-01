import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const packageRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))))

function readManifest() {
  return JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
  }
}

function collectLibJsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(dir, entry.name)
    if (entry.isDirectory()) return collectLibJsFiles(entryPath)
    return entry.isFile() && entry.name.endsWith('.js') ? [entryPath] : []
  })
}

describe('package dependencies', () => {
  it('drops @apkawa/utils and any workspace:* value from runtime dependencies', () => {
    const manifest = readManifest()
    const dependencies = manifest.dependencies ?? {}
    expect(dependencies).not.toHaveProperty('@apkawa/utils')
    expect(Object.values(dependencies)).not.toContain('workspace:*')
  })

  it('keeps built lib/**/*.js free of @apkawa/utils imports and bare specifiers', () => {
    const importRequireOffenders: string[] = []
    const bareOffenders: string[] = []
    for (const file of collectLibJsFiles(join(packageRoot, 'lib'))) {
      const content = readFileSync(file, 'utf8')
      if (
        /from\s+['"]@apkawa\/utils['"]/.test(content) ||
        /require\(\s*['"]@apkawa\/utils['"]\s*\)/.test(content)
      ) {
        importRequireOffenders.push(relative(packageRoot, file))
      }
      if (/['"]@apkawa\/utils['"]/.test(content)) {
        bareOffenders.push(relative(packageRoot, file))
      }
    }
    expect(importRequireOffenders).toEqual([])
    expect(bareOffenders).toEqual([])
  })
})
