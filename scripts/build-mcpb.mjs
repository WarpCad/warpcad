// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Packs the Claude Desktop extension (`mcp/desktop-extension/`) into `dist/warpcad.mcpb`.
// Stages only the manifest and the two server files (no spec, no node_modules: the forwarder
// has no dependencies), then runs the official packer. Usage: `npm run mcpb:build`.
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '..')
const source = join(root, 'mcp', 'desktop-extension')
const out = join(root, 'dist', 'warpcad.mcpb')
const stage = mkdtempSync(join(tmpdir(), 'warpcad-mcpb-'))

try {
  mkdirSync(join(stage, 'server'))
  cpSync(join(source, 'manifest.json'), join(stage, 'manifest.json'))
  for (const file of ['index.js', 'forwarder.js']) {
    cpSync(join(source, 'server', file), join(stage, 'server', file))
  }
  mkdirSync(join(root, 'dist'), { recursive: true })
  const run = spawnSync('npx', ['--yes', '@anthropic-ai/mcpb', 'pack', stage, out], { stdio: 'inherit' })
  process.exitCode = run.status ?? 1
} finally {
  rmSync(stage, { recursive: true, force: true })
}
