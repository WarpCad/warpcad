// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The lock file that stops two MCP servers interleaving writes to one project file
 * (`TODO/ai-009`, `docs/decisions/ai-partner.md` decision 6).
 *
 * `<file>.lock`, created with `O_CREAT | O_EXCL` (`'wx'`), so exactly one process can create
 * it; its contents name the holder (`{ pid, token, at }`). A server holds it only for one
 * read-modify-write — re-read the file, apply the call, write it back — not for its whole
 * life, so two servers on one file both keep working, one write at a time.
 *
 * ## Stale locks
 *
 * A server killed mid-write leaves its lock behind. A waiter takes it over when:
 *
 * - its pid no longer exists on this machine (`process.kill(pid, 0)` → `ESRCH`), or
 * - it cannot be read as a lock at all and is older than `staleMs` (a half-written lock from a
 *   crash, or something that is not ours).
 *
 * Taking over is a rename to a private name and a check of what was moved, never a plain delete,
 * so several waiters that judged the same dead lock stale cannot each remove the next one's new
 * lock (`TODO/io-054`).
 *
 * A live holder is never broken, however old its lock: a write that is slow is still a write.
 * Waiting has a time limit instead, and gives up with a {@link LockTimeoutError} whose message
 * names the holder in plain words.
 *
 * **What this does not cover**: the WarpCad *app*. A browser cannot take a lock file, so the
 * app is protected the other way round — it notices the change on focus and asks before it
 * reloads or overwrites (`src/stores/persistence.js`). That is the "closed file" rule: run the
 * server against a file the app does not have open.
 *
 * @module mcp/lock
 */

import { randomUUID } from 'node:crypto'
import { link, open, readFile, rename, stat, unlink } from 'node:fs/promises'
import { basename } from 'node:path'

/** Waiting for a lock gave up. The message is safe to show as-is. */
export class LockTimeoutError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message)
    this.name = 'LockTimeoutError'
  }
}

/**
 * What {@link acquireLock} returns: call it to release.
 *
 * @typedef {(() => Promise<void>) & { stillHeld: () => Promise<boolean> }} LockRelease
 * `stillHeld()` is whether the lock file on disk is still this holder's. A waiter that wrongly
 * judged a live lock stale moves it aside for a moment (see `takeOver`), so a writer asks just
 * before it commits and starts over if the answer is no.
 */

/**
 * @param {string} file The project file.
 * @returns {string} Its lock file's path.
 */
export function lockPathFor(file) {
  return `${file}.lock`
}

/**
 * @param {number} pid
 * @returns {boolean} Whether a process with this id exists. `EPERM` means it exists but is
 *   someone else's, which still counts.
 */
function processExists(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === 'EPERM'
  }
}

/**
 * @param {string} path
 * @returns {Promise<{ pid: number, token: string } | null>} The holder, or `null` when the lock
 *   is gone or is not a lock this module wrote.
 */
async function readHolder(path) {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8'))
    if (Number.isInteger(parsed?.pid) && typeof parsed?.token === 'string') return { pid: parsed.pid, token: parsed.token }
  } catch {
    /* unreadable: the caller decides by age */
  }
  return null
}

/**
 * Whether the lock at `path` may be taken over, and which lock that judgment was about.
 *
 * @param {string} path
 * @param {number} staleMs
 * @returns {Promise<{ stale: boolean, token: string | null } | null>} `null` when the lock is gone
 *   already (nothing to take over: the next attempt simply creates it).
 */
async function judge(path, staleMs) {
  const holder = await readHolder(path)
  if (holder !== null) return { stale: !processExists(holder.pid), token: holder.token }
  try {
    return { stale: Date.now() - (await stat(path)).mtimeMs >= staleMs, token: null }
  } catch {
    return null
  }
}

/**
 * Remove the stale file at `path` that {@link judge} described, without removing a different file
 * that took its place after that judgment. Used for the takeover mutex only (see {@link takeOver}).
 *
 * The file is **renamed** to a private name (atomic, so only one waiter gets it), read, and
 * deleted if it is still the one judged stale. If it is another file it was live: it is put back
 * with `link`, which fails rather than overwrite a newer file (`rename` onto an existing file
 * replaces it on POSIX and behaves differently on Windows, so it is not used to put back).
 *
 * @param {string} path
 * @param {{ stale: boolean, token: string | null }} judged
 * @param {number} staleMs
 * @returns {Promise<void>}
 */
async function removeStale(path, judged, staleMs) {
  const grave = `${path}.${randomUUID()}.old`
  try {
    await rename(path, grave)
  } catch {
    return // gone already, or claimed by another waiter: the next attempt looks again
  }
  const moved = await readHolder(grave)
  let stale
  if (judged.token !== null) {
    stale = moved?.token === judged.token
  } else {
    // Judged unreadable. Still so (rename keeps the modified time), or it is someone's new file.
    try {
      stale = moved === null && Date.now() - (await stat(grave)).mtimeMs >= staleMs
    } catch {
      stale = false
    }
  }
  if (!stale) await link(grave, path).catch(() => {})
  await unlink(grave).catch(() => {})
}

/**
 * Take over the stale lock at `path` that {@link judge} described (`TODO/io-054`).
 *
 * A plain `unlink` is not safe: waiters A and B both judge the dead holder's lock stale, A removes
 * it and creates its own, and B's `unlink` then removes A's live lock, so both hold. Renaming the
 * lock aside and checking what was moved is no better, because it moves a live lock out of the way
 * while its holder is writing. So takeovers are taken **one at a time** through `<lock>.takeover`,
 * created with `'wx'` like the lock itself and held for two file operations. Under it the lock is
 * read again, and deleted only if it is still the lock that was judged stale. Nothing but a
 * takeover removes a lock whose holder is gone, and a lock cannot be created over an existing
 * file, so that `unlink` can only ever remove the file it checked.
 *
 * A server killed in those two operations leaves the mutex behind; it is cleared by the same
 * rules as a lock, with {@link removeStale}, whose own check is the weaker one: two waiters
 * clearing a stale mutex at the same instant can overlap. That needs two crashes in a row.
 *
 * @param {string} path
 * @param {{ stale: boolean, token: string | null }} judged
 * @param {number} staleMs
 * @returns {Promise<void>}
 */
async function takeOver(path, judged, staleMs) {
  const mutex = `${path}.takeover`
  const mine = randomUUID()
  try {
    const handle = await open(mutex, 'wx')
    try {
      await handle.writeFile(JSON.stringify({ pid: process.pid, token: mine, at: Date.now() }))
    } finally {
      await handle.close()
    }
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'EEXIST') throw error
    const other = await judge(mutex, staleMs)
    if (other?.stale) await removeStale(mutex, other, staleMs)
    return // someone else is taking over, or the mutex was just cleared: look again
  }
  try {
    const now = await judge(path, staleMs)
    if (now?.stale && now.token === judged.token) await unlink(path).catch(() => {})
  } finally {
    if ((await readHolder(mutex))?.token === mine) await unlink(mutex).catch(() => {})
  }
}

/**
 * Take the lock for `file`, waiting for a current holder to finish.
 *
 * @param {string} file The project file (absolute or relative to the working directory).
 * @param {object} [options]
 * @param {number} [options.timeoutMs] How long to wait for a live holder. Default 10 s.
 * @param {number} [options.retryMs] Poll interval while waiting. Default 20 ms.
 * @param {number} [options.staleMs] Age after which an *unreadable* lock is taken over.
 *   Default 30 s. A readable lock is judged by whether its process exists, not its age.
 * @returns {Promise<LockRelease>} Release: removes the lock if it is still this one.
 * @throws {LockTimeoutError} When a live holder kept it for longer than `timeoutMs`.
 */
export async function acquireLock(file, options = {}) {
  const { timeoutMs = 10_000, retryMs = 20, staleMs = 30_000 } = options
  const path = lockPathFor(file)
  const token = randomUUID()
  const deadline = Date.now() + timeoutMs

  for (;;) {
    try {
      const handle = await open(path, 'wx')
      try {
        await handle.writeFile(JSON.stringify({ pid: process.pid, token, at: Date.now() }))
      } finally {
        await handle.close()
      }
      /** @type {LockRelease} */
      const release = async () => {
        const holder = await readHolder(path)
        if (holder?.token !== token) return
        await unlink(path).catch(() => {})
      }
      release.stillHeld = async () => (await readHolder(path))?.token === token
      return release
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'EEXIST') throw error
    }

    const judged = await judge(path, staleMs)
    if (judged === null) continue
    if (judged.stale) {
      await takeOver(path, judged, staleMs)
      continue
    }
    if (Date.now() >= deadline) {
      const holder = await readHolder(path)
      throw new LockTimeoutError(
        `Another WarpCad MCP server${holder ? ` (process ${holder.pid})` : ''} is writing ${basename(file)}, ` +
          `and it did not finish within ${Math.round(timeoutMs / 1000)} s. Nothing was written; try again.`
      )
    }
    await new Promise((resolve) => setTimeout(resolve, retryMs))
  }
}
