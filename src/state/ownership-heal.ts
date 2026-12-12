/**
 * Ownership self-heal for the sidecar.
 *
 * DSH stores one session directory per workspace under `<DSH_HOME>/sessions`,
 * named after the workspace path (`/mnt/data/dsh/workspaces/mar` becomes
 * `--mnt-data-dsh-workspaces-mar--`). A user's own workspace therefore ends
 * in `--<username>--`, and every session inside it belongs to that user.
 *
 * The attribution sidecar can drift from that truth: the owned-session closure
 * used to adopt parent-chain children from the live session probe and record
 * them under the probing user, so an unrestricted admin probe could re-attribute
 * another user's sessions to itself (seen live on DSH 0.3.0-rc.1, where seven
 * of mar's sessions sat under hugo). Once corrupted, hide-other-users-workspaces
 * could not hide them: the admin's own view rules read the sidecar.
 *
 * Reconciling at boot is safe and narrow: only session directories whose slug
 * ends in `-<username>--` for a known username are touched, and only when the
 * sidecar disagrees with the directory's owner.
 */
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

export interface OwnershipHealLike {
  lookup(id: string): string | undefined
  record(id: string, username: string): void
}

export interface OwnershipHealResult {
  healed: Array<{ sessionId: string; from: string | undefined; to: string }>
}

/** Reconcile the sidecar against the session-directory layout. Returns what changed. */
export async function healOwnershipFromSessionDirs(opts: {
  sessionsDir: string
  usernames: readonly string[]
  ownership: OwnershipHealLike
  warn?: (message: string) => void
}): Promise<OwnershipHealResult> {
  const healed: OwnershipHealResult['healed'] = []
  let entries: string[]
  try {
    entries = await readdir(opts.sessionsDir)
  } catch {
    return { healed }
  }
  for (const username of opts.usernames) {
    // The slug is the workspace path with '/' mapped to '-': a user-owned
    // workspace folder `<root>/<username>` ends in `--<path-slug>-<username>--`.
    const suffix = `-${username}--`
    for (const entry of entries) {
      if (!entry.endsWith(suffix)) continue
      let sessionIds: string[]
      try {
        sessionIds = (await readdir(join(opts.sessionsDir, entry))).filter(name => name.startsWith('session-'))
      } catch {
        continue
      }
      for (const sessionId of sessionIds) {
        const current = opts.ownership.lookup(sessionId)
        if (current === username) continue
        opts.ownership.record(sessionId, username)
        healed.push({ sessionId, from: current, to: username })
        opts.warn?.(`dsh-login: healed ownership of ${sessionId} -> ${username} (was ${current ?? 'unattributed'})`)
      }
    }
  }
  return { healed }
}