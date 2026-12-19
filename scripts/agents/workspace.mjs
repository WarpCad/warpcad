// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Find the agents workspace: the `.agents` folder that sits beside the main checkouts, and where this
// repository stands in it. Layout:
//   <root>/warpcad                      a main checkout (lane null)
//   <root>/.agents/a1/warpcad           a lane clone (lane 'a1')
// With no `.agents` folder, or with CI set, there is no workspace and every caller does what it did before.

import { realpathSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * @typedef {{ agentsDir: string, root: string, lane: string|null, repo: string }} Workspace
 */

/**
 * Locate the agents workspace for a repository.
 * @param {string} [repoDir] repository folder, default this repository
 * @param {Record<string, string|undefined>} [env] default process.env
 * @returns {Workspace|null} null when CI is set or no `.agents` folder exists
 */
export function findWorkspace(repoDir = fileURLToPath(new URL('../..', import.meta.url)), env = process.env) {
  if (env.CI) return null
  let real
  try {
    real = realpathSync(repoDir)
  } catch {
    return null
  }
  const repo = basename(real)
  const parent = dirname(real)
  const laneName = basename(parent)
  const inLane = /^a\d+$/.test(laneName) && basename(dirname(parent)) === '.agents'
  const root = inLane ? dirname(dirname(parent)) : parent
  const agentsDir = join(root, '.agents')
  if (!statSync(agentsDir, { throwIfNoEntry: false })?.isDirectory()) return null
  return { agentsDir, root, lane: inLane ? laneName : null, repo }
}
