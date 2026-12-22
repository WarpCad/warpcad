// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { DOMWrapper, enableAutoUnmount, mount } from '@vue/test-utils'

// The popover is `<Teleport to="body">`d (see the component's own CSS
// comment), so it is inserted into the *real* `document.body` regardless of
// whether the host component itself is attached to the document. Without an
// explicit unmount, a test that ends with a popover still open (the
// "commit button requires both fields" case below, deliberately, since it
// never clicks Commit or Cancel) would leave that teleported node behind for
// the next test's `document.body` query to collide with. `enableAutoUnmount`
// unmounts every wrapper after each test, which is what actually tears the
// teleported content down again.
enableAutoUnmount(afterEach)

import OperationsToolbar from './OperationsToolbar.vue'
import { useDocumentStore } from '../../stores/document.js'
import { useOverlapCheckStore } from '../../stores/overlapCheck.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useObjectListStore } from '../../stores/objectList.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { CROSSFADE_MS } from '../../composables/useTierCrossfade.js'
import { setEvaluationWorkerFactory } from '../../core/kernel/evaluationClient.js'
import { runEvaluationJob } from '../../core/kernel/evaluationJob.js'

// `TODO/ui-204`: jsdom's 1024px window is a pane the groups tier now takes. These specs drive the
// flat row, so each starts from a laptop-wide window; the tier describes set their own width.
beforeEach(() => {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1440)
})

/**
 * Fillet and Chamfer (`TODO/ui-027`) — the toolbar's first **exactly-1**-gated
 * pair, alongside the existing 2+-gated (Union/Subtract/Intersect/Group) and
 * exactly-2-gated (`ui-026`'s Snap/Align) buttons. This is the first
 * `OperationsToolbar.spec.js` in the project — no prior component-level spec
 * to extend, per the TODO's own Step 2 note that this file might not exist yet.
 *
 * These three cases are exactly `TODO/ui-027`'s own Testing section's Vitest
 * bullet: gating at 0/1/2+, the popover's commit button requiring both fields,
 * and the appended record's shape (`supersedes`, no `operands`/`consumes`). A
 * fourth covers the Proposed fix's "first user-visible kernel-error display"
 * claim at the unit level, ahead of the e2e case that exercises the same thing
 * against a real WebGL render.
 */
describe('OperationsToolbar — Fillet/Chamfer (TODO/ui-027)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /**
   * A 10x10x10mm cube centred at (0,0,5) — extent along every axis is 10mm,
   * so a radius under 10 is valid and a radius of 10+ is exactly the
   * `assertRadiusFits`/`requireRadius` failure case `fillet.js` throws on.
   *
   * @param {string} [id]
   */
  function placeCube(id = 'cube-1') {
    documentStore.append(
      {
        id,
        op: 'primitive.cuboid',
        name: 'Cube 1',
        params: { size: [10, 10, 10], center: [0, 0, 5] },
      },
      { origin: 'local' },
    )
  }

  /**
   * The popover is rendered via `<Teleport to="body">` (see the component's
   * own CSS comment on why), so it lands outside the mounted component's own
   * subtree — `wrapper.get`/`wrapper.find` only search within that subtree,
   * not the whole document. Everything popover-related is looked up through
   * `document.body` directly instead, wrapped so it still has the same
   * `trigger`/`setValue`/`attributes`/`text` API a `VueWrapper` node has.
   *
   * @returns {DOMWrapper<HTMLElement>}
   */
  function body() {
    return new DOMWrapper(document.body)
  }

  it('Fillet/Chamfer stay disabled at 0 selected and at 2+ selected, enabled at exactly 1', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    const wrapper = mount(OperationsToolbar)

    const fillet = wrapper.get('[data-testid="operation-fillet"]')
    const chamfer = wrapper.get('[data-testid="operation-chamfer"]')

    // 0 selected.
    expect(fillet.attributes('disabled')).toBeDefined()
    expect(chamfer.attributes('disabled')).toBeDefined()

    // Exactly 1 selected — enabled, unlike the 2+-gated boolean buttons.
    selection.select('cube-1')
    await wrapper.vm.$nextTick()
    expect(fillet.attributes('disabled')).toBeUndefined()
    expect(chamfer.attributes('disabled')).toBeUndefined()

    // 2 selected — disabled again, the same divergence Snap/Align's own gate has.
    selection.toggle('cube-2')
    await wrapper.vm.$nextTick()
    expect(fillet.attributes('disabled')).toBeDefined()
    expect(chamfer.attributes('disabled')).toBeDefined()
  })

  it('the Fillet and Chamfer popover is a BasePopover frame: a dialog, draggable, with its own click-catching backdrop (TODO/ui-116)', async () => {
    placeCube()
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)

    await wrapper.get('[data-testid="operation-fillet"]').trigger('click')
    const popover = body().get('[data-testid="fillet-chamfer-popover"]')
    expect(popover.attributes('role')).toBe('dialog')
    expect(popover.attributes('data-popover-frame')).toBeDefined()
    expect(popover.find('[data-popover-grip]').exists()).toBe(true)
    expect(body().findAll('.ops__popover-backdrop, .popover__backdrop')).toHaveLength(1)

    await body().get('[data-testid="fillet-chamfer-popover-backdrop"]').trigger('click')
    expect(body().find('[data-testid="fillet-chamfer-popover"]').exists()).toBe(false)
  })

  it("the popover's own commit button stays disabled until both Face and Radius are filled", async () => {
    placeCube()
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)

    await wrapper.get('[data-testid="operation-fillet"]').trigger('click')
    const popover = body().get('[data-testid="fillet-chamfer-popover"]')
    expect(popover.attributes('data-op')).toBe('modify.filletRim')

    const commit = body().get('[data-testid="fillet-chamfer-commit"]')
    // Radius has no default (per the TODO's own Interaction model) — blank at open.
    expect(commit.attributes('disabled')).toBeDefined()

    await body().get('[data-testid="fillet-chamfer-face"]').setValue('z+')
    expect(commit.attributes('disabled')).toBeDefined() // face alone isn't enough

    await body().get('[data-testid="fillet-chamfer-radius"]').setValue(3)
    expect(commit.attributes('disabled')).toBeUndefined()
  })

  it('commit appends a record with `supersedes` set to the selected id, no `operands`/`consumes`, and reselects the same body', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-fillet"]').trigger('click')
    await body().get('[data-testid="fillet-chamfer-face"]').setValue('z+')
    await body().get('[data-testid="fillet-chamfer-radius"]').setValue(3)
    await body().get('[data-testid="fillet-chamfer-commit"]').trigger('click')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const [record, transaction] = appendSpy.mock.calls[0]
    expect(record.op).toBe('modify.filletRim')
    expect(record.target).toBe('cube-1')
    expect(record.supersedes).toBe('cube-1')
    expect(record.params).toEqual({ radius: 3, orientation: 'z+' })
    expect(record).not.toHaveProperty('operands')
    expect(record).not.toHaveProperty('consumes')
    expect(transaction).toEqual({ origin: 'local' })

    // supersedes, not consumes — still one body, and it stays selected (same
    // lineage-root id, per the module doc's Snap/Align precedent).
    expect(documentStore.bodies).toHaveLength(1)
    expect(selection.ids).toEqual(['cube-1'])
    expect(body().find('[data-testid="fillet-chamfer-popover"]').exists()).toBe(false)
  })

  it('a radius the kernel rejects (>= the solid\'s own extent) surfaces visibly in the popover, not only to the console', async () => {
    placeCube('cube-1') // 10mm extent on every axis
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)

    await wrapper.get('[data-testid="operation-fillet"]').trigger('click')
    await body().get('[data-testid="fillet-chamfer-face"]').setValue('z+')
    await body().get('[data-testid="fillet-chamfer-radius"]').setValue(20) // >= 10mm extent
    await body().get('[data-testid="fillet-chamfer-commit"]').trigger('click')

    const error = body().get('[data-testid="fillet-chamfer-error"]')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text().length).toBeGreaterThan(0)
    // The popover stays open on failure — nothing committed, nothing closed.
    expect(body().find('[data-testid="fillet-chamfer-popover"]').exists()).toBe(true)
    expect(documentStore.bodies).toHaveLength(1)
  })
})

/**
 * Angled Bisect (`TODO/ui-036`) — `core-021` shipped `modify.bisect`'s
 * `angleDeg`/`rotateAxis`/`rotateOffsetMm` params at the kernel level with no
 * control that could reach them; this task adds the three fields to the
 * existing Bisect popover (`ui-028`). No prior `OperationsToolbar.spec.js`
 * coverage exists for Bisect at all (only `e2e/resize-bisect-operation.e2e.js`
 * exercises it) — these two cases are the unit-level regression guard the
 * TODO's own Testing section asks for: the new fields thread through to the
 * right param names, and — the one this task calls out explicitly as a
 * regression risk — a falsy Angle must produce a record identical in *shape*
 * to the pre-existing straight-only commit, not silently grow an `angleDeg: 0`
 * key onto every ordinary Bisect from now on.
 */
describe('OperationsToolbar — angled Bisect (TODO/ui-036)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /** @param {string} [id] */
  function placeCube(id = 'cube-1') {
    documentStore.append(
      {
        id,
        op: 'primitive.cuboid',
        name: 'Cube 1',
        params: { size: [10, 10, 10], center: [0, 0, 5] },
      },
      { origin: 'local' },
    )
  }

  /** @returns {DOMWrapper<HTMLElement>} */
  function body() {
    return new DOMWrapper(document.body)
  }

  it('a falsy Angle commits a record shaped exactly like the pre-existing straight-only Bisect (no angleDeg/rotateAxis/rotateOffsetMm keys at all)', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-bisect"]').trigger('click')
    // Angle field defaults to 0 (falsy) on open — left untouched here.
    await body().get('[data-testid="resize-bisect-offset"]').setValue(3)
    await body().get('[data-testid="resize-commit"]').trigger('click')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const [record] = appendSpy.mock.calls[0]
    expect(record.op).toBe('modify.bisect')
    // The regression guard this task's own Testing section names: identical
    // shape to the pre-ui-036 commit, not just "angleDeg happens to be 0".
    expect(record.params).toEqual({ axis: 'x', offsetMm: 3 })
    expect(record.params).not.toHaveProperty('angleDeg')
    expect(record.params).not.toHaveProperty('rotateAxis')
    expect(record.params).not.toHaveProperty('rotateOffsetMm')
  })

  it('a real Angle and Rotate-axis commit into params.angleDeg/rotateAxis, with Rotate-offset omitted when left at its own (unset) default', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-bisect"]').trigger('click')
    await body().get('[data-testid="resize-bisect-axis"]').setValue('x')
    await body().get('[data-testid="resize-bisect-offset"]').setValue(0)
    await body().get('[data-testid="resize-bisect-angle"]').setValue(30)
    // Rotate-axis dropdown for cut axis 'x' defaults to the kernel's own
    // per-axis table ('y') — confirm the default rather than re-picking it,
    // proving the dropdown really does default itself rather than starting
    // blank/invalid.
    expect(
      /** @type {HTMLSelectElement} */ (
        body().get('[data-testid="resize-bisect-rotate-axis"]').element
      ).value,
    ).toBe('y')
    // Rotate-offset left untouched — per this task's own "no default,
    // mirrors the straight offset field's own convention" rule, an unset
    // Rotate-offset must not silently become a `0` in the record.
    await body().get('[data-testid="resize-commit"]').trigger('click')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const [record] = appendSpy.mock.calls[0]
    expect(record.params?.axis).toBe('x')
    expect(record.params?.offsetMm).toBe(0)
    expect(record.params?.angleDeg).toBe(30)
    expect(record.params?.rotateAxis).toBe('y')
    // Omitted, not defaulted to 0/null — the kernel's own doc comment defaults
    // an omitted rotateOffsetMm to the third axis's centre, not to zero.
    expect(record.params).not.toHaveProperty('rotateOffsetMm')
  })

  it('a typed Rotate-offset commits into params.rotateOffsetMm, including a literal 0 (which is not the same as leaving it blank)', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-bisect"]').trigger('click')
    await body().get('[data-testid="resize-bisect-offset"]').setValue(5)
    await body().get('[data-testid="resize-bisect-angle"]').setValue(-15)
    await body().get('[data-testid="resize-bisect-rotate-axis"]').setValue('z')
    await body().get('[data-testid="resize-bisect-rotate-offset"]').setValue(0)
    await body().get('[data-testid="resize-commit"]').trigger('click')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const [record] = appendSpy.mock.calls[0]
    expect(record.params).toEqual({
      axis: 'x',
      offsetMm: 5,
      angleDeg: -15,
      rotateAxis: 'z',
      rotateOffsetMm: 0,
    })
  })

  it('the Rotate-axis dropdown only offers the two axes perpendicular to the cut axis, re-defaulting when the cut axis changes', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)

    await wrapper.get('[data-testid="operation-bisect"]').trigger('click')
    const rotateAxisSelect = body().get('[data-testid="resize-bisect-rotate-axis"]')
    const selectEl = /** @type {HTMLSelectElement} */ (rotateAxisSelect.element)
    const optionsFor = () =>
      rotateAxisSelect
        .findAll('option')
        .map((option) => /** @type {HTMLOptionElement} */ (option.element).value)

    // Cut axis 'x' (the popover's own default on open) -> perpendicular pair
    // is y/z, defaulting to the kernel's own table entry for x ('y').
    expect(optionsFor().sort()).toEqual(['y', 'z'])
    expect(selectEl.value).toBe('y')

    // Switching the cut axis to 'z' changes the perpendicular pair to x/y and
    // re-defaults Rotate-axis to the kernel's own table entry for z ('x') —
    // not left stranded on the old axis's default.
    await body().get('[data-testid="resize-bisect-axis"]').setValue('z')
    expect(optionsFor().sort()).toEqual(['x', 'y'])
    expect(selectEl.value).toBe('x')
  })
})

/**
 * One **Align** button in place of Snap and Align (`TODO/ui-060`). The popover's own
 * contents are `AlignPopover.spec.js`'s; this block owns the button: its count gate
 * (1 **or** 2 — it absorbed the Inspector's single-body Align to origin), the toggle, and
 * the popover staying open across taps.
 */
describe('OperationsToolbar — the one Align button (TODO/ui-060)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /** @param {string} id */
  function placeCube(id) {
    documentStore.append(
      { id, op: 'primitive.cuboid', name: id, params: { size: [10, 10, 10], center: [Number(id.slice(-1)) * 30, 0, 5] } },
      { origin: 'local' },
    )
  }

  /** @returns {DOMWrapper<HTMLElement>} */
  function body() {
    return new DOMWrapper(document.body)
  }

  it('there is no Snap button, only one Align', () => {
    const wrapper = mount(OperationsToolbar)
    expect(wrapper.find('[data-testid="operation-snap"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="operation-align"]')).toHaveLength(1)
  })

  it('is enabled at exactly 1 and exactly 2 selected, and disabled with a hint at 0 and 3', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    placeCube('cube-3')
    const wrapper = mount(OperationsToolbar)
    const align = wrapper.get('[data-testid="operation-align"]')

    expect(align.attributes('disabled')).toBeDefined()
    expect(align.attributes('title')).toBe('Select 1 or 2 solids')

    selection.select('cube-1')
    await wrapper.vm.$nextTick()
    expect(align.attributes('disabled')).toBeUndefined()

    selection.toggle('cube-2')
    await wrapper.vm.$nextTick()
    expect(align.attributes('disabled')).toBeUndefined()

    selection.toggle('cube-3')
    await wrapper.vm.$nextTick()
    expect(align.attributes('disabled')).toBeDefined()
    expect(align.attributes('title')).toBe('Select 1 or 2 solids')
  })

  it('toggles the popover open and shut, and it stays open after a committing tap', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const align = wrapper.get('[data-testid="operation-align"]')

    await align.trigger('click')
    expect(body().find('[data-testid="align-popover"]').exists()).toBe(true)
    expect(align.attributes('aria-expanded')).toBe('true')

    const before = documentStore.raw.records.length
    await body().get('[data-testid="align-x-inside-minus"]').trigger('click')
    expect(documentStore.raw.records.length).toBe(before + 1)
    expect(body().find('[data-testid="align-popover"]').exists()).toBe(true)

    await align.trigger('click')
    expect(body().find('[data-testid="align-popover"]').exists()).toBe(false)
  })

  it('closes itself when the selection grows past 2 while it is open', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    placeCube('cube-3')
    selection.selectMany(['cube-1', 'cube-2'])
    const wrapper = mount(OperationsToolbar)
    await wrapper.get('[data-testid="operation-align"]').trigger('click')
    expect(body().find('[data-testid="align-popover"]').exists()).toBe(true)
    selection.toggle('cube-3')
    await wrapper.vm.$nextTick()
    expect(body().find('[data-testid="align-popover"]').exists()).toBe(false)
  })
})

/**
 * Sub-part-addressed operands for Snap/Align (`TODO/ui-035`).
 *
 * `core-013` registered `group.snap`/`group.align` as `rawOperands` entries that
 * accept a `{ id, pieces }` operand, and `index.js`'s fold honours it — but
 * `ui-026`'s popover only ever built whole-object operands out of
 * `selection.ids`, so the capability was reachable from the command layer and
 * not by hand (`core-016`'s own retirement note and its `TODO/VERIFY.md` row).
 *
 * The record's *operand* shape is the thing this task changes, and it is not
 * visible anywhere in the DOM — `e2e/snap-align-operation.e2e.js` can only see
 * the arithmetic the shape produces. So the shape itself is asserted here,
 * against `documentStore.append`, exactly as `ui-027`'s own record-shape case
 * above does; the e2e file proves the same change from the other side, by the
 * millimetres the app actually moves a body.
 *
 * The **asymmetric** case (one operand drilled in, the other whole) is the
 * design call this task's own Proposed fix flagged as having no precedent on
 * this toolbar, so both directions get their own case rather than one standing
 * in for the other.
 */
describe('OperationsToolbar — sub-part-addressed Snap/Align operands (TODO/ui-035)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /**
   * @param {string} id
   * @param {string} name
   * @param {[number, number, number]} center
   */
  function placeCuboid(id, name, center) {
    documentStore.append(
      { id, op: 'primitive.cuboid', name, params: { size: [10, 10, 10], center } },
      { origin: 'local' },
    )
  }

  /**
   * Two cuboids combined into one Group whose parts are named "Cube 1"/"Cube 2"
   * — `ui-015`'s own shipped record shape, and the fixture `ui-016`'s pick-depth
   * tests already drill into — plus a separate cuboid to act as the second
   * operand. The two group members sit far apart on X so the group's own centre
   * (x=50) is nowhere near either member's (x=0 and x=100): that gap is what
   * makes "did the commit address the sub-part or the whole group?" a question
   * arithmetic can answer.
   *
   * @returns {void}
   */
  function placeGroupAndCuboid() {
    placeCuboid('cube-1', 'Cube 1', [0, 0, 5])
    placeCuboid('cube-2', 'Cube 2', [100, 0, 5])
    documentStore.append(
      {
        id: 'group-1',
        op: 'group.assemble',
        name: 'Group 1',
        target: 'cube-1',
        operands: ['cube-2'],
        consumes: ['cube-1', 'cube-2'],
        params: { names: ['Cube 1', 'Cube 2'] },
      },
      { origin: 'local' },
    )
    placeCuboid('cyl-1', 'Cylinder 1', [0, 200, 5])
  }

  /** @returns {DOMWrapper<HTMLElement>} */
  function body() {
    return new DOMWrapper(document.body)
  }

  /**
   * One body summary, or a loud failure — the summaries are what carries the
   * measured centre this file's arithmetic case compares against, so a silent
   * `undefined` there would read as a geometry bug rather than a missing body.
   *
   * @param {string} id Lineage-root id.
   * @returns {import('../../stores/document.js').BodySummary}
   */
  function bodyById(id) {
    const found = documentStore.bodies.find((candidate) => candidate.id === id)
    if (!found) throw new Error(`no body "${id}" in the document`)
    return found
  }

  /**
   * Open Align, tap one axis's ◇ ctr (`TODO/ui-060`: one tap is the commit).
   *
   * @param {import('@vue/test-utils').VueWrapper} wrapper
   * @param {'x' | 'y' | 'z'} axis
   */
  async function commitAlign(wrapper, axis = 'x') {
    await wrapper.get('[data-testid="operation-align"]').trigger('click')
    await body().get(`[data-testid="align-${axis}-center"]`).trigger('click')
  }

  it('a drilled-in moving operand commits as { id, pieces }, while the whole-body reference stays a bare id', async () => {
    placeGroupAndCuboid()
    // The reachable hand path, verbatim: click the group (whole), click a member
    // mesh (drill in), Shift-click the second body.
    selection.select('group-1')
    selection.drillInto('Cube 1')
    selection.toggle('cyl-1')
    expect(selection.ids).toEqual(['group-1', 'cyl-1'])
    expect(selection.partOf('group-1')).toBe('Cube 1')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await commitAlign(wrapper, 'x')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const [record] = appendSpy.mock.calls[0]
    expect(record.op).toBe('group.align')
    // The whole point of the task: the moving operand names the part.
    expect(record.target).toEqual({ id: 'group-1', pieces: 'Cube 1' })
    // Asymmetric on purpose (this task's own Proposed fix): the reference was
    // never drilled into, so it addresses the whole body, not a mirrored part.
    expect(record.operands).toEqual(['cyl-1'])
    // `supersedes` is a *record id*, never an operand reference — a `{ id, pieces }`
    // here would break `document.js`'s lineage bookkeeping outright.
    expect(record.supersedes).toBe('group-1')
  })

  it('a drilled-in reference operand commits as { id, pieces } too, with the moving operand left whole', async () => {
    placeGroupAndCuboid()
    // Reachable without reaching past the store's API: a drilled-in body that is
    // Shift-clicked off and back on lands at the *end* of the selection, which
    // makes it the reference rather than the moving operand. `toggle` is the one
    // selection path that deliberately does not prune the pick depth.
    selection.select('group-1')
    selection.drillInto('Cube 2')
    selection.toggle('cyl-1')
    selection.toggle('group-1')
    selection.toggle('group-1')
    expect(selection.ids).toEqual(['cyl-1', 'group-1'])
    expect(selection.partOf('group-1')).toBe('Cube 2')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await commitAlign(wrapper, 'x')

    const [record] = appendSpy.mock.calls[0]
    expect(record.target).toBe('cyl-1')
    expect(record.operands).toEqual([{ id: 'group-1', pieces: 'Cube 2' }])
    expect(record.supersedes).toBe('cyl-1')
  })

  it('both operands addressed: each commits as { id, pieces }, and the operand line names both parts (TODO/ui-063)', async () => {
    placeGroupAndCuboid()
    placeCuboid('base-1', 'Base 1', [0, 200, 5])
    placeCuboid('base-2', 'Base 2', [100, 200, 5])
    // The user's case is two composites (a Pi and a screen); a part on both sides of one
    // commit needs a second group, so the reference is one here.
    documentStore.append(
      {
        id: 'group-2',
        op: 'group.assemble',
        name: 'Group 2',
        target: 'base-1',
        operands: ['base-2'],
        consumes: ['base-1', 'base-2'],
        params: { names: ['Base 1', 'Base 2'] },
      },
      { origin: 'local' },
    )
    selection.selectPart('group-1', 'Cube 1')
    selection.selectPart('group-2', 'Base 1', true)
    expect(selection.ids).toEqual(['group-1', 'group-2'])

    const wrapper = mount(OperationsToolbar)
    await wrapper.get('[data-testid="operation-align"]').trigger('click')
    expect(body().get('[data-testid="align-operand-moving"]').text()).toBe('Group 1 › Cube 1')
    expect(body().get('[data-testid="align-operand-target"]').text()).toBe('Group 2 › Base 1')

    const appendSpy = vi.spyOn(documentStore, 'append')
    await body().get('[data-testid="align-x-center"]').trigger('click')
    const [record] = appendSpy.mock.calls[0]
    expect(record.target).toEqual({ id: 'group-1', pieces: 'Cube 1' })
    expect(record.operands).toEqual([{ id: 'group-2', pieces: 'Base 1' }])
    expect(record.supersedes).toBe('group-1')
  })

  it('addresses the sub-part on the operand’s *terminal* id, not its lineage root', async () => {
    placeGroupAndCuboid()
    // Move the group first, so its terminal id is no longer its root id — the
    // trap this file's own module doc calls out for whole-object operands, and
    // one a `{ id, pieces }` operand can fall into exactly the same way.
    documentStore.append(
      {
        id: 'group-1-moved',
        op: 'transform.translate',
        target: 'group-1',
        supersedes: 'group-1',
        params: { vector: [0, 0, 30], rotation: [0, 0, 0] },
      },
      { origin: 'local' },
    )
    expect(documentStore.raw.currentIdOf('group-1')).toBe('group-1-moved')

    selection.select('group-1')
    selection.drillInto('Cube 1')
    selection.toggle('cyl-1')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await commitAlign(wrapper, 'x')

    const [record] = appendSpy.mock.calls[0]
    expect(record.target).toEqual({ id: 'group-1-moved', pieces: 'Cube 1' })
    expect(record.supersedes).toBe('group-1-moved')
  })

  it('leaves ui-026’s whole-object operands exactly as they were when nothing is drilled in', async () => {
    placeGroupAndCuboid()
    selection.select('group-1')
    selection.toggle('cyl-1')
    expect(selection.subPart).toBeNull()

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await commitAlign(wrapper, 'x')

    const [record] = appendSpy.mock.calls[0]
    // Bare ids, not `{ id, pieces: undefined }` — the shape `ui-026` shipped.
    expect(record.target).toBe('group-1')
    expect(record.operands).toEqual(['cyl-1'])
  })

  it('names both operands in the popover, with the drilled-in one shown by part', async () => {
    placeGroupAndCuboid()
    selection.select('group-1')
    selection.drillInto('Cube 1')
    selection.toggle('cyl-1')

    const wrapper = mount(OperationsToolbar)
    await wrapper.get('[data-testid="operation-align"]').trigger('click')

    // The new feedback this task's Interaction model asks for: a sub-part-
    // addressed snap looks identical on screen to a whole-object one, so the
    // depth being addressed has to be legible *before* the commit.
    const operands = body().get('[data-testid="align-operands"]')
    expect(operands.attributes('data-subpart')).toBe('true')
    expect(body().get('[data-testid="align-operand-moving"]').text()).toBe('Group 1 › Cube 1')
    expect(body().get('[data-testid="align-operand-target"]').text()).toBe('Cylinder 1')
    // And the stale disclaimer `core-016` filed a finding against is gone.
    expect(operands.text()).not.toContain("isn't available yet")
  })

  it('shows plain body names, and no sub-part marker, when neither operand is drilled in', async () => {
    placeGroupAndCuboid()
    selection.select('group-1')
    selection.toggle('cyl-1')

    const wrapper = mount(OperationsToolbar)
    await wrapper.get('[data-testid="operation-align"]').trigger('click')

    const operands = body().get('[data-testid="align-operands"]')
    expect(operands.attributes('data-subpart')).toBe('false')
    expect(body().get('[data-testid="align-operand-moving"]').text()).toBe('Group 1')
    expect(body().get('[data-testid="align-operand-target"]').text()).toBe('Cylinder 1')
  })

  it('a sub-part the kernel rejects surfaces in the popover instead of throwing past the click', async () => {
    placeGroupAndCuboid()
    selection.select('group-1')
    // A part name that is not in the group — reachable when a pick depth
    // outlives the group it named (a re-group, a replaced body). Before this
    // task no Snap/Align commit could produce an operand the kernel rejects at
    // all, so this error path is new ground for this pair of buttons.
    selection.drillInto('No Such Part')
    selection.toggle('cyl-1')

    const wrapper = mount(OperationsToolbar)
    await commitAlign(wrapper, 'x')

    const error = body().get('[data-testid="align-error"]')
    expect(error.text().length).toBeGreaterThan(0)
    // Popover stays open, nothing committed, both bodies untouched.
    expect(body().find('[data-testid="align-popover"]').exists()).toBe(true)
    expect(documentStore.bodies).toHaveLength(2)
  })

  it('moves the whole group by the sub-part’s own arithmetic, not the group’s bounding box', async () => {
    placeGroupAndCuboid()
    const groupBefore = bodyById('group-1')
    const reference = bodyById('cyl-1')
    // The group spans x=-5..105, so its centre is x=50 while "Cube 1"'s own is
    // x=0 — a 50 mm gap between the two possible answers.
    expect(groupBefore.center[0]).toBeCloseTo(50, 6)

    selection.select('group-1')
    selection.drillInto('Cube 1')
    selection.toggle('cyl-1')

    const wrapper = mount(OperationsToolbar)
    await commitAlign(wrapper, 'x')

    const groupAfter = bodyById('group-1')
    // `calcCenterWith` against **Cube 1**'s centre (x=0), not the group's (x=50):
    // the whole group slides by `reference.x - 0`, so its own centre lands 50 mm
    // past the reference rather than on it. Whole-object addressing would have
    // put the group's centre exactly on the reference instead.
    const delta = reference.center[0] - 0
    expect(groupAfter.center[0]).toBeCloseTo(50 + delta, 6)
    // Still a group, with both parts — `group.snap`/`group.align` return the
    // moved group, not a flattened solid (`core-013`'s own §2).
    expect(documentStore.bodies).toHaveLength(2)
  })
})

describe('OperationsToolbar — sub-part-addressed boolean operands (TODO/ui-040)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /**
   * @param {string} id
   * @param {string} name
   * @param {[number, number, number]} center
   */
  function placeCuboid(id, name, center) {
    documentStore.append(
      { id, op: 'primitive.cuboid', name, params: { size: [10, 10, 10], center } },
      { origin: 'local' },
    )
  }

  /**
   * The same fixture `TODO/ui-035`'s own block above uses, deliberately reused
   * rather than re-invented: two 10 mm cuboids 100 mm apart on X combined into
   * one Group whose parts are named "Cube 1"/"Cube 2", plus a separate cuboid
   * to be the boolean's base. The 100 mm gap is what lets arithmetic answer
   * "did this address the member or the whole group?" — the group's own bounds
   * run x=-5..105 while "Cube 1"'s run x=-5..5.
   *
   * @returns {void}
   */
  function placeGroupAndCuboid() {
    placeCuboid('cube-1', 'Cube 1', [0, 0, 5])
    placeCuboid('cube-2', 'Cube 2', [100, 0, 5])
    documentStore.append(
      {
        id: 'group-1',
        op: 'group.assemble',
        name: 'Group 1',
        target: 'cube-1',
        operands: ['cube-2'],
        consumes: ['cube-1', 'cube-2'],
        params: { names: ['Cube 1', 'Cube 2'] },
      },
      { origin: 'local' },
    )
    placeCuboid('base-1', 'Base 1', [0, 200, 5])
  }

  /**
   * The reachable hand gesture, verbatim, for "base first, drilled-in body
   * second" — `TODO/ui-035`'s own retirement note is where this is written
   * down: drilling needs exactly one body selected, and `toggle` is the one
   * selection path that deliberately does **not** prune the depth, so clicking
   * the drilled body out of the selection and back in lands it at the end with
   * its depth intact. That order matters for Subtract, whose base is whatever
   * was picked first.
   *
   * @param {string} drilledId
   * @param {string} partName
   * @param {string} baseId
   * @returns {void}
   */
  function drillThenSelectBaseFirst(drilledId, partName, baseId) {
    selection.select(drilledId)
    selection.drillInto(partName)
    selection.toggle(drilledId) // out of the selection, depth kept
    selection.toggle(baseId) // the base, picked first
    selection.toggle(drilledId) // back in, at the end, still drilled
  }

  /** @returns {DOMWrapper<HTMLElement>} */
  function body() {
    return new DOMWrapper(document.body)
  }

  /**
   * @param {string} id Lineage-root id.
   * @returns {import('../../stores/document.js').BodySummary}
   */
  function bodyById(id) {
    const found = documentStore.bodies.find((candidate) => candidate.id === id)
    if (!found) throw new Error(`no body "${id}" in the document`)
    return found
  }

  it('a drilled-in operand commits as { id, pieces } while the base stays a bare id, and `consumes` stays bare ids throughout', async () => {
    placeGroupAndCuboid()
    drillThenSelectBaseFirst('group-1', 'Cube 1', 'base-1')
    expect(selection.ids).toEqual(['base-1', 'group-1'])

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-subtract"]').trigger('click')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const record = appendSpy.mock.calls[0][0]
    expect(record.op).toBe('boolean.subtract')
    // The base was picked first and is not drilled into — a bare id, exactly
    // as every boolean before this task.
    expect(record.target).toBe('base-1')
    // The whole point of this task: the second operand names the part.
    expect(record.operands).toEqual([{ id: 'group-1', pieces: 'Cube 1' }])
    // `consumes` is lineage bookkeeping, never an operand reference — the same
    // distinction `ui-035` drew for `supersedes`. Both operand bodies are
    // retired whole, whichever part the boolean actually cut with.
    expect(record.consumes).toEqual(['base-1', 'group-1'])
  })

  it('Subtract with a drilled-in Pi hole retires only the plate: the Pi stays, ready for the next hole (TODO/core-064)', async () => {
    documentStore.append({ id: 'pi-1', op: 'raspberrypi.bplus', name: 'Raspberry Pi 1', params: { model: 4 } }, { origin: 'local' })
    placeCuboid('plate-1', 'Plate 1', [40, 30, 0])
    drillThenSelectBaseFirst('pi-1', 'hole1', 'plate-1')
    expect(selection.ids).toEqual(['plate-1', 'pi-1'])

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-subtract"]').trigger('click')

    const record = appendSpy.mock.calls[0][0]
    expect(record.operands).toEqual([{ id: 'pi-1', pieces: 'hole1' }])
    expect(record.consumes).toEqual(['plate-1'])
    expect(documentStore.bodies.map((candidate) => candidate.id)).toEqual(['pi-1', record.id])
    // The result is selected, exactly as for any boolean; the Pi is simply deselected.
    expect(selection.ids).toEqual([record.id])
  })

  it('a whole-body selection still commits BARE ids — the regression every existing boolean depends on', async () => {
    placeGroupAndCuboid()
    selection.select('base-1')
    selection.toggle('group-1')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-union"]').trigger('click')

    const record = appendSpy.mock.calls[0][0]
    expect(record.target).toBe('base-1')
    // Bare strings, not `{ id }` objects with no `pieces` — the kernel accepts
    // both, but every existing document, fixture and round-trip test in this
    // repo carries the bare form.
    expect(record.operands).toEqual(['group-1'])
    expect(record.consumes).toEqual(['base-1', 'group-1'])
  })

  it('a Union with a drilled-in member takes that member as the base even when the body was picked first (TODO/ui-165)', async () => {
    placeGroupAndCuboid()
    const group = bodyById('group-1')
    // The fixture guard: the two candidate answers are 100 mm apart.
    expect(group.bounds[1][0]).toBeCloseTo(105, 6)

    drillThenSelectBaseFirst('group-1', 'Cube 1', 'base-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-union"]').trigger('click')

    // The group's part leads whichever was picked first, so the group's other parts survive
    // (a hinge's tang and hardware) instead of being retired with the whole group.
    const record = appendSpy.mock.calls[0][0]
    expect(record.target).toEqual({ id: 'group-1', pieces: 'Cube 1' })
    expect(record.operands).toEqual(['base-1'])
    expect(record.params).toEqual({ keepParts: true })
    expect(documentStore.bodies).toHaveLength(1)
    expect(documentStore.bodies[0].bounds[1][0]).toBeCloseTo(105, 6)
  })

  it('TODO/core-077: Group over a recoloured solid opens no panel and writes the colour into the record', async () => {
    placeCuboid('cube-1', 'Cube 1', [0, 0, 5])
    placeCuboid('cube-2', 'Cube 2', [100, 0, 5])
    documentStore.raw.setColorOverride('cube-1', { color: 0xff0000 }, { origin: 'local' })
    selection.select('cube-1')
    selection.toggle('cube-2')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-group"]').trigger('click')

    expect(document.body.querySelector('[data-testid="group-merge-popover"]')).toBeNull()
    const record = appendSpy.mock.calls[0][0]
    expect(record.op).toBe('group.merge')
    expect(record.params?.members).toEqual([{ name: 'Cube 1', colors: { 'Cube 1': { color: 0xff0000 } } }, { name: 'Cube 2' }])
    wrapper.unmount()
  })

  it('Group ignores a pick depth and still commits bare ids — its registry entry is not `subPartOperands`', async () => {
    placeGroupAndCuboid()
    drillThenSelectBaseFirst('group-1', 'Cube 1', 'base-1')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-group"]').trigger('click')

    // TODO/core-076: a body with parts has a question to answer first, so nothing is written yet.
    expect(appendSpy).not.toHaveBeenCalled()
    /** @param {string} testid */
    const inPopover = (testid) => /** @type {HTMLInputElement} */ (document.body.querySelector(`[data-testid="${testid}"]`))
    expect(inPopover('group-merge-popover')).not.toBeNull()

    // Kept whole, it is today's record.
    const keep = inPopover('group-merge-keep-1')
    keep.checked = false
    keep.dispatchEvent(new Event('change'))
    await nextTick()
    inPopover('group-merge-commit').click()
    await nextTick()

    const record = appendSpy.mock.calls[0][0]
    expect(record.op).toBe('group.assemble')
    expect(record.target).toBe('base-1')
    expect(record.operands).toEqual(['group-1'])
    expect(record.params?.names).toEqual(['Base 1', 'Group 1'])
    expect(inPopover('group-merge-popover')).toBeNull()
    wrapper.unmount()
  })

  it('TODO/core-076: left ticked, a group joined by a solid merges, and the group is the target whichever was picked first', async () => {
    placeGroupAndCuboid()
    drillThenSelectBaseFirst('group-1', 'Cube 1', 'base-1')

    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-group"]').trigger('click')
    const commit = /** @type {HTMLButtonElement} */ (document.body.querySelector('[data-testid="group-merge-commit"]'))
    commit.click()
    await nextTick()

    const record = appendSpy.mock.calls[0][0]
    expect(record.op).toBe('group.merge')
    expect(record.name).toBe('Group 1')
    expect(record.target).toBe('group-1')
    expect(record.operands).toEqual(['base-1'])
    expect(record.params?.members).toEqual([{}, { name: 'Base 1' }])
    wrapper.unmount()
  })

  it('names both operands, with the drilled-in one shown by part, before anything is committed', async () => {
    placeGroupAndCuboid()
    drillThenSelectBaseFirst('group-1', 'Cube 1', 'base-1')

    const wrapper = mount(OperationsToolbar)
    const operands = wrapper.get('[data-testid="operation-operands"]')
    expect(operands.attributes('data-subpart')).toBe('true')
    expect(wrapper.get('[data-testid="operation-operand-base"]').text()).toBe('Base 1')
    expect(wrapper.get('[data-testid="operation-operand-rest"]').text()).toBe('Group 1 › Cube 1')
  })

  it('shows plain body names, and no sub-part marker, when nothing is drilled in', async () => {
    placeGroupAndCuboid()
    selection.select('base-1')
    selection.toggle('group-1')

    const wrapper = mount(OperationsToolbar)
    const operands = wrapper.get('[data-testid="operation-operands"]')
    expect(operands.attributes('data-subpart')).toBe('false')
    expect(wrapper.get('[data-testid="operation-operand-rest"]').text()).toBe('Group 1')
  })

  it('a part name the kernel rejects surfaces on the toolbar instead of throwing past the click', async () => {
    placeGroupAndCuboid()
    drillThenSelectBaseFirst('group-1', 'No Such Part', 'base-1')

    const wrapper = mount(OperationsToolbar)
    await wrapper.get('[data-testid="operation-subtract"]').trigger('click')

    const error = wrapper.get('[data-testid="operation-error"]')
    expect(error.text().length).toBeGreaterThan(0)
    expect(error.attributes('role')).toBe('alert')
    // Nothing committed: both bodies still there, selection untouched.
    expect(documentStore.bodies).toHaveLength(2)
    expect(selection.ids).toEqual(['base-1', 'group-1'])
  })
})

/**
 * The two Objects-list gestures (`TODO/ui-042`) feed the same operand line and the same
 * commit as a viewport drill-in, and the order they produce is the boolean's order.
 */
describe('OperationsToolbar — operands chosen from the Objects list (TODO/ui-042)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const doc = useDocumentStore()
    doc.append({ id: 'shell', op: 'primitive.cuboid', name: 'Shell 1', params: { size: [100, 70, 40], center: [42, 27, 10] } })
    doc.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Raspberry Pi B+', params: {} })
  })

  it('shell row then the part check: the line reads "Shell 1 then Raspberry Pi B+ › ethernet", and Subtract cuts with the jack only', async () => {
    const documentStore = useDocumentStore()
    const objects = useObjectListStore()
    objects.choose('shell')
    objects.choosePart('pi', 'ethernet', true)

    const wrapper = mount(OperationsToolbar)
    expect(wrapper.get('[data-testid="operation-operand-base"]').text()).toBe('Shell 1')
    expect(wrapper.get('[data-testid="operation-operand-rest"]').text()).toBe('Raspberry Pi B+ › ethernet')
    expect(wrapper.get('[data-testid="operation-subtract"]').attributes('disabled')).toBeUndefined()

    const appendSpy = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="operation-subtract"]').trigger('click')
    const record = appendSpy.mock.calls[0][0]
    expect(record.target).toBe('shell')
    expect(record.operands).toEqual([{ id: 'pi', pieces: 'ethernet' }])

    // Volume against the kernel: the shell minus the ethernet jack alone (the Pi is wholly
    // inside the shell), not minus the whole board.
    const [result] = documentStore.bodies
    expect(documentStore.bodies).toHaveLength(1)
    expect(result.volumeMm3).toBeCloseTo(100 * 70 * 40 - 4544.99892, 2)
  })

  it('the wrong order is on the line before commit: part first makes the Pi the base', () => {
    const objects = useObjectListStore()
    objects.choosePart('pi', 'ethernet')
    objects.choose('shell', true)
    const wrapper = mount(OperationsToolbar)
    expect(wrapper.get('[data-testid="operation-operand-base"]').text()).toBe('Raspberry Pi B+ › ethernet')
    expect(wrapper.get('[data-testid="operation-operand-rest"]').text()).toBe('Shell 1')
  })

  it('a depth changes no count gate: two bodies enable Subtract with or without a part addressed', () => {
    const objects = useObjectListStore()
    objects.choose('shell')
    objects.choose('pi', true)
    const whole = mount(OperationsToolbar)
    const enabledWhole = ['union', 'subtract', 'intersect', 'group', 'align'].map(
      (op) => whole.get(`[data-testid="operation-${op}"]`).attributes('disabled') === undefined,
    )
    objects.choosePart('pi', 'ethernet', true)
    const drilled = mount(OperationsToolbar)
    const enabledDrilled = ['union', 'subtract', 'intersect', 'group', 'align'].map(
      (op) => drilled.get(`[data-testid="operation-${op}"]`).attributes('disabled') === undefined,
    )
    expect(enabledDrilled).toEqual(enabledWhole)
  })
})

/**
 * Mirror (`TODO/ui-039`) — the toolbar's first exactly-1 control whose commit
 * produces a **second** body instead of mutating one in place. Every assertion
 * that distinguishes it from Fillet/Enlarge/Bisect is a body-count or
 * selection-identity one, which is why those two are what these cases pin.
 */
describe('OperationsToolbar — Mirror (TODO/ui-039)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /** A 10mm cube off-centre in Y, so a mirror about Y's world plane visibly moves it. */
  function placeOffCentreCube(id = 'cube-1') {
    documentStore.append(
      { id, op: 'primitive.cuboid', name: 'Cube 1', params: { size: [10, 10, 10], center: [0, 20, 5] } },
      { origin: 'local' },
    )
  }

  function body() {
    return new DOMWrapper(document.body)
  }

  it('is disabled at 0 and 2+ selected, enabled at exactly 1', async () => {
    placeOffCentreCube('cube-1')
    placeOffCentreCube('cube-2')
    const wrapper = mount(OperationsToolbar)
    const mirror = wrapper.get('[data-testid="operation-mirror"]')
    expect(mirror.attributes('disabled')).toBeDefined()

    selection.select('cube-1')
    await wrapper.vm.$nextTick()
    expect(mirror.attributes('disabled')).toBeUndefined()

    selection.toggle('cube-2')
    await wrapper.vm.$nextTick()
    expect(mirror.attributes('disabled')).toBeDefined()
  })

  it('commits a creation-shaped record: target set, no supersedes/consumes, body count 1 -> 2', async () => {
    placeOffCentreCube()
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    const before = documentStore.bodies[0]

    await wrapper.get('[data-testid="operation-mirror"]').trigger('click')
    expect(body().find('[data-testid="mirror-popover"]').exists()).toBe(true)
    await body().get('[data-testid="mirror-axis"]').setValue('y')
    await body().get('[data-testid="mirror-commit"]').trigger('click')

    const [record, transaction] = appendSpy.mock.calls[0]
    expect(record.op).toBe('transform.mirror')
    expect(record.target).toBe('cube-1')
    expect(record).not.toHaveProperty('supersedes')
    expect(record).not.toHaveProperty('consumes')
    expect(record.name).toEqual(expect.any(String))
    expect(record.params?.axis).toBe('y')
    expect(record.params?.pointMm).toEqual([0, 0, 0])
    expect(record.params?.rotation).toEqual([0, 0, 0])
    expect(transaction).toEqual({ origin: 'local' })

    expect(documentStore.bodies).toHaveLength(2)
    const original = documentStore.bodies.find((b) => b.id === 'cube-1')
    const copy = documentStore.bodies.find((b) => b.id !== 'cube-1')
    // The original is exactly where it was; the copy is reflected across Y = 0.
    expect(original?.bounds).toEqual(before.bounds)
    expect(copy?.center[0]).toBeCloseTo(0, 6)
    expect(copy?.center[1]).toBeCloseTo(-20, 6)
    expect(copy?.center[2]).toBeCloseTo(5, 6)
    // The new body is selected, the original deselected (core-028's note).
    expect(selection.ids).toEqual([copy?.id])
    expect(body().find('[data-testid="mirror-popover"]').exists()).toBe(false)
  })

  it('a blank plane position omits pointMm so the kernel defaults to the body centre', async () => {
    placeOffCentreCube()
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-mirror"]').trigger('click')
    await body().get('[data-testid="mirror-axis"]').setValue('x')
    await body().get('[data-testid="mirror-plane"]').setValue('')
    await body().get('[data-testid="mirror-commit"]').trigger('click')

    expect(appendSpy.mock.calls[0][0].params ?? {}).not.toHaveProperty('pointMm')
  })

  it('a plane position lands on the chosen axis only', async () => {
    placeOffCentreCube()
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-mirror"]').trigger('click')
    await body().get('[data-testid="mirror-axis"]').setValue('z')
    await body().get('[data-testid="mirror-plane"]').setValue(7)
    await body().get('[data-testid="mirror-commit"]').trigger('click')

    expect(appendSpy.mock.calls[0][0].params?.pointMm).toEqual([0, 0, 7])
  })

  it('closes itself if the selection stops being exactly one while open', async () => {
    placeOffCentreCube('cube-1')
    placeOffCentreCube('cube-2')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await wrapper.get('[data-testid="operation-mirror"]').trigger('click')
    expect(body().find('[data-testid="mirror-popover"]').exists()).toBe(true)

    selection.toggle('cube-2')
    await wrapper.vm.$nextTick()
    expect(body().find('[data-testid="mirror-popover"]').exists()).toBe(false)
  })
})

describe('OperationsToolbar — the tier follows the pane (TODO/ui-079, TODO/ui-204)', () => {
  /** @type {ReturnType<typeof usePanelLayoutStore>} */
  let panelLayout

  /** Let the crossfade's one-shot fade back up run out. */
  function flushFrames() {
    vi.advanceTimersByTime(CROSSFADE_MS)
  }

  /** @param {boolean} reduce */
  function stubReducedMotion(reduce) {
    vi.stubGlobal('matchMedia', (/** @type {string} */ query) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }))
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    panelLayout = usePanelLayoutStore()
    vi.useFakeTimers()
    stubReducedMotion(false)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('carries the layout store’s Operations tier on `.ops`, driven by the pane, not the page media query', async () => {
    panelLayout.setBodyWidth(1440)
    const wrapper = mount(OperationsToolbar)
    expect(wrapper.get('[data-testid="operations-toolbar"]').attributes('data-ops-tier')).toBe('labels')

    // The tablet reference: a pane too narrow for the icons in one row shows the launchers (`ui-204`).
    panelLayout.setBodyWidth(820)
    await wrapper.vm.$nextTick()
    flushFrames()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="operations-toolbar"]').attributes('data-ops-tier')).toBe('groups')

    // Phone: the launchers at every phone width, no longer the wrapped icon row.
    panelLayout.setBodyWidth(390)
    await wrapper.vm.$nextTick()
    flushFrames()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="operations-toolbar"]').attributes('data-ops-tier')).toBe('groups')
  })

  it('mounts in its tier with no fade, so the first frame is already right', () => {
    panelLayout.setBodyWidth(820)
    const wrapper = mount(OperationsToolbar)
    const ops = wrapper.get('[data-testid="operations-toolbar"]')
    expect(ops.attributes('data-ops-tier')).toBe('groups')
    expect(ops.attributes('data-ops-fading')).toBe('false')
  })

  it('crossfades a tier change: dips, swaps while dipped, then fades back up', async () => {
    panelLayout.setBodyWidth(1440)
    const wrapper = mount(OperationsToolbar)
    const ops = () => wrapper.get('[data-testid="operations-toolbar"]')
    expect(ops().attributes('data-ops-fading')).toBe('false')

    panelLayout.setBodyWidth(1100)
    await wrapper.vm.$nextTick()
    // Swapped to groups *while* dipped: the label never re-wraps visibly in a `flex-wrap` row.
    expect(ops().attributes('data-ops-tier')).toBe('groups')
    expect(ops().attributes('data-ops-fading')).toBe('true')

    // Still fading just short of the animation's length; done once it has run.
    vi.advanceTimersByTime(CROSSFADE_MS - 1)
    await wrapper.vm.$nextTick()
    expect(ops().attributes('data-ops-fading')).toBe('true')
    flushFrames()
    await wrapper.vm.$nextTick()
    expect(ops().attributes('data-ops-fading')).toBe('false')
  })

  it('does not fade for a width change inside one tier', async () => {
    panelLayout.setBodyWidth(1440)
    const wrapper = mount(OperationsToolbar)
    panelLayout.setBodyWidth(1400)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="operations-toolbar"]').attributes('data-ops-fading')).toBe('false')
  })

  it('swaps instantly under prefers-reduced-motion', async () => {
    stubReducedMotion(true)
    panelLayout.setBodyWidth(1440)
    const wrapper = mount(OperationsToolbar)
    panelLayout.setBodyWidth(820)
    await wrapper.vm.$nextTick()
    const ops = wrapper.get('[data-testid="operations-toolbar"]')
    expect(ops.attributes('data-ops-tier')).toBe('groups')
    expect(ops.attributes('data-ops-fading')).toBe('false')
  })

  it('keeps every button’s name in its title and aria-label in the compact tiers', () => {
    panelLayout.setBodyWidth(820)
    const wrapper = mount(OperationsToolbar)
    for (const button of wrapper.findAll('.ops__btn')) {
      expect(button.attributes('aria-label')).toBeTruthy()
      // A launcher's title is its reason; its aria-label also names the group when it is disabled.
      expect(button.attributes('aria-label')).toContain(button.attributes('title'))
    }
  })
})

/**
 * The groups tier (`TODO/ui-082`): at a 720px body (pane 436, under `OPS_LABELS_MIN_PANE_PX`) the
 * toolbar is the badge plus one row of group launchers and To library. Each launcher opens a
 * pop-out listing its members, labelled, with the members' own gates and test ids. The pop-out
 * lives in the layout store's shared `openPopout` slot (`ops-group:<id>`), so one pop-out at a time
 * across the Library and the Operations toolbar.
 */
describe('OperationsToolbar — the groups tier (TODO/ui-082)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection
  /** @type {ReturnType<typeof usePanelLayoutStore>} */
  let panelLayout

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
    panelLayout = usePanelLayoutStore()
    panelLayout.setBodyWidth(720)
  })

  /** @param {string} id */
  function placeCube(id) {
    documentStore.append(
      { id, op: 'primitive.cuboid', name: id, params: { size: [10, 10, 10], center: [0, 0, 5] } },
      { origin: 'local' },
    )
  }

  function body() {
    return new DOMWrapper(document.body)
  }

  /** @param {import('@vue/test-utils').VueWrapper} wrapper @param {string} id */
  const launcher = (wrapper, id) => wrapper.get(`[data-testid="ops-group-${id}"]`)
  /** @param {import('@vue/test-utils').VueWrapper} wrapper @param {string} id */
  const badge = (wrapper, id) => wrapper.find(`[data-testid="ops-group-${id}-count"]`)

  it('renders the badge, the three group launchers and To library — not the flat row of buttons', () => {
    const wrapper = mount(OperationsToolbar)
    const ops = wrapper.get('[data-testid="operations-toolbar"]')
    expect(ops.attributes('data-ops-tier')).toBe('groups')
    expect(wrapper.find('[data-testid="operations-count"]').exists()).toBe(true)
    for (const id of ['combine', 'arrange', 'shape']) {
      const button = launcher(wrapper, id)
      expect(button.attributes('aria-expanded')).toBe('false')
      expect(button.text()).toContain('▾')
    }
    expect(wrapper.find('[data-testid="op-library-save"]').exists()).toBe(true)
    // Closed, the members are not on the toolbar at all.
    for (const testid of ['operation-union', 'operation-align', 'op-repeat', 'operation-fillet', 'op-split']) {
      expect(wrapper.find(`[data-testid="${testid}"]`).exists()).toBe(false)
    }
  })

  it('Combine is disabled with one solid selected, titled with the boolean reason, and shows no badge', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    const combine = launcher(wrapper, 'combine')
    expect(combine.attributes('disabled')).toBeDefined()
    expect(combine.attributes('title')).toBe('Select 2 or more solids')
    expect(combine.attributes('aria-label')).toBe('Combine — Select 2 or more solids')
    expect(badge(wrapper, 'combine').exists()).toBe(false)
  })

  it('Combine is enabled with two solids selected and its badge reads 5 (Hinge between counts, TODO/core-098)', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    selection.select('cube-1')
    selection.toggle('cube-2')
    const wrapper = mount(OperationsToolbar)
    expect(launcher(wrapper, 'combine').attributes('disabled')).toBeUndefined()
    expect(badge(wrapper, 'combine').text()).toBe('5')
  })

  it('Shape’s badge counts only its exactly-one members: 6 with one solid, disabled with two', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    expect(badge(wrapper, 'shape').text()).toBe('6')
    // Arrange: Align, Mirror and Tilt test can run on one solid; Repeat needs a drilled-into part.
    expect(badge(wrapper, 'arrange').text()).toBe('3')

    selection.toggle('cube-2')
    await wrapper.vm.$nextTick()
    expect(launcher(wrapper, 'shape').attributes('disabled')).toBeDefined()
    expect(launcher(wrapper, 'shape').attributes('title')).toBe('Select exactly 1 solid')
    expect(badge(wrapper, 'shape').exists()).toBe(false)
    // Align and Overlap (`TODO/ui-176`).
    expect(badge(wrapper, 'arrange').text()).toBe('2')
  })

  it('opening Combine shows its four members, labelled, with their own test ids and live enablement', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    selection.select('cube-1')
    selection.toggle('cube-2')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'combine').trigger('click')

    expect(panelLayout.openPopout).toBe('ops-group:combine')
    expect(launcher(wrapper, 'combine').attributes('aria-expanded')).toBe('true')
    const popover = wrapper.get('[data-testid="ops-group-popover"]')
    expect(popover.attributes('data-group')).toBe('combine')
    const labels = []
    for (const name of ['union', 'subtract', 'intersect', 'group']) {
      const member = popover.get(`[data-testid="operation-${name}"]`)
      expect(member.attributes('disabled')).toBeUndefined()
      labels.push(member.text())
    }
    expect(labels.map((text) => text.replace(/^\W+\s*/, ''))).toEqual(['Union', 'Subtract', 'Intersect', 'Group'])
    // Never a flat list of every operation: only Combine's members are in it.
    expect(popover.find('[data-testid="operation-fillet"]').exists()).toBe(false)
    expect(popover.find('[data-testid="operation-align"]').exists()).toBe(false)
  })

  it('a disabled member keeps its reason; Arrange’s Repeat shows why it cannot run', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'arrange').trigger('click')
    const popover = wrapper.get('[data-testid="ops-group-popover"]')
    const repeatMember = popover.get('[data-testid="op-repeat"]')
    expect(repeatMember.attributes('disabled')).toBeDefined()
    const reason = repeatMember.attributes('title') ?? ''
    expect(reason.length).toBeGreaterThan(0)
    expect(popover.text()).toContain(reason)
    expect(popover.get('[data-testid="operation-align"]').attributes('disabled')).toBeUndefined()
    expect(popover.get('[data-testid="operation-mirror"]').attributes('disabled')).toBeUndefined()
  })

  it('running Union from the pop-out closes it and appends the same record the toolbar button does', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    selection.select('cube-1')
    selection.toggle('cube-2')
    const wrapper = mount(OperationsToolbar)
    const appendSpy = vi.spyOn(documentStore, 'append')
    await launcher(wrapper, 'combine').trigger('click')
    await wrapper.get('[data-testid="ops-group-popover"] [data-testid="operation-union"]').trigger('click')

    expect(appendSpy).toHaveBeenCalledTimes(1)
    const [record] = appendSpy.mock.calls[0]
    expect(record.op).toBe('boolean.union')
    expect(record.target).toBe('cube-1')
    expect(record.operands).toEqual(['cube-2'])
    expect(documentStore.bodies).toHaveLength(1)
    expect(panelLayout.openPopout).toBe(null)
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(false)
  })

  it('a member with its own popover closes the group first, then opens that popover as today', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'shape').trigger('click')
    await wrapper.get('[data-testid="ops-group-popover"] [data-testid="operation-fillet"]').trigger('click')

    expect(panelLayout.openPopout).toBe(null)
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(false)
    expect(body().get('[data-testid="fillet-chamfer-popover"]').attributes('data-op')).toBe('modify.filletRim')
  })

  it('tapping the open launcher again closes it; tapping another switches', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'shape').trigger('click')
    await launcher(wrapper, 'arrange').trigger('click')
    expect(panelLayout.openPopout).toBe('ops-group:arrange')
    expect(wrapper.findAll('[data-testid="ops-group-popover"]')).toHaveLength(1)
    expect(launcher(wrapper, 'shape').attributes('aria-expanded')).toBe('false')
    await launcher(wrapper, 'arrange').trigger('click')
    expect(panelLayout.openPopout).toBe(null)
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(false)
  })

  it('only one pop-out at a time: a Library pop-out claiming the shared slot closes the group pop-out', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'shape').trigger('click')
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(true)

    panelLayout.openPopout = 'library-section:hardware'
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(false)
    expect(launcher(wrapper, 'shape').attributes('aria-expanded')).toBe('false')
    // It does not take the slot back from the Library.
    expect(panelLayout.openPopout).toBe('library-section:hardware')
  })

  it('a tier change (widening past a breakpoint) closes the pop-out and frees the slot, leaving nothing behind', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'shape').trigger('click')
    expect(panelLayout.openPopout).toBe('ops-group:shape')

    panelLayout.setBodyWidth(1440)
    // Growing: the wider form comes in once the grid track has widened (ui-079 stage 7).
    panelLayout.finishTrackAnimation()
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="operations-toolbar"]').attributes('data-ops-tier')).toBe('labels')
    expect(panelLayout.openPopout).toBe(null)
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(false)
    expect(body().find('[data-testid="ops-group-popover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid^="ops-group-"]').exists()).toBe(false)
    // The flat row is back, with the members' own buttons.
    expect(wrapper.find('[data-testid="operation-fillet"]').exists()).toBe(true)
  })

  it('a selection change that leaves no member runnable closes the open group', async () => {
    placeCube('cube-1')
    placeCube('cube-2')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar)
    await launcher(wrapper, 'shape').trigger('click')
    selection.toggle('cube-2')
    await wrapper.vm.$nextTick()
    expect(panelLayout.openPopout).toBe(null)
    expect(wrapper.find('[data-testid="ops-group-popover"]').exists()).toBe(false)
  })

  it('Escape closes the pop-out and hands focus back to its launcher', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar, { attachTo: document.body })
    await launcher(wrapper, 'shape').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(panelLayout.openPopout).toBe(null)
    expect(document.activeElement?.getAttribute('data-testid')).toBe('ops-group-shape')
  })

  it('a press outside the launcher and its pop-out closes it, without being swallowed', async () => {
    placeCube('cube-1')
    selection.select('cube-1')
    const wrapper = mount(OperationsToolbar, { attachTo: document.body })
    await launcher(wrapper, 'shape').trigger('click')
    const outside = document.createElement('div')
    document.body.appendChild(outside)
    const event = new Event('pointerdown', { bubbles: true, cancelable: true })
    outside.dispatchEvent(event)
    await wrapper.vm.$nextTick()
    expect(event.defaultPrevented).toBe(false)
    expect(panelLayout.openPopout).toBe(null)
    outside.remove()
  })

  it('the tablet and the phone show launchers, not the flat row: one row of four, and Subtract is inside Combine (TODO/ui-204)', async () => {
    for (const width of [820, 390]) {
      panelLayout.setBodyWidth(width)
      panelLayout.finishTrackAnimation()
      const wrapper = mount(OperationsToolbar, { attachTo: document.body })
      expect(wrapper.get('[data-testid="operations-toolbar"]').attributes('data-ops-tier')).toBe('groups')
      const row = wrapper.get('[data-testid="operations-groups"]')
      expect(row.findAll('.ops__btn')).toHaveLength(4)
      for (const id of ['combine', 'arrange', 'shape']) expect(row.find(`[data-testid="ops-group-${id}"]`).exists()).toBe(true)
      expect(row.find('[data-testid="op-library-save"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="operation-union"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="operation-mirror"]').exists()).toBe(false)
      wrapper.unmount()
    }
  })
})

describe('OperationsToolbar — a whole-model cut runs off the main thread (TODO/core-079)', () => {
  /** Answers only when told to, running the real job on a structured clone — the boundary mock. */
  class FakeWorker {
    constructor() {
      /** @type {Record<string, ((event: { data: any }) => void)[]>} */
      this.listeners = { message: [], error: [] }
      /** @type {any[]} */
      this.posted = []
    }

    /**
     * @param {string} type
     * @param {(event: { data: any }) => void} listener
     */
    addEventListener(type, listener) {
      this.listeners[type]?.push(listener)
    }

    removeEventListener() {}

    terminate() {}

    /** @param {any} message */
    postMessage(message) {
      this.posted.push(structuredClone(message))
    }

    answerLast() {
      const message = this.posted.at(-1)
      const result = structuredClone(runEvaluationJob(message.job))
      for (const listener of this.listeners.message) {
        listener({ data: { id: message.id, channel: message.channel, generation: message.generation, ok: true, result } })
      }
    }
  }

  /** @type {FakeWorker | undefined} */
  let worker

  beforeEach(() => {
    setActivePinia(createPinia())
    worker = undefined
    setEvaluationWorkerFactory(() => /** @type {any} */ ((worker = new FakeWorker())))
  })

  afterEach(() => {
    setEvaluationWorkerFactory(null)
    vi.restoreAllMocks()
  })

  it('Subtract with a multi-part cutter shows a pending line, holds the buttons, then lands and selects the result', async () => {
    const documentStore = useDocumentStore()
    const selection = useSelectionStore()
    documentStore.appendAll([
      { id: 'a', op: 'primitive.cuboid', params: { size: [4, 4, 4], center: [0, 0, 0] } },
      { id: 'b', op: 'primitive.cuboid', params: { size: [4, 4, 4], center: [3, 0, 0] } },
      { id: 'model', op: 'group.assemble', name: 'Model', target: 'a', operands: ['b'], params: { names: ['A', 'B'] } },
      { id: 'plate', op: 'primitive.cuboid', name: 'Plate', params: { size: [20, 20, 2], center: [0, 0, 0] } },
    ])
    selection.select('plate')
    selection.toggle('model')
    const wrapper = mount(OperationsToolbar)
    const append = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="operation-subtract"]').trigger('click')
    await nextTick()
    const pending = wrapper.get('[data-testid="operation-pending"]')
    expect(pending.text()).toMatch(/Subtract/)
    expect(pending.attributes('role')).toBe('status')
    expect(wrapper.get('[data-testid="operation-subtract"]').attributes('disabled')).toBeDefined()
    expect(append).not.toHaveBeenCalled()

    const fake = /** @type {FakeWorker} */ (worker)
    // Packing each operand yields to the event loop when a slice runs long (always, under load), and the only
    // message posted until then is a 'measure' job. Wait for the boolean job itself before answering
    // (TODO/testing-064).
    await vi.waitFor(() => expect(fake.posted.at(-1)?.job?.kind).toBe('boolean'))
    fake.answerLast()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="operation-pending"]').exists()).toBe(false))
    await nextTick()
    expect(wrapper.find('[data-testid="operation-pending"]').exists()).toBe(false)
    const ids = documentStore.bodies.map((body) => body.id)
    const cut = ids.find((id) => id.startsWith('bool-'))
    expect(cut).toBeDefined()
    // Both operands are consumed by the cut, and the result is selected, as for any boolean.
    expect(ids).not.toContain('plate')
    expect(ids).not.toContain('model')
    expect(selection.ids).toEqual([cut])
    expect(append).toHaveBeenCalledTimes(0) // through the store's own appendOperation, not the component
  })
})

describe('OperationsToolbar — Hinge between (TODO/core-098)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
  })

  /** @param {string} id @param {number} x */
  function placeBox(id, x) {
    documentStore.append({ id, op: 'primitive.cuboid', name: `Box ${id}`, params: { size: [10, 10, 10], center: [x, 0, 5] } }, { origin: 'local' })
  }

  /** @param {import('@vue/test-utils').VueWrapper} wrapper */
  const button = (wrapper) => wrapper.get('[data-testid="operation-hinge-between"]')

  it('is disabled for one and for three bodies, enabled for exactly two', async () => {
    placeBox('a', -5)
    placeBox('b', 5)
    placeBox('c', 20)
    selection.select('a')
    const wrapper = mount(OperationsToolbar)
    expect(button(wrapper).attributes('disabled')).toBeDefined()
    expect(button(wrapper).attributes('title')).toBe('Select exactly 2 shapes')
    selection.toggle('b')
    await nextTick()
    expect(button(wrapper).attributes('disabled')).toBeUndefined()
    selection.toggle('c')
    await nextTick()
    expect(button(wrapper).attributes('disabled')).toBeDefined()
  })

  it('is disabled when one of the two is a hinge', async () => {
    placeBox('a', -5)
    documentStore.append({ id: 'pivot', op: 'hinge.clevis', name: 'Clevis pivot 1', params: { pin: 'bolt' } }, { origin: 'local' })
    selection.select('a')
    selection.toggle('pivot')
    const wrapper = mount(OperationsToolbar)
    expect(button(wrapper).attributes('disabled')).toBeDefined()
    expect(button(wrapper).attributes('title')).toBe('Neither shape can already be a hinge')
  })

  it('arms the edge pick on the two bodies, first-picked first, and a second press cancels it', async () => {
    placeBox('a', -5)
    placeBox('b', 5)
    selection.select('b')
    selection.toggle('a')
    const wrapper = mount(OperationsToolbar)
    const { useHingeBetweenStore } = await import('../../stores/hingeBetween.js')
    const hinge = useHingeBetweenStore()
    await button(wrapper).trigger('click')
    expect(hinge.armed).toBe(true)
    expect([hinge.sideAId, hinge.sideBId]).toEqual(['b', 'a'])
    expect(hinge.edgesOf('a')).toHaveLength(12)
    expect(button(wrapper).attributes('aria-expanded')).toBe('true')
    await button(wrapper).trigger('click')
    expect(hinge.armed).toBe(false)
    expect(documentStore.raw.records).toHaveLength(2)
  })
})

/** **Overlap** (`TODO/ui-176`): a multi-operand tool, 2 to 8 selected. */
describe('OperationsToolbar — Overlap (TODO/ui-176)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  /** @param {number} count */
  function cubes(count) {
    const documentStore = useDocumentStore()
    for (let index = 0; index < count; index += 1) {
      documentStore.append({ id: `c${index}`, op: 'primitive.cuboid', name: `Cube ${index}`, params: { size: [10, 10, 10], center: [index * 5, 0, 0] } }, { origin: 'local' })
    }
  }

  /** @param {number} count */
  function select(count) {
    const selection = useSelectionStore()
    selection.clear()
    for (let index = 0; index < count; index += 1) selection.toggle(`c${index}`)
  }

  it('is disabled below 2 and above 8, saying why, and enabled from 2 to 8', async () => {
    cubes(9)
    const wrapper = mount(OperationsToolbar)
    const button = wrapper.get('[data-testid="op-overlap"]')
    for (const [count, reason] of /** @type {const} */ ([
      [0, 'Select 2 or more solids'],
      [1, 'Select 2 or more solids'],
      [9, 'Select at most 8'],
    ])) {
      select(count)
      await nextTick()
      expect(button.attributes('disabled'), `${count} selected`).toBeDefined()
      expect(button.attributes('title')).toBe(reason)
    }
    for (const count of [2, 8]) {
      select(count)
      await nextTick()
      expect(button.attributes('disabled'), `${count} selected`).toBeUndefined()
    }
  })

  it('opens the check on the selected bodies, and a second press closes it', async () => {
    cubes(2)
    const wrapper = mount(OperationsToolbar)
    select(2)
    await nextTick()
    const check = useOverlapCheckStore()
    await wrapper.get('[data-testid="op-overlap"]').trigger('click')
    expect(check.open).toBe(true)
    expect(wrapper.get('[data-testid="op-overlap"]').attributes('aria-expanded')).toBe('true')
    await wrapper.get('[data-testid="op-overlap"]').trigger('click')
    expect(check.open).toBe(false)
  })
})
