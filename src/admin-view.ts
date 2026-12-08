/**
 * AdminViewSettings — per-admin persisted sidebar view preferences.
 *
 * Currently one flag: `hideOtherWorkspaces`. When on for an admin, the
 * dispatch-seam guard narrows that admin's `workspace.follow` stream down to
 * the workspaces they own plus the unattributed ones, so the sidebar stays
 * clean in multi-user deployments (see dispatch-guard.ts). It is a VIEW
 * preference, not a permission change: the admin keeps full access to every
 * workspace and session through every other surface.
 *
 * Same contract as BooleanSetting / WorkspaceRootSetting: memory is
 * authoritative for the running process, the JSON file
 * (`{ "<username>": true }`) is restart survival best-effort. Absent,
 * corrupt, or unreadable files start empty — every admin sees everything,
 * which is the pre-existing behavior.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** Debounce window for coalescing disk writes (ms). */
const SAVE_DEBOUNCE_MS = 200

export class AdminViewSettings {
  /** username → hide-other-users'-workspaces; absent key = show everything. */
  private readonly hide = new Map<string, boolean>()
  private saveTimer: ReturnType<typeof setTimeout> | undefined
  /** Tail of a single serialized write queue; writes never overlap. */
  private saving: Promise<void> = Promise.resolve()

  constructor(private readonly filePath: string) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as unknown
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [username, value] of Object.entries(parsed as Record<string, unknown>)) {
          if (value === true && username !== '') this.hide.set(username, true)
        }
      }
    } catch { /* absent or corrupt: show everything */ }
  }

  /** Whether `username` has hidden other users' workspaces. */
  isHidden(username: string): boolean {
    return this.hide.get(username) === true
  }

  /** Set the flag for `username` (`false` clears it) and persist. */
  setHidden(username: string, hidden: boolean): void {
    if (username === '') return
    if (hidden) this.hide.set(username, true)
    else this.hide.delete(username)
    this.scheduleSave()
  }

  /** Force the pending save; resolves when the queued write settled. */
  async flush(): Promise<void> {
    if (this.saveTimer !== undefined) {
      clearTimeout(this.saveTimer)
      this.saveTimer = undefined
    }
    this.saving = this.saving.then(() => this.writeNow())
    await this.saving
  }

  private scheduleSave(): void {
    if (this.saveTimer !== undefined) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined
      this.saving = this.saving.then(() => this.writeNow())
    }, SAVE_DEBOUNCE_MS)
  }

  private async writeNow(): Promise<void> {
    try {
      await mkdir(dirname(this.filePath), { recursive: true })
      const payload: Record<string, boolean> = {}
      for (const [username, hidden] of this.hide) if (hidden) payload[username] = true
      await writeFile(this.filePath, `${JSON.stringify(payload)}\n`, 'utf8')
    } catch { /* persistence is best-effort; memory stays authoritative */ }
  }
}