// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useImageDrop } from './useImageDrop.js'

const attach = vi.fn()
const open = vi.fn()
const importFile = vi.fn()

vi.mock('./useAgent.js', () => ({ useAgent: () => ({ attach }) }))
vi.mock('../stores/assistant.js', () => ({ useAssistantStore: () => ({ open }) }))
vi.mock('../stores/modelImport.js', () => ({ useModelImportStore: () => ({ importFile }) }))

/**
 * A drop event carrying files of these names.
 *
 * @param {...string} names
 */
function dropOf(...names) {
  return /** @type {DragEvent} */ (
    /** @type {unknown} */ ({
      preventDefault() {},
      clientX: 10,
      clientY: 20,
      dataTransfer: { types: ['Files'], files: names.map((name) => ({ name })) },
    })
  )
}

describe('useImageDrop', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends a dropped STEP file to the importer, which refuses it in words (TODO/io-042)', async () => {
    await useImageDrop().onDrop(dropOf('part.step', 'PART.STP'))
    expect(importFile.mock.calls.map(([file]) => file.name)).toEqual(['part.step', 'PART.STP'])
    expect(open).not.toHaveBeenCalled()
    expect(attach).not.toHaveBeenCalled()
  })

  it('still sends a mesh to the importer and a picture to the Assistant', async () => {
    await useImageDrop().onDrop(dropOf('bracket.stl', 'sketch.png'))
    expect(importFile).toHaveBeenCalledExactlyOnceWith({ name: 'bracket.stl' }, { at: { clientX: 10, clientY: 20 } })
    expect(open).toHaveBeenCalledOnce()
    expect(attach).toHaveBeenCalledExactlyOnceWith({ name: 'sketch.png' })
  })
})
