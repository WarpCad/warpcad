// SPDX-License-Identifier: AGPL-3.0-or-later

/** Options for `ncu` (npm-check-updates) in this repository. */
module.exports = {
  // Held at an exact version: 1.65 cancels intercepted file choosers in Firefox
  // (TROUBLESHOOTING.md, 2026-12-04). Check that is fixed before removing this.
  // TypeScript 7 no longer exports `lib/tsc`, which vue-tsc loads, so `npm run typecheck` crashes.
  // Remove this once vue-tsc accepts TypeScript 7.
  reject: ['@playwright/test', 'typescript'],
}
