// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Packs the Claude Desktop extension (`mcp/desktop-extension/`) into `dist/warpcad.mcpb`.
// An `.mcpb` is a zip with `manifest.json` at its root, so this writes it with `createZip` (`src/core/zip.js`)
// and downloads nothing: the official packer (`@anthropic-ai/mcpb`) used to run here through an unpinned
// `npx --yes`, on the Mac that signs the native app (`TODO/build-045`). Only the manifest and the two server
// files go in (no spec, no node_modules: the forwarder has no dependencies). Usage: `npm run mcpb:build`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createZip } from '../src/core/zip.js'

/** The archive's entries, in order. The manifest comes first, as `mcpb pack` wrote it. */
export const EXTENSION_FILES = ['manifest.json', 'server/index.js', 'server/forwarder.js']

/**
 * The extension archive for the folder `source`.
 *
 * @param {string} source The extension folder (`mcp/desktop-extension`).
 * @returns {Uint8Array} The `.mcpb` bytes. The same folder gives the same bytes.
 */
export function buildMcpb(source) {
  const files = EXTENSION_FILES.map((name) => {
    try {
      return { name, bytes: new Uint8Array(readFileSync(join(source, name))) }
    } catch {
      throw new Error(`build-mcpb: ${name} is missing from ${source}`)
    }
  })
  const manifest = JSON.parse(new TextDecoder().decode(files[0].bytes))
  if (typeof manifest?.name !== 'string' || typeof manifest?.version !== 'string') {
    throw new Error('build-mcpb: manifest.json needs a name and a version')
  }
  return createZip(files)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(import.meta.dirname, '..')
  const out = join(root, 'dist', 'warpcad.mcpb')
  mkdirSync(join(root, 'dist'), { recursive: true })
  const bytes = buildMcpb(join(root, 'mcp', 'desktop-extension'))
  writeFileSync(out, bytes)
  console.log(`Wrote ${out} (${bytes.length} bytes, ${EXTENSION_FILES.length} files)`)
}
