// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { recordsForDrop } from './library.js'
import { ROW_NAME_LIMIT, buildNameIndex, describeRow, formatMmBare } from './timelineLabel.js'

/**
 * The History panel's **rich** row label (`TODO/ui-032`).
 *
 * `src/core/document.js`'s own `labelFor` is deliberately shallow — it names an
 * *action* for the Undo tooltip (`Chamfer Cube 1`) and its module doc says so
 * outright: "`ui-032`'s timeline rows want the richer `Chamfer Top (+Z) 5 mm on
 * Cube 1`, which reads params and belongs with the panel that shows them, not
 * here." This module is that, kept pure and in `src/core/` per CLAUDE.md's
 * "geometry logic belongs in `src/core/`, not in components" — a component
 * doing param formatting for six op families is the same class of creep.
 *
 * The exact strings matter: `TODO/ACCEPTANCE.md` scenario 12's **Expect** reads
 * `Cube 1 — placed`, `Chamfer Top (+Z) 5 mm on Cube 1` and `Sphere 1 — placed`
 * off the rendered list, and `docs/decisions/interaction-model-qa.md` §13 adds
 * `Union Cube 1 + Cylinder 1`.
 */
describe('timeline row labels (TODO/ui-032)', () => {
  const cube = { id: 'cuboid-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40] } }
  const cylinder = {
    id: 'cylinder-2',
    op: 'primitive.cylinder',
    name: 'Cylinder 1',
    params: { diameter: 40, height: 50 },
  }

  it('names a placement the way the scenario reads it off the screen', () => {
    const index = buildNameIndex([cube])
    expect(describeRow(cube, index)).toBe('Cube 1 — placed')
  })

  it('spells a chamfer out with its face and radius, not just its verb', () => {
    const chamfer = {
      id: 'chamfer-3',
      op: 'modify.chamferRim',
      supersedes: 'cuboid-1',
      params: { radius: 5, orientation: 'z+' },
    }
    const index = buildNameIndex([cube, chamfer])
    expect(describeRow(chamfer, index)).toBe('Chamfer Top (+Z) 5 mm on Cube 1')
  })

  it('uses the same shape for a fillet, and drops a trailing zero', () => {
    const fillet = {
      id: 'fillet-4',
      op: 'modify.filletRim',
      supersedes: 'cuboid-1',
      params: { radius: 3.0, orientation: 'x-' },
    }
    expect(describeRow(fillet, buildNameIndex([cube, fillet]))).toBe(
      'Fillet Left (−X) 3 mm on Cube 1'
    )
  })

  it('names both operands of a boolean, per §13', () => {
    const union = {
      id: 'union-3',
      op: 'boolean.union',
      consumes: ['cuboid-1', 'cylinder-2'],
      operands: ['cuboid-1', 'cylinder-2'],
      name: 'Union 1',
    }
    const index = buildNameIndex([cube, cylinder, union])
    expect(describeRow(union, index)).toBe('Union Cube 1 + Cylinder 1')
  })

  it('names the base first when the toolbar writes target + operands (core-036)', () => {
    // The shape `OperationsToolbar.vue`'s `run()` really writes: the base is
    // `target`, `operands` holds only the rest.
    const union = {
      id: 'union-3',
      op: 'boolean.union',
      target: 'cuboid-1',
      operands: ['cylinder-2'],
      consumes: ['cuboid-1', 'cylinder-2'],
      name: 'Union 1',
    }
    const subtract = { ...union, id: 'sub-4', op: 'boolean.subtract' }
    const index = buildNameIndex([cube, cylinder, union, subtract])
    expect(describeRow(union, index)).toBe('Union Cube 1 + Cylinder 1')
    expect(describeRow(subtract, index)).toBe('Subtract Cube 1 + Cylinder 1')
  })

  it('says what went into what for a merge (TODO/core-076)', () => {
    const base = { id: 'g1', op: 'group.assemble', name: 'Group 1' }
    const other = { id: 'g2', op: 'group.assemble', name: 'Clearances' }
    const merge = {
      id: 'm',
      op: 'group.merge',
      name: 'Group 1',
      target: 'g1',
      operands: ['g2'],
      consumes: ['g1', 'g2'],
      params: { members: [{}, { prefix: 'c-', hidden: true }] },
    }
    expect(describeRow(merge, buildNameIndex([base, other, merge]))).toBe('Merge Clearances into Group 1')
  })

  it('reads as a Group when no member merges (TODO/core-076)', () => {
    const merge = {
      id: 'm',
      op: 'group.merge',
      name: 'Group 1',
      target: 'cuboid-1',
      operands: ['cylinder-2'],
      consumes: ['cuboid-1', 'cylinder-2'],
      params: { members: [{ name: 'Cube 1' }, { name: 'Cylinder 1', hidden: true }] },
    }
    expect(describeRow(merge, buildNameIndex([cube, cylinder, merge]))).toBe('Group Cube 1 + Cylinder 1')
  })

  it('names every operand of a three-way group, base first, and accepts sub-part addresses', () => {
    const group = {
      id: 'group-5',
      op: 'group.assemble',
      target: 'cuboid-1',
      operands: ['cylinder-2', { id: 'cuboid-1', pieces: 'usb1' }],
      consumes: ['cuboid-1', 'cylinder-2'],
    }
    expect(describeRow(group, buildNameIndex([cube, cylinder, group]))).toBe(
      'Group Cube 1 + Cylinder 1 + Cube 1'
    )
  })

  it('resolves a subject through a chain of supersessions back to the body name', () => {
    // A transform record carries no name of its own (`src/core/transform.js`
    // explains why), so a label that read the acting record would say
    // `move-4`. The walk back along `supersedes` is what makes it say `Cube 1`.
    const move = { id: 'move-3', op: 'transform.translate', supersedes: 'cuboid-1', target: 'cuboid-1', params: { vector: [5, 0, 0] } }
    const move2 = { id: 'move-4', op: 'transform.translate', supersedes: 'move-3', target: 'move-3', params: { vector: [1, 0, 0] } }
    const index = buildNameIndex([cube, move, move2])
    expect(describeRow(move2, index)).toBe('Move Cube 1')
  })

  it('reads a baked align-to-origin translate as "Align to origin", not "Move" (TODO/ui-050)', () => {
    // `src/core/transform.js`'s `alignToOriginRecord` builds the exact same
    // shape of record a drag or a typed Position would — deliberately, so
    // gizmo/field sync and Undo scoping are automatic — and sets
    // `params.alignedTo` as the one flag that lets this row read differently
    // from an ordinary move a user didn't make.
    const align = {
      id: 'move-9',
      op: 'transform.translate',
      supersedes: 'cuboid-1',
      target: 'cuboid-1',
      params: { vector: [0, 0, 13], rotation: [0, 0, 0], alignedTo: true },
    }
    const index = buildNameIndex([cube, align])
    expect(describeRow(align, index)).toBe('Align to origin on Cube 1')
  })

  it('reads a Mesh move or turn as "Mesh <moving> to <anchor>", parts and all (TODO/ui-058)', () => {
    const gear = { id: 'gear-1', op: 'gear.spur', name: 'Spur gear 24T 1', params: { teeth: 24, moduleMm: 2, thicknessMm: 8 } }
    const pairSet = { id: 'pair-1', op: 'gear.pair', name: 'Gear pair 24:18 1', params: {} }
    const turn = {
      id: 'gear-1-mesh',
      op: 'transform.rotate',
      supersedes: 'gear-1',
      target: 'gear-1',
      params: { angles: [0, 0, 4], center: [10, 0, 4], rotation: [0, 0, 4], meshedTo: 'pair-1', meshedToPart: 'pinion' },
    }
    expect(describeRow(turn, buildNameIndex([gear, pairSet, turn]))).toBe('Mesh Spur gear 24T 1 to Gear pair 24:18 1 › pinion')
    const slide = { ...turn, op: 'transform.translate', params: { vector: [3, 0, 0], rotation: [0, 0, 0], meshedTo: 'pair-1', meshedPart: 'drive' } }
    // The row never throws: an anchor no longer in the log just drops out of the sentence.
    expect(describeRow(slide, buildNameIndex([gear, slide]))).toBe('Mesh Spur gear 24T 1 › drive')
  })

  it('an ordinary move with no alignedTo flag still reads "Move", not "Align to origin"', () => {
    const move = {
      id: 'move-9',
      op: 'transform.translate',
      supersedes: 'cuboid-1',
      target: 'cuboid-1',
      params: { vector: [0, 0, 13], rotation: [0, 0, 0] },
    }
    const index = buildNameIndex([cube, move])
    expect(describeRow(move, index)).toBe('Move Cube 1')
  })

  it('calls a creation record that supersedes another an edit, not a second placement', () => {
    // `ui-029`'s in-place param edit reuses the *creation* op over the lineage's
    // terminal. Labelling it `Cylinder 1 — placed` would put two "placed" rows
    // in the list for one body, which is exactly the confusion §13's row text
    // exists to prevent.
    const edited = {
      id: 'cylinder-5',
      op: 'primitive.cylinder',
      supersedes: 'cylinder-2',
      params: { diameter: 12, height: 50 },
    }
    const index = buildNameIndex([cylinder, edited])
    expect(describeRow(edited, index)).toBe('Cylinder 1 — edited')
  })

  it('names a sketch body as placed, like any primitive (TODO/sketch-001)', () => {
    const sketch = { id: 'sketch-1', op: 'primitive.sketch', name: 'Sketch 1', params: {} }
    expect(describeRow(sketch, buildNameIndex([sketch]))).toBe('Sketch 1 — placed')
  })

  it('falls back to the bare verb rather than inventing a subject it cannot resolve', () => {
    const orphan = { id: 'x-9', op: 'transform.rotate', supersedes: 'gone', target: 'gone', params: { rotation: [0, 0, 90] } }
    expect(describeRow(orphan, buildNameIndex([orphan]))).toBe('Rotate')
  })

  it('never throws on a malformed record — a broken row must still be listable', () => {
    // The panel renders rows for suppressed, inactive and broken steps too. A
    // label that threw would take the whole list down with it, which is worse
    // than an ugly row.
    expect(describeRow(/** @type {any} */ ({}), new Map())).toBe('Unknown step')
    expect(describeRow(undefined, new Map())).toBe('Unknown step')
  })

  it('is cycle-guarded, so a malformed document gives a short answer and not a hang', () => {
    const a = { id: 'a', op: 'transform.translate', supersedes: 'b', params: {} }
    const b = { id: 'b', op: 'transform.translate', supersedes: 'a', params: {} }
    expect(describeRow(a, buildNameIndex([a, b]))).toBe('Move')
  })
})

describe('colour rows in History (TODO/ui-037)', () => {
  const cube = { id: 'cuboid-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40] } }

  it('says which colour, and on what', () => {
    const recolor = { id: 'cuboid-1-color-1', op: 'style.recolor', target: 'cuboid-1', supersedes: 'cuboid-1', colorOverride: 0xff0000 }
    expect(describeRow(recolor, buildNameIndex([cube, recolor]))).toBe('Color #ff0000 on Cube 1')
  })

  it('says the opacity, and claims no colour for a keep-part-colours row (TODO/ui-174)', () => {
    const base = { id: 'cuboid-1-color-1', op: 'style.recolor', target: 'cuboid-1', supersedes: 'cuboid-1', colorOverride: 0xff0000 }
    const names = buildNameIndex([cube, base])
    expect(describeRow({ ...base, colorAlpha: 0.3 }, names)).toBe('Color #ff0000 at 30 % on Cube 1')
    expect(describeRow({ ...base, colorAlpha: 0.3, keepPartColors: true }, names)).toBe('Opacity 30 % on Cube 1')
    expect(describeRow({ ...base, keepPartColors: true }, names)).toBe('Opacity 100 % on Cube 1')
  })

  it('names the part when the override targets one', () => {
    const recolor = {
      id: 'cuboid-1-color-1',
      op: 'style.recolor',
      target: 'cuboid-1',
      supersedes: 'cuboid-1',
      colorOverride: 0x0000ff,
      subPart: 'usbc',
    }
    expect(describeRow(recolor, buildNameIndex([cube, recolor]))).toBe('Color usbc #0000ff on Cube 1')
  })

  it('calls a cleared override a reset rather than printing a colour it does not have', () => {
    const reset = { id: 'cuboid-1-color-2', op: 'style.recolor', target: 'cuboid-1', supersedes: 'cuboid-1', colorOverride: null }
    expect(describeRow(reset, buildNameIndex([cube, reset]))).toBe('Reset color on Cube 1')
  })
})

describe('delete and remove-part rows (TODO/ui-051)', () => {
  const cube = { id: 'cuboid-1', op: 'primitive.cuboid', name: 'Cube 1' }
  const move = { id: 'cuboid-1-move-2', op: 'transform.translate', target: 'cuboid-1', supersedes: 'cuboid-1' }
  const pi = { id: 'pi-1', op: 'raspberrypi.bplus', name: 'Raspberry Pi 1' }

  it('a tombstone reads "Delete <body>", even over a moved body', () => {
    const tombstone = { id: 'd-1', op: 'body.delete', target: move.id, supersedes: move.id }
    const names = buildNameIndex([cube, move, tombstone])
    expect(describeRow(tombstone, names)).toBe('Delete Cube 1')
  })

  it('a part removal reads "Remove <part> from <body>"', () => {
    const removal = { id: 'r-1', op: 'group.removePart', target: 'pi-1', supersedes: 'pi-1', params: { part: 'usb1' } }
    expect(describeRow(removal, buildNameIndex([pi, removal]))).toBe('Remove usb1 from Raspberry Pi 1')
  })

  it('a part removal with no resolvable subject or part still says something', () => {
    expect(describeRow({ op: 'group.removePart', params: {} }, new Map())).toBe('Remove part')
  })
})

describe('a variable definition row (TODO/ui-059)', () => {
  it('reads "Define <name>", not "<id> — placed"', () => {
    const row = { id: 'var-3', op: 'var.define', params: { name: 'piModel', kind: 'number', value: 1 } }
    expect(describeRow(row, buildNameIndex([row]))).toBe('Define piModel')
  })

  it('a definition with no usable name still says something', () => {
    expect(describeRow({ id: 'var-4', op: 'var.define', params: {} }, new Map())).toBe('Define variable')
  })
})

describe('hidden-by-default rows (TODO/ui-093)', () => {
  const group = { id: 'group-1', op: 'group.assemble', name: 'Group 1' }

  it('reads "Hide <part> by default on <body>" and "Show <part> by default on <body>"', () => {
    const hide = { id: 'h-1', op: 'group.setPartHidden', target: 'group-1', supersedes: 'group-1', params: { part: 'Cube 2', hidden: true } }
    const show = { id: 'h-2', op: 'group.setPartHidden', target: 'group-1', supersedes: 'group-1', params: { part: 'Cube 2', hidden: false } }
    const names = buildNameIndex([group, hide, show])
    expect(describeRow(hide, names)).toBe('Hide Cube 2 by default on Group 1')
    expect(describeRow(show, names)).toBe('Show Cube 2 by default on Group 1')
  })

  it('still says something with no part or subject', () => {
    expect(describeRow({ op: 'group.setPartHidden', params: { hidden: true } }, new Map())).toBe('Hide part by default')
  })
})

describe('describeRow — a renamed body reads its new name on its creation row (TODO/core-121)', () => {
  const cube1 = { id: 'cuboid-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [10, 10, 10] } }
  const cube2 = { id: 'cuboid-2', op: 'primitive.cuboid', name: 'Cube 2', params: { size: [10, 10, 10] } }
  /** @param {string | null} name @param {string} [id] */
  const rename = (name, id = 'r-1') => ({ id, op: 'style.rename', target: 'cuboid-2', supersedes: 'cuboid-2', params: { name } })

  it('names the placement by the new name, like every other row of the body', () => {
    const records = [cube1, cube2, rename('Lid')]
    const index = buildNameIndex(records)
    expect(describeRow(cube2, index)).toBe('Lid — placed')
    expect(describeRow(records[2], index)).toBe('Rename Lid')
    expect(describeRow(cube1, index)).toBe('Cube 1 — placed')
  })

  it('reads the old name again once the rename is gone (Undo)', () => {
    expect(describeRow(cube2, buildNameIndex([cube1, cube2]))).toBe('Cube 2 — placed')
  })

  it('a blank rename clears back to the generated name', () => {
    const records = [cube1, cube2, rename('Lid'), rename(null, 'r-2')]
    expect(describeRow(cube2, buildNameIndex(records))).toBe('Cube 2 — placed')
    expect(describeRow(cube2, buildNameIndex([cube1, cube2, rename('   ')]))).toBe('Cube 2 — placed')
  })

  it('the newest of two renames wins', () => {
    const records = [cube1, cube2, rename('First'), rename('Second', 'r-2')]
    expect(describeRow(cube2, buildNameIndex(records))).toBe('Second — placed')
  })

  it('keeps the size suffix of a thread row', () => {
    const document = createDocument()
    for (const record of recordsForDrop('thread.rod', { x: 0, y: 0 }, document, {})) document.append(record, { origin: 'local' })
    const rod = document.records[0]
    document.renameBody(/** @type {string} */ (rod.id), 'Stud', { origin: 'local' })
    expect(describeRow(rod, buildNameIndex(document.records))).toBe('Stud · M6×1 · 20 mm — placed')
  })

  it('without an index entry falls back to the record name, id, then op', () => {
    expect(describeRow(cube2, new Map())).toBe('Cube 2 — placed')
    expect(describeRow({ id: 'x-1', op: 'primitive.cuboid', params: {} }, new Map())).toBe('x-1 — placed')
    expect(describeRow({ op: 'primitive.cuboid', params: {} }, new Map())).toBe('primitive.cuboid — placed')
  })
})

describe('describeRow — renaming a part (TODO/ui-094)', () => {
  const group = { id: 'group-1', op: 'group.assemble', name: 'Group 1', params: { names: ['Part 22', 'Part 23'] } }

  it('reads "Rename <part> to <name> on <body>"', () => {
    const rename = { id: 'r-1', op: 'group.renamePart', target: 'group-1', supersedes: 'group-1', params: { part: 'Part 22', to: 'ESP-12' } }
    expect(describeRow(rename, buildNameIndex([group, rename]))).toBe('Rename Part 22 to ESP-12 on Group 1')
  })

  it('still says something with no names or subject', () => {
    expect(describeRow({ op: 'group.renamePart', params: {} }, new Map())).toBe('Rename part to a new name')
  })
})

describe('formatMmBare', () => {
  it('words a millimetre value with no unit, three decimals at most', () => {
    expect(formatMmBare(5)).toBe('5')
    expect(formatMmBare(2.50000001)).toBe('2.5')
    expect(formatMmBare(Number.NaN)).toBe('?')
  })
})

describe('describeRow — a step with many operands (TODO/ui-220)', () => {
  const plate = { id: 'plate', op: 'primitive.cuboid', name: 'Plate', params: {} }
  const holes = Array.from({ length: 60 }, (_, i) => ({ id: `h${i + 1}`, op: 'primitive.cylinder', name: `Plate hole ${i + 1}`, params: {} }))
  const names = buildNameIndex([plate, ...holes])
  const subtract = (/** @type {number} */ count) => ({
    id: 'sub',
    op: 'boolean.subtract',
    target: 'plate',
    operands: holes.slice(0, count).map((hole) => hole.id),
    consumes: ['plate', ...holes.slice(0, count).map((hole) => hole.id)],
  })
  const short = { maxNames: ROW_NAME_LIMIT }

  it('keeps three names as they are and shortens the fourth away', () => {
    expect(describeRow(subtract(2), names, short)).toBe('Subtract Plate + Plate hole 1 + Plate hole 2')
    expect(describeRow(subtract(3), names, short)).toBe('Subtract Plate + Plate hole 1 + Plate hole 2 + 1 more')
  })

  it('names the base and two operands of 60, then counts the rest', () => {
    expect(describeRow(subtract(60), names, short)).toBe('Subtract Plate + Plate hole 1 + Plate hole 2 + 58 more')
  })

  it('names every operand when no limit is asked for', () => {
    const text = describeRow(subtract(60), names)
    expect(text.split(' + ')).toHaveLength(61)
    expect(text.endsWith('Plate hole 60')).toBe(true)
  })

  it('counts the names it left out, not the refs, when some refs have no name', () => {
    const record = { ...subtract(4), operands: ['gone', 'h1', 'gone-too', 'h2', 'h3', 'h4'] }
    expect(describeRow(record, names, short)).toBe('Subtract Plate + Plate hole 1 + Plate hole 2 + 2 more')
    expect(describeRow({ ...record, operands: ['gone', 'h1', 'h2', 'gone'] }, names, short)).toBe('Subtract Plate + Plate hole 1 + Plate hole 2')
    expect(describeRow({ ...record, target: 'x', operands: ['y'] }, names, short)).toBe('Subtract')
  })

  it('reads a renamed operand by its new name', () => {
    const rename = { id: 'r', op: 'style.rename', supersedes: 'h1', params: { name: 'Pilot' } }
    const renamed = buildNameIndex([plate, ...holes, rename])
    expect(describeRow(subtract(60), renamed, short)).toBe('Subtract Plate + Pilot + Plate hole 2 + 58 more')
  })

  it('shortens Union, Intersect and Group the same way', () => {
    for (const [op, verb] of [['boolean.union', 'Union'], ['boolean.intersect', 'Intersect'], ['group.assemble', 'Group']]) {
      expect(describeRow({ ...subtract(5), op }, names, short)).toBe(`${verb} Plate + Plate hole 1 + Plate hole 2 + 3 more`)
    }
  })

  it('shortens both forms of a merge, counting the target among the names', () => {
    const merge = { ...subtract(5), op: 'group.merge', params: { members: [{}] } }
    expect(describeRow(merge, names, short)).toBe('Merge Plate hole 1, Plate hole 2 + 3 more into Plate')
    expect(describeRow({ ...subtract(2), op: 'group.merge', params: { members: [{}] } }, names, short)).toBe(
      'Merge Plate hole 1, Plate hole 2 into Plate'
    )
    const grouped = { ...merge, params: { members: [{ name: 'a' }, { name: 'b' }] } }
    expect(describeRow(grouped, names, short)).toBe('Group Plate + Plate hole 1 + Plate hole 2 + 3 more')
  })

  it('shortens the targets of a Repeat', () => {
    const repeat = { id: 'rep', op: 'pattern.repeat', params: { targets: ['hole2', 'hole3', 'hole4', 'hole5', 'hole6'] } }
    expect(describeRow(repeat, names, short)).toBe('Repeat → hole2, hole3, hole4 + 2 more')
    expect(describeRow(repeat, names)).toBe('Repeat → hole2, hole3, hole4, hole5, hole6')
  })
})
