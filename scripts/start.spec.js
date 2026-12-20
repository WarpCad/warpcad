// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { START_PORT, SERVE_ARGS, banner, busyPortMessage, main, mcpInstallNeeded, startSteps } from './start.mjs'

/** @param {Record<string, number>} files path suffix → mtime */
const fsOf = (files) => ({
  exists: (path) => Object.keys(files).some((key) => path.endsWith(key)),
  mtimeMs: (path) => files[Object.keys(files).find((key) => path.endsWith(key))],
})

describe('npm start (TODO/ai-058)', () => {
  it('installs mcp/ dependencies when node_modules is missing', () => {
    expect(mcpInstallNeeded(fsOf({ 'package-lock.json': 1 }), '/r/mcp')).toBe(true)
  })

  it('installs when the lockfile is newer than node_modules', () => {
    expect(mcpInstallNeeded(fsOf({ node_modules: 1, 'package-lock.json': 2 }), '/r/mcp')).toBe(true)
  })

  it('skips the install when node_modules is current', () => {
    expect(mcpInstallNeeded(fsOf({ node_modules: 5, 'package-lock.json': 2 }), '/r/mcp')).toBe(false)
  })

  it('builds with the live bridge flag, after the install only when needed', () => {
    const steps = startSteps({ installNeeded: true })
    expect(steps.map((s) => s.args.join(' '))).toEqual(['--prefix mcp ci', 'vite build'])
    expect(steps[1].env).toEqual({ VITE_LIVE_BRIDGE: '1' })
    expect(startSteps({ installNeeded: false })).toHaveLength(1)
  })

  it('serves on 5183 with --strictPort on the IPv4 loopback', () => {
    expect(START_PORT).toBe(5183)
    expect(SERVE_ARGS).toEqual(['vite', 'preview', '--port', '5183', '--strictPort', '--host', '127.0.0.1'])
  })

  it('prints the URL and the claude mcp add line for the same port', () => {
    expect(banner()).toContain('http://127.0.0.1:5183')
    expect(banner()).toContain('claude mcp add --scope user --transport http warpcad http://127.0.0.1:5183/mcp')
  })

  it('turns a taken port into a message naming npm run dev', () => {
    const out = []
    const calls = []
    const run = (command, args) => {
      calls.push([command, ...args].join(' '))
      return args[0] === 'vite' && args[1] === 'preview'
        ? { status: 1, stderr: 'Error: Port 5183 is already in use' }
        : { status: 0 }
    }
    const status = main({ run, write: (t) => out.push(t), root: '/nonexistent-root' })
    expect(status).toBe(1)
    expect(out.join('')).toContain(busyPortMessage())
    expect(calls[0]).toBe('npm --prefix mcp ci')
    expect(busyPortMessage()).toContain('npm run dev')
  })

  it('stops with the failing step’s status when the build fails', () => {
    const out = []
    const run = (command, args) => ({ status: args[0] === 'vite' ? 3 : 0 })
    expect(main({ run, write: (t) => out.push(t), root: '/nonexistent-root' })).toBe(3)
    expect(out.join('')).toContain('failed (exit 3)')
  })
})
