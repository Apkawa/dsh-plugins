import { describe, it, expect } from 'vitest'
import { fieldsFor, isValidServerName, parseArgs, serializeArgs, unwrap, McpSettingsError, type RpcResult } from '../../../src/client/form.ts'

describe('fieldsFor (transport → visible field set)', () => {
  it('stdio shows command and args, hides url', () => {
    expect(fieldsFor('stdio')).toStrictEqual({ command: true, args: true, url: false })
  })

  it('streamable-http shows url, hides command and args', () => {
    expect(fieldsFor('streamable-http')).toStrictEqual({ command: false, args: false, url: true })
  })
})

describe('parseArgs (args textarea → array)', () => {
  it('takes one arg per line, preserving order', () => {
    expect(parseArgs('-y\n--port\n3000')).toStrictEqual(['-y', '--port', '3000'])
  })

  it('drops blank and whitespace-only lines', () => {
    expect(parseArgs('-y\n\n   \n--verbose')).toStrictEqual(['-y', '--verbose'])
  })

  it('trims each line but keeps inner spaces', () => {
    expect(parseArgs('  --cwd  /srv/app  ')).toStrictEqual(['--cwd  /srv/app'])
  })

  it('empty text parses to an empty array', () => {
    expect(parseArgs('')).toStrictEqual([])
    expect(parseArgs('\n\n')).toStrictEqual([])
  })
})

describe('serializeArgs (array → args textarea)', () => {
  it('joins args one per line', () => {
    expect(serializeArgs(['-y', '--port', '3000'])).toBe('-y\n--port\n3000')
  })

  it('empty array serializes to empty text', () => {
    expect(serializeArgs([])).toBe('')
  })

  it('round-trips through parseArgs', () => {
    const args = ['-y', '--cwd /srv/app', '3000']
    expect(parseArgs(serializeArgs(args))).toStrictEqual(args)
  })
})

describe('isValidServerName (the store name rule)', () => {
  it('accepts letters, digits, underscore and hyphen up to 32 chars', () => {
    expect(isValidServerName('my-server')).toBe(true)
    expect(isValidServerName('Server_1')).toBe(true)
    expect(isValidServerName('a'.repeat(32))).toBe(true)
  })

  it('rejects empty names, 33-char names and out-of-set characters', () => {
    expect(isValidServerName('')).toBe(false)
    expect(isValidServerName('a'.repeat(33))).toBe(false)
    expect(isValidServerName('my.server')).toBe(false)
    expect(isValidServerName('my server')).toBe(false)
  })
})

describe('unwrap (RPC carrier)', () => {
  it('returns the value on ok', () => {
    const result = { ok: true, value: [{ serverName: 'a', transport: 'stdio', command: 'npx', args: [], enabled: true }] } as RpcResult
    expect(unwrap(result)).toStrictEqual(result.value)
  })

  it('returns null and objects on ok', () => {
    expect(unwrap({ ok: true, value: null } as RpcResult)).toBe(null)
    expect(unwrap({ ok: true, value: { x: 1 } } as RpcResult)).toStrictEqual({ x: 1 })
  })

  it('throws a typed error carrying code and message on failure', () => {
    const result = { ok: false, error: { code: 'DUPLICATE_SERVER_NAME', message: 'duplicate server name: gh', details: {} } } as RpcResult
    try {
      unwrap(result)
      expect.unreachable('unwrap must throw on a carrier failure')
    } catch (error) {
      expect(error).toBeInstanceOf(McpSettingsError)
      expect(error).toBeInstanceOf(Error)
      expect((error as McpSettingsError).code).toBe('DUPLICATE_SERVER_NAME')
      expect((error as McpSettingsError).message).toBe('duplicate server name: gh')
    }
  })
})