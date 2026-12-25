// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — a hand-built body and verdict; the component is typechecked.
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ParamFields from './ParamFields.vue'

enableAutoUnmount(afterEach)

const verdict = vi.hoisted(() => ({ blockedBy: '' }))
vi.mock('../../composables/useParamCommands.js', () => ({
  useParamCommands: () => ({ canEdit: () => ({ editable: false, blockedBy: verdict.blockedBy }) }),
}))

/**
 * The note on a shape with no parameters of its own (`TODO/FIND-ui-219`). The shapes it was built from are not in
 * the object list, so the note has to name the way that works: their rows in History, and **Edit**.
 */
describe('ParamFields — the note on a shape with no parameters', () => {
  beforeEach(() => setActivePinia(createPinia()))

  function note(blockedBy, body = {}) {
    verdict.blockedBy = blockedBy
    const wrapper = mount(ParamFields, { props: { body: { id: 'b', op: blockedBy, name: 'B 1', params: [], ...body } } })
    return wrapper.get('[data-testid="inspector-params-note"]').text().replace(/\s+/g, ' ')
  }

  it.each([
    ['boolean.union', 'a', 'Union'],
    ['boolean.subtract', 'a', 'Subtract'],
    ['boolean.intersect', 'an', 'Intersect'],
    // Its raw op id was what printed here: "a transform.mirror of other shapes".
    ['transform.mirror', 'a', 'Mirror'],
  ])('%s: says the shapes are in History, where Edit changes them', (op, article, label) => {
    expect(note(op)).toBe(
      `This shape is ${article} ${label} of other shapes, so it has no parameters of its own. The shapes it was built from ` +
        'are in History: select a shape’s row there and press Edit to change it.',
    )
  })

  it('leaves the merged group’s note as it was', () => {
    expect(note('group.merge')).toBe(
      "This group merged other shapes' parts, so it has no parameters of its own. A built-in shape's options, " +
        "such as a Raspberry Pi's Model, are in that shape's row in History.",
    )
  })

  it('leaves the undescribed ready-made part’s note as it was', () => {
    expect(note('hardware.thing', { isRecipe: true })).toBe(
      "These are catalogue values for a ready-made part whose options aren't described yet, so they can't be " +
        'changed here. Move, rotate and delete all work as usual.',
    )
  })
})
