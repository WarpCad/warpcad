// SPDX-License-Identifier: AGPL-3.0-or-later
//
// TODO/FIND-ui-172: which bodies are a Subtract result, and how the note reads.
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { consumesOf } from './booleanConsumes.js'
import { subtractBehind, thinSkinText } from './thinSkin.js'

const local = { origin: /** @type {const} */ ('local') }

function cutDocument() {
  const document = createDocument()
  document.append({ id: 'base', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40] } }, local)
  document.append({ id: 'tool', op: 'primitive.cuboid', name: 'Cube 2', params: { size: [40, 40, 40], center: [20, 0.2, 0] } }, local)
  document.append(
    {
      id: 'cut',
      op: 'boolean.subtract',
      name: 'Subtract 1',
      target: 'base',
      operands: ['tool'],
      consumes: consumesOf(document, 'boolean.subtract', [
        { ref: 'base', terminal: 'base' },
        { ref: 'tool', terminal: 'tool' },
      ]),
    },
    local,
  )
  return document
}

describe('subtractBehind', () => {
  it('names the result and the operands, base first', () => {
    expect(subtractBehind(cutDocument(), 'cut')).toEqual({ resultId: 'cut', operands: [{ id: 'base' }, { id: 'tool' }] })
  })

  it('still names them after the result is moved', () => {
    const document = cutDocument()
    document.append({ id: 'moved', op: 'transform.translate', target: 'cut', supersedes: 'cut', params: { vector: [5, 0, 0] } }, local)
    expect(subtractBehind(document, 'cut')?.resultId).toBe('cut')
  })

  it('is null once a later step reshapes the result', () => {
    const document = cutDocument()
    document.append({ id: 'bigger', op: 'modify.enlarge', target: 'cut', supersedes: 'cut', params: { deltaMm: [1, 1, 1] } }, local)
    expect(subtractBehind(document, 'cut')).toBeNull()
  })

  it('is null for a body no Subtract made', () => {
    const document = createDocument()
    document.append({ id: 'base', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40] } }, local)
    expect(subtractBehind(document, 'base')).toBeNull()
    expect(subtractBehind(document, 'missing')).toBeNull()
  })
})

describe('thinSkinText', () => {
  it.each([
    [0.2, 'This cut leaves a skin 0.2 mm thick.'],
    [0.010000000000001563, 'This cut leaves a skin 0.01 mm thick.'],
    [0.3999999999999986, 'This cut leaves a skin 0.4 mm thick.'],
    [0.247, 'This cut leaves a skin 0.25 mm thick.'],
  ])('words %s', (mm, text) => {
    expect(thinSkinText(mm)).toBe(text)
  })
})
