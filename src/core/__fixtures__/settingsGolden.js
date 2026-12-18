// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/FIND-core-124`: the saves the document-settings table must keep **byte-identical**. Each
 * scenario builds a document deterministically (fixed replicas, a fixed project id) that sets
 * every document setting through the command layer, then returns what `serializeProject` writes
 * and the canonical form of its merge state. `documentSettings.spec.js` compares them with the
 * `settings-*-written.ndjson` files captured from the build before the table existed.
 *
 * To recapture after a **deliberate** file-format change (never to make a refactor pass):
 * `WARPCAD_CAPTURE_SETTINGS_GOLDEN=1 npx vitest run src/core/documentSettings.spec.js`.
 */

import { createDocument } from '../document.js'
import { canonicalJSON } from '../merge/state.js'
import { parseProject, serializeProject } from '../project.js'

const local = { origin: 'local' }
const mcp = { origin: 'mcp' }

const GIST = Object.freeze({ id: 'aa11bb22cc33dd44ee55ff6677889900', public: false, lastRevision: 'a'.repeat(40), owner: 'octocat' })
const SNIPPET = Object.freeze({ id: '4100001', public: false, updatedAt: '2026-12-05T10:00:01.000Z', owner: 'warpcad-tester' })
const EXTRAS = Object.freeze([{ kind: 'note', name: 'printing', text: 'PETG, 0.2 mm layers.' }])

/**
 * @param {string} replica
 * @param {string} [projectId]
 */
function fresh(replica, projectId = 'settings-golden') {
  return createDocument({ replica, mintProjectId: () => projectId })
}

/**
 * @param {string} text
 * @param {string} replica
 */
function open(text, replica) {
  const parsed = parseProject(text)
  const document = createDocument({ replica })
  document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
  return document
}

/**
 * @param {any} document
 * @param {number} x
 */
function placeCube(document, x) {
  const id = document.nextId('cuboid')
  document.append({ id, op: 'primitive.cuboid', name: document.nextName('Cube'), params: { size: [20, 20, 20], center: [x, 0, 10] } }, local)
  return id
}

/**
 * Every setting set, through the command layer, one transaction each.
 *
 * @param {any} document
 * @param {string} hideId
 */
function setEverything(document, hideId) {
  document.setStandingInstructions('Print on a 220 x 220 mm bed.', local)
  document.setBuildVolume({ widthMm: 180, depthMm: 180, heightMm: 180 }, local)
  document.setGist(GIST, local)
  document.setSnippet(SNIPPET, local)
  document.setDescription('A wall-mounted **fan duct**.', local)
  document.setAiRecordsPerTurn(250, local)
  document.setName('Fan duct', local)
  document.setGistExtras(EXTRAS, mcp)
  document.setViewHidden(hideId, { hidden: true }, local)
  document.recordPrompt({ text: 'Two cubes for a fan duct.' }, mcp)
}

/**
 * The golden scenarios, by name: each a saved file and its merge state's canonical JSON.
 *
 * @returns {Record<string, { file: string, state: string }>}
 */
export function buildSettingsGoldens() {
  /** @type {Record<string, { file: string, state: string }>} */
  const out = {}
  /** @param {string} name @param {any} document */
  const keep = (name, document) => {
    out[name] = { file: serializeProject(document), state: canonicalJSON(document.mergeState()) }
  }

  // 1. Every setting set on a fresh document.
  const a = fresh('aaaaaa')
  placeCube(a, 0)
  const hidden = placeCube(a, 40)
  setEverything(a, hidden)
  keep('every', a)
  const every = out.every.file

  // 2. The same file opened on another replica, saved unchanged, then one setting changed.
  const reopened = open(every, 'bbbbbb')
  keep('reopened', reopened)
  reopened.setName('Fan duct, v2', local)
  keep('reopened-renamed', reopened)

  // 3. Every setting cleared back to its default (a clear is a write, so it keeps a stamp).
  const cleared = open(every, 'cccccc')
  cleared.setStandingInstructions('', local)
  cleared.setBuildVolume({ widthMm: 220, depthMm: 220, heightMm: 250 }, local)
  cleared.setGist(null, local)
  cleared.setSnippet(null, local)
  cleared.setDescription('', local)
  cleared.setAiRecordsPerTurn(1000, local)
  cleared.setName('', local)
  cleared.setGistExtras([], mcp)
  cleared.setViewHidden(hidden, { hidden: false }, local)
  keep('cleared', cleared)

  // 4. Two copies, each changing different settings, merged both ways.
  const left = open(every, 'dddddd')
  const right = open(every, 'eeeeee')
  left.setStandingInstructions('Left: brim on.', local)
  left.setSnippet(null, local)
  left.setAiRecordsPerTurn(400, local)
  right.setDescription('Right: description.', local)
  right.setName('Right name', local)
  right.setBuildVolume({ widthMm: 300, depthMm: 300, heightMm: 300 }, local)
  right.setGist(null, local)
  right.setGistExtras([], mcp)
  const leftState = left.mergeState()
  left.mergeFrom(right.mergeState(), { origin: 'merge' })
  keep('merged-left', left)
  right.mergeFrom(leftState, { origin: 'merge' })
  keep('merged-right', right)

  // 5. A legacy file (no merge section) with the two state-line settings: derived, not stamped.
  const legacy =
    '{"id":"cuboid-legacy-1","op":"primitive.cuboid","name":"Cube 1","params":{"size":[20,20,20],"center":[0,0,10]}}\n' +
    '{"warpcad":"project-state","version":1,"standingInstructions":"Legacy words.","buildVolume":{"widthMm":250,"depthMm":210,"heightMm":200}}\n'
  const opened = open(legacy, 'ffffff')
  keep('legacy', opened)
  opened.setDescription('Now described.', local)
  keep('legacy-described', opened)

  return out
}
