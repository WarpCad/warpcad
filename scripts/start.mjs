#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `npm start` (`TODO/ai-058`): WarpCad on this computer, ready for a local agent, with no flags.
 *
 * 1. Installs `mcp/`'s dependencies when they are missing or older than `mcp/package-lock.json`
 *    (the SDK lives in its own package; the Pages build and CI never need it, so this is not a
 *    root `postinstall`).
 * 2. Builds with the live bridge (`VITE_LIVE_BRIDGE=1`), which leaves the marker `mcp/livePreview.js`
 *    looks for. A default `npm run build` still carries no bridge.
 * 3. Serves it on port 5183, the same port `npm run dev` uses, so one `claude mcp add` line works
 *    for both and never goes stale.
 *
 * It does not touch the MCP client's configuration: the app's **Connect an agent** card offers the
 * registration line to copy.
 *
 * @module scripts/start
 */

import { spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { claudeMcpAddLine } from '../src/ai/mcpPrompts.js'

/** The port `npm start` and `npm run dev` share (`vite.config.js`). */
export const START_PORT = 5183
/** The address the app and the MCP endpoint answer on. */
export const START_URL = `http://127.0.0.1:${START_PORT}`

/**
 * Whether `mcp/`'s dependencies need installing.
 *
 * @param {{ exists: (path: string) => boolean, mtimeMs: (path: string) => number }} fs
 * @param {string} mcpDir
 * @returns {boolean}
 */
export function mcpInstallNeeded(fs, mcpDir) {
  const modules = resolve(mcpDir, 'node_modules')
  if (!fs.exists(modules)) return true
  const lock = resolve(mcpDir, 'package-lock.json')
  return fs.exists(lock) && fs.mtimeMs(lock) > fs.mtimeMs(modules)
}

/**
 * The commands `npm start` runs, in order.
 *
 * @param {{ installNeeded: boolean }} options
 * @returns {{ label: string, command: string, args: string[], env?: Record<string, string> }[]}
 */
export function startSteps({ installNeeded }) {
  return [
    ...(installNeeded ? [{ label: 'Installing the MCP server’s dependencies', command: 'npm', args: ['--prefix', 'mcp', 'ci'] }] : []),
    { label: 'Building WarpCad with the live bridge', command: 'npx', args: ['vite', 'build'], env: { VITE_LIVE_BRIDGE: '1' } },
  ]
}

/** The arguments for the final, long-running preview server. */
export const SERVE_ARGS = ['vite', 'preview', '--port', String(START_PORT), '--strictPort', '--host', '127.0.0.1']

/**
 * What to say when the preview server could not take the port.
 *
 * @returns {string}
 */
export function busyPortMessage() {
  return (
    `Port ${START_PORT} is already in use. Most likely \`npm run dev\` (or an earlier \`npm start\`) is still running ` +
    'in another terminal: stop it with Ctrl+C there, then run `npm start` again. Both use this port on purpose, so one ' +
    'Claude Code registration works for either.'
  )
}

/**
 * The text printed once the server is about to listen.
 *
 * @returns {string}
 */
export function banner() {
  return [
    '',
    `WarpCad is starting at ${START_URL}  — open it in any browser on this computer.`,
    'The Assistant shows a "Connect an agent" card; follow it to give Claude Code access.',
    `One-time Claude Code setup (the card copies this for you): ${claudeMcpAddLine(`${START_URL}/mcp`)}`,
    '',
  ].join('\n')
}

/**
 * @param {{ run?: typeof spawnSync, write?: (text: string) => void, root?: string }} [deps]
 * @returns {number} the exit status
 */
export function main({ run = spawnSync, write = (text) => process.stdout.write(text), root = resolve(dirname(fileURLToPath(import.meta.url)), '..') } = {}) {
  const installNeeded = mcpInstallNeeded({ exists: existsSync, mtimeMs: (path) => statSync(path).mtimeMs }, resolve(root, 'mcp'))
  for (const step of startSteps({ installNeeded })) {
    write(`${step.label}…\n`)
    const result = run(step.command, step.args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...step.env } })
    if (result.status !== 0) {
      write(`${step.label} failed (exit ${result.status ?? 'none'}).\n`)
      return result.status || 1
    }
  }
  write(banner())
  // The preview server's own error for a taken port is a bare Vite line; capture stderr to name the cause.
  const served = run('npx', SERVE_ARGS, { cwd: root, stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8' })
  const stderr = String(served.stderr ?? '')
  if (stderr) process.stderr.write(stderr)
  if (served.status !== 0 && /already in use|EADDRINUSE/i.test(stderr)) write(`\n${busyPortMessage()}\n`)
  return served.status ?? 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main())
