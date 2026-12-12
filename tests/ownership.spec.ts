import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OwnershipIndex } from '../src/state/ownership.ts'
import { healOwnershipFromSessionDirs } from '../src/state/ownership-heal.ts'
import { tmpFile } from './helpers.ts'

describe('OwnershipIndex', () => {
  it('records and looks up', () => {
    const idx = new OwnershipIndex(tmpFile())
    idx.record('s1', 'alice')
    expect(idx.lookup('s1')).toBe('alice')
    expect(idx.lookup('s2')).toBeUndefined()
  })

  it('persists through flush and reloads in a new instance', async () => {
    const file = tmpFile()
    const idx = new OwnershipIndex(file)
    idx.record('s1', 'alice')
    await idx.flush()
    const reloaded = new OwnershipIndex(file)
    expect(reloaded.lookup('s1')).toBe('alice')
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ s1: 'alice' })
  })

  it('re-record overwrites, corrupt file starts empty', async () => {
    const file = tmpFile()
    const idx = new OwnershipIndex(file)
    idx.record('s1', 'alice')
    idx.record('s1', 'bob')
    await idx.flush()
    expect(new OwnershipIndex(file).lookup('s1')).toBe('bob')
    const corrupt = tmpFile()
    writeFileSync(corrupt, '{not json')
    expect(new OwnershipIndex(corrupt).lookup('x')).toBeUndefined()
  })
})

describe('ownership self-heal from session directories', () => {
  it('re-attributes sessions of a user-owned workspace directory to that user', async () => {
    const { mkdtempSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { tmpdir } = await import('node:os')
    const sessionsDir = mkdtempSync(join(tmpdir(), 'dshlu-heal-'))
    const { mkdirSync, writeFileSync } = await import('node:fs')
    const marDir = join(sessionsDir, '--mnt-data-dsh-workspaces-mar--')
    const hugoDir = join(sessionsDir, '--mnt-data-dsh-workspaces-hugo-home--')
    const otherDir = join(sessionsDir, '--mnt-data-dsh-workspaces-home--')
    mkdirSync(marDir); mkdirSync(hugoDir); mkdirSync(otherDir)
    writeFileSync(join(marDir, 'session-a'), '')
    writeFileSync(join(marDir, 'session-b'), '')
    writeFileSync(join(hugoDir, 'session-c'), '')
    writeFileSync(join(otherDir, 'session-d'), '')
    const idx = new OwnershipIndex(tmpFile())
    idx.record('session-a', 'hugo') // corrupted by an old unrestricted probe
    idx.record('session-c', 'hugo') // already correct
    idx.record('session-d', 'hugo') // hugo's own workspace, untouched by the heal
    const result = await healOwnershipFromSessionDirs({
      sessionsDir,
      usernames: ['hugo', 'mar'],
      ownership: idx,
    })
    expect(result.healed).toEqual([
      { sessionId: 'session-a', from: 'hugo', to: 'mar' },
      { sessionId: 'session-b', from: undefined, to: 'mar' },
    ])
    expect(idx.lookup('session-a')).toBe('mar')
    expect(idx.lookup('session-c')).toBe('hugo')
    expect(idx.lookup('session-d')).toBe('hugo')
  })

  it('is a no-op when the sessions directory is missing', async () => {
    const idx = new OwnershipIndex(tmpFile())
    const result = await healOwnershipFromSessionDirs({
      sessionsDir: '/nonexistent-dshlu-sessions-dir',
      usernames: ['hugo'],
      ownership: idx,
    })
    expect(result.healed).toEqual([])
  })
})
