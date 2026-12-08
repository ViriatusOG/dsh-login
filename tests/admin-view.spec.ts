import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AdminViewSettings } from '../src/admin-view.ts'

let root: string | undefined

afterEach(async () => {
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

/** Fresh temp dir; returns the AdminViewSettings pointed at <root>/admin-view.json. */
async function fresh(): Promise<{ settings: AdminViewSettings; file: string }> {
  root = await mkdtemp(join(tmpdir(), 'dsh-login-admin-view-'))
  const file = join(root, 'admin-view.json')
  return { settings: new AdminViewSettings(file), file }
}

describe('AdminViewSettings', () => {
  it('defaults every admin to showing everything', async () => {
    const { settings } = await fresh()
    expect(settings.isHidden('root')).toBe(false)
    expect(settings.isHidden('nobody')).toBe(false)
  })

  it('sets, clears, and persists per-admin flags across restarts', async () => {
    const { settings, file } = await fresh()
    settings.setHidden('root', true)
    settings.setHidden('admin2', true)
    settings.setHidden('root', false)
    await settings.flush()
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ admin2: true })
    // A fresh instance reads the persisted state back.
    const second = new AdminViewSettings(file)
    expect(second.isHidden('admin2')).toBe(true)
    expect(second.isHidden('root')).toBe(false)
  })

  it('ignores empty usernames and survives a corrupt file', async () => {
    const { settings, file } = await fresh()
    await writeFile(file, '{ not json', 'utf8')
    const reloaded = new AdminViewSettings(file)
    expect(reloaded.isHidden('root')).toBe(false)
    reloaded.setHidden('', true)
    expect(reloaded.isHidden('')).toBe(false)
    reloaded.setHidden('root', true)
    await reloaded.flush()
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ root: true })
  })
})