// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Refuse a heavy run that skips the slot in an agent lane (`scripts/agents/slot.mjs`). Main checkouts,
// CI and contributors with no `.agents` folder are never refused.

/**
 * Why this Playwright launch must not go ahead, if it must not.
 * @param {{ workspace: import('./workspace.mjs').Workspace|null, env: Record<string, string|undefined>, argv: string[] }} input
 * @returns {string|null} null when the run is fine: not a lane, holding the slot, a Playwright worker, or `--list`
 */
export function slotProblem({ workspace, env, argv }) {
  if (!workspace?.lane || env.WARPCAD_SLOT || env.TEST_WORKER_INDEX !== undefined || argv.includes('--list')) return null
  return `lane ${workspace.lane}: Playwright must hold the heavy-work slot. Use an npm script, e.g. ` +
    '`npm run test:e2e:headless -- e2e/x.e2e.js`, not `npx playwright test`.'
}
