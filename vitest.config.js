// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { findWorkspace } from './scripts/agents/workspace.mjs'

// In an agent lane without the heavy-work slot, a few named specs may run beside another lane's e2e,
// so keep them to a few workers. The full suite (`npm run test:unit`) holds the slot and uses them all.
const BESIDE_OTHERS = Boolean(findWorkspace()?.lane) && !process.env.WARPCAD_SLOT

// Default environment is plain Node: most of the current test suite lives in
// src/core/ (framework-free per CLAUDE.md) and never touches a DOM. A component
// test that needs one opts in per-file with `// @vitest-environment jsdom`.
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'node',
    ...(BESIDE_OTHERS ? { maxWorkers: 3 } : {}),
    // 'agent' prints failures only (no per-file/per-test lines) to keep token use low.
    // The second reporter writes .test-progress/vitest.json for the progress/ETA mod.
    // A CLI --reporter flag REPLACES this list, dropping the progress reporter. For the full
    // human view keep it: --reporter=default --reporter=./scripts/test-progress/vitest.mjs
    reporter: ['agent', './scripts/test-progress/vitest.mjs'],
    // build/ holds static-markup checks (e.g. the index.html first-paint guard,
    // TODO/build-002) that aren't part of src/ but still need to run as real tests.
    include: ['src/**/*.spec.js', 'build/**/*.spec.js', 'scripts/**/*.spec.js', 'mcp/**/*.spec.js', 'bench/**/*.spec.js'],
    // mcp/ has its own package.json (`docs/decisions/ai-partner.md` decision 3); its
    // node_modules is never a test root.
    exclude: ['**/node_modules/**'],
    // No spec files exist yet at scaffold time (core-001/core-002 add the
    // first ones) — without this, Vitest exits non-zero on an empty suite.
    passWithNoTests: true,
  },
})
