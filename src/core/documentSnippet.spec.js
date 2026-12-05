// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The project's `snippet` field (`TODO/io-045`): which GitLab snippet this project is saved as —
 * `{ id, public, updatedAt, owner }` — beside the `gist` field and following its rules
 * (`documentGist.spec.js`):
 *
 * 1. **The command layer.** `setSnippet(value | null, { origin })`: origin required, validated, a
 *    version bump, never an undo step.
 * 2. **The file.** `merge.snippet: [value | null, stamp]` in the merge section, never under
 *    `merge.registers`, so an older build ignores it instead of refusing the file.
 * 3. **Merge.** Last writer wins, both orders.
 * 4. **Hostile input.** A malformed `merge.snippet` refuses the file by name.
 * 5. **A copy is not the owner.** `withProjectId` drops it, as it drops `merge.gist`.
 * 6. **GitLab may not say who you are** (`validateSnippetToken` answers `username: null`), and a
 *    write may not say when (`updatedAt: null`): both are allowed as `null`.
 */
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { diffStates } from './merge/merge.js'
import { readMergeSection } from './merge/validate.js'
import { parseNdjson, serializeNdjson } from './ndjson.js'
import { ProjectFormatError, parseProject, serializeProject } from './project.js'
import { withProjectId, withoutGist } from './shareCopy.js'
import { normalizeSnippetField, sameSnippetField } from './snippetField.js'

const local = { origin: 'local' }
const SNIPPET_ORIGIN = { origin: 'snippet' }

const S1 = Object.freeze({ id: '4100001', public: false, updatedAt: '2026-12-05T10:00:01.000Z', owner: 'warpcad-tester' })
const S2 = Object.freeze({ id: '4100002', public: true, updatedAt: null, owner: null })
const G1 = Object.freeze({ id: 'aa11bb22cc33dd44ee55ff6677889900', public: false, lastRevision: 'a'.repeat(40), owner: 'octocat' })

/** @param {any} document */
function placeCube(document) {
  const id = document.nextId('cuboid')
  document.append({ id, op: 'primitive.cuboid', name: document.nextName('Cube'), params: { size: [20, 20, 20], center: [0, 0, 10] } }, local)
  return id
}

/** @param {string} text @param {Parameters<typeof createDocument>[0]} [options] */
function open(text, options = {}) {
  const parsed = parseProject(text)
  const document = createDocument(options)
  document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
  return document
}

/** @param {string} text */
const stateLineOf = (text) => JSON.parse(/** @type {string} */ (text.trimEnd().split('\n').at(-1)))

describe('normalizeSnippetField', () => {
  it('keeps exactly the four fields, and allows an unknown owner and update time', () => {
    expect(normalizeSnippetField({ ...S1, extra: 'dropped' })).toEqual(S1)
    expect(normalizeSnippetField(S2)).toEqual(S2)
  })

  it('refuses a bad id, visibility, time or owner, never quoting the value', () => {
    for (const bad of [
      { ...S1, id: '0' },
      { ...S1, id: '12/../3' },
      { ...S1, id: 4100001 },
      { ...S1, public: 'yes' },
      { ...S1, updatedAt: 12 },
      { ...S1, updatedAt: 'x'.repeat(80) },
      { ...S1, owner: 'has space' },
      { ...S1, owner: '<script>' },
      null,
      [],
    ]) {
      expect(() => normalizeSnippetField(bad)).toThrow()
    }
    try {
      normalizeSnippetField({ ...S1, owner: 'SECRET-VALUE with space' })
    } catch (error) {
      expect(String(error)).not.toContain('SECRET-VALUE')
    }
  })

  it('compares field by field', () => {
    expect(sameSnippetField(S1, { ...S1 })).toBe(true)
    expect(sameSnippetField(S1, { ...S1, updatedAt: null })).toBe(false)
    expect(sameSnippetField(null, null)).toBe(true)
    expect(sameSnippetField(S1, null)).toBe(false)
  })
})

describe('the snippet field through the command layer', () => {
  it('starts empty; setSnippet needs an origin; sets, clears and bumps the version once per change', () => {
    const document = createDocument()
    placeCube(document)
    expect(document.snippet()).toBeNull()
    expect(() => document.setSnippet(S1, /** @type {any} */ ({}))).toThrow(/origin/)
    expect(document.snippet()).toBeNull()
    const version = document.version
    document.setSnippet(S1, SNIPPET_ORIGIN)
    expect(document.snippet()).toEqual(S1)
    expect(document.version).toBe(version + 1)
    document.setSnippet({ ...S1 }, SNIPPET_ORIGIN)
    expect(document.version).toBe(version + 1)
    document.setSnippet(null, SNIPPET_ORIGIN)
    expect(document.snippet()).toBeNull()
    expect(document.version).toBe(version + 2)
  })

  it('hands out a copy, and is not an undo step', () => {
    const document = createDocument()
    placeCube(document)
    document.setSnippet(S1, SNIPPET_ORIGIN)
    const copy = /** @type {any} */ (document.snippet())
    copy.id = '999'
    expect(document.snippet()).toEqual(S1)
    document.undo()
    expect(document.snippet()).toEqual(S1)
  })

  it('sits beside the gist field without touching it', () => {
    const document = createDocument()
    placeCube(document)
    document.setGist(G1, { origin: 'gist' })
    document.setSnippet(S1, SNIPPET_ORIGIN)
    expect(document.gist()).toEqual(G1)
    expect(document.snippet()).toEqual(S1)
  })
})

describe('the snippet field in the file', () => {
  it('rides in merge.snippet with its stamp, never in merge.registers, and round-trips byte-identically', () => {
    const document = createDocument()
    placeCube(document)
    const before = serializeProject(document)
    document.setSnippet(S1, SNIPPET_ORIGIN)
    const text = serializeProject(document)
    const merge = stateLineOf(text).merge
    expect(merge.snippet[0]).toEqual(S1)
    expect(merge.registers?.snippet).toBeUndefined()
    // Record lines are unchanged: only the state line carries it.
    expect(text.trimEnd().split('\n').slice(0, -1)).toEqual(before.trimEnd().split('\n').slice(0, -1))
    const reopened = open(text)
    expect(reopened.snippet()).toEqual(S1)
    expect(serializeProject(reopened)).toBe(text)
  })

  it('a document that never touched it writes no trace of it', () => {
    const document = createDocument()
    placeCube(document)
    expect(serializeProject(document)).not.toContain('snippet')
  })

  it('an older build ignores it: a section key a reader does not know is skipped, a register it does not know refuses', () => {
    expect(() => readMergeSection({ snippet: [S1, [1, 'aaaaaa']], somethingNewer: 1 }, new Set())).not.toThrow()
    expect(() => readMergeSection({ registers: { snippet: [1, 'aaaaaa'] } }, new Set())).toThrow(/not a register/)
  })

  it('a malformed merge.snippet refuses the file by name', () => {
    const document = createDocument()
    placeCube(document)
    document.setSnippet(S1, SNIPPET_ORIGIN)
    const records = parseNdjson(serializeProject(document)).records
    const state = /** @type {any} */ (records.at(-1))
    for (const bad of [{ ...S1, id: '../1' }, 'text', [S1]]) {
      const broken = [...records.slice(0, -1), { ...state, merge: { ...state.merge, snippet: Array.isArray(bad) ? bad : [bad, state.merge.snippet[1]] } }]
      expect(() => parseProject(serializeNdjson(broken))).toThrow(ProjectFormatError)
      expect(() => parseProject(serializeNdjson(broken))).toThrow(/snippet/)
    }
  })
})

describe('the snippet field merges last-writer-wins', () => {
  function twoCopies() {
    const a = createDocument({ replica: 'aaaaaa' })
    placeCube(a)
    const b = open(serializeProject(a), { replica: 'bbbbbb' })
    return { a, b }
  }

  it('a later set wins in both orders; a later clear beats an older set', () => {
    const { a, b } = twoCopies()
    b.setSnippet(S1, SNIPPET_ORIGIN)
    a.mergeFrom(open(serializeProject(b)).mergeState(), { origin: 'merge' })
    expect(a.snippet()).toEqual(S1)
    a.setSnippet({ ...S1, updatedAt: '2026-12-05T10:00:09.000Z' }, SNIPPET_ORIGIN)
    b.mergeFrom(open(serializeProject(a)).mergeState(), { origin: 'merge' })
    expect(b.snippet()?.updatedAt).toBe('2026-12-05T10:00:09.000Z')
    const stale = b.mergeState()
    a.setSnippet(null, SNIPPET_ORIGIN)
    a.mergeFrom(stale, { origin: 'merge' })
    expect(a.snippet()).toBeNull()
  })

  it('a merge reports the snippet register as changed', () => {
    const { a, b } = twoCopies()
    a.setSnippet(S1, SNIPPET_ORIGIN)
    const before = b.mergeState()
    b.mergeFrom(a.mergeState(), { origin: 'merge' })
    expect(diffStates(before, b.mergeState()).registers).toContain('snippet')
  })
})

describe('a copy never inherits the snippet', () => {
  it('withoutGist and withProjectId drop merge.snippet with merge.gist', () => {
    const document = createDocument({ mintProjectId: () => 'senderproject0001' })
    placeCube(document)
    document.setGist(G1, { origin: 'gist' })
    document.setSnippet(S1, SNIPPET_ORIGIN)
    const records = parseNdjson(serializeProject(document)).records
    const snapshot = JSON.parse(JSON.stringify(records))
    expect(JSON.stringify(withoutGist(records))).not.toContain('"snippet"')
    const copy = withProjectId(records, 'mycopy0000000001')
    expect(open(serializeNdjson(copy)).snippet()).toBeNull()
    expect(open(serializeNdjson(copy)).gist()).toBeNull()
    expect(records).toEqual(snapshot)
    expect(open(serializeNdjson(records)).snippet()).toEqual(S1)
  })
})
