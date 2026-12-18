// SPDX-License-Identifier: AGPL-3.0-or-later
//
// TODO/build-045: the Claude Desktop extension is written with `createZip`, with no packer package. The
// archive holds exactly the manifest and the two server files, manifest at the root, as `mcpb pack` wrote it.
import { existsSync, readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readZip } from '../src/core/zip.js'
import { buildMcpb, EXTENSION_FILES } from './build-mcpb.mjs'

const source = resolve(import.meta.dirname, '..', 'mcp', 'desktop-extension')
/** @type {string[]} */
const dirs = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
/** @returns {string} */
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'mcpb-spec-'))
  dirs.push(dir)
  return dir
}

describe('buildMcpb', () => {
  it('holds exactly manifest.json, server/index.js and server/forwarder.js, byte for byte', () => {
    const files = readZip(buildMcpb(source))
    expect(files.map((f) => f.name)).toEqual(['manifest.json', 'server/index.js', 'server/forwarder.js'])
    expect(EXTENSION_FILES).toEqual(['manifest.json', 'server/index.js', 'server/forwarder.js'])
    for (const file of files) expect(Buffer.from(file.bytes).equals(readFileSync(join(source, file.name)))).toBe(true)
  })
  it('leaves a spec, a node_modules folder and any stray file out', () => {
    const dir = scratch()
    mkdirSync(join(dir, 'server'))
    mkdirSync(join(dir, 'node_modules'))
    for (const name of [...EXTENSION_FILES, 'server/forwarder.spec.js', 'node_modules/x.js', 'notes.md']) writeFileSync(join(dir, name), '{"name":"t","version":"1.0.0"}')
    expect(readZip(buildMcpb(dir)).map((f) => f.name)).toEqual(EXTENSION_FILES)
  })
  it('refuses a manifest without a name and version, and a missing file', () => {
    const dir = scratch()
    mkdirSync(join(dir, 'server'))
    writeFileSync(join(dir, 'manifest.json'), '{}')
    writeFileSync(join(dir, 'server/index.js'), '')
    writeFileSync(join(dir, 'server/forwarder.js'), '')
    expect(() => buildMcpb(dir)).toThrow(/name and a version/)
    writeFileSync(join(dir, 'manifest.json'), '{"name":"t","version":"1.0.0"}')
    expect(existsSync(join(dir, 'server/index.js'))).toBe(true)
    rmSync(join(dir, 'server/forwarder.js'))
    expect(() => buildMcpb(dir)).toThrow(/forwarder/)
  })
  it('is the same bytes every time', () => {
    expect(Buffer.from(buildMcpb(source)).equals(Buffer.from(buildMcpb(source)))).toBe(true)
  })
})
