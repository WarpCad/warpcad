// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { CLICK_SETTLE_MS, readMainThread } from '../e2e/support/mainThreadReadings.js'

/** A watch that started at 1000 ms; `entries` are written as offsets from there. */
function watch(entries, { posted = 0, landed = 0 } = {}) {
  return {
    startedAt: 1000,
    postedAt: posted === 0 ? 0 : 1000 + posted,
    landedAt: landed === 0 ? 0 : 1000 + landed,
    entries: entries.map(([start, length]) => [1000 + start, length]),
  }
}

describe('readMainThread (TODO/testing-048)', () => {
  it("leaves the worker's own stall, a second after the post, out of the click", () => {
    // Recorded on webkit-laptop under load: the job posted at 245 ms, a 107 ms gap at 1143 ms.
    const read = readMainThread(watch([[4, 10], [1143, 107], [5311, 63], [6616, 66], [6682, 31]], { posted: 245, landed: 6650 }))
    expect(read.clickMs).toBe(10)
    expect(read.idleMs).toBe(107)
    expect(read.landingMs).toBe(66)
    expect(read.postedAfterMs).toBe(245)
    expect(read.landedAfterMs).toBe(6650)
  })

  it('counts the task that posts the job, however long, as the click', () => {
    // The pre-core-085 shape: one task clones the nested arrays and posts them.
    const read = readMainThread(watch([[200, 130], [3000, 12], [5000, 40]], { posted: 325, landed: 5020 }))
    expect(read.clickMs).toBe(130)
  })

  it('counts the frames that follow the post, up to the settle time', () => {
    const read = readMainThread(watch([[245 + CLICK_SETTLE_MS - 1, 80], [245 + CLICK_SETTLE_MS, 90]], { posted: 245, landed: 5000 }))
    expect(read.clickMs).toBe(80)
    expect(read.idleMs).toBe(90)
  })

  it('counts everything before the landing as the click when no job was posted', () => {
    const read = readMainThread(watch([[10, 8], [2500, 700], [5000, 40]], { landed: 5020 }))
    expect(read.clickMs).toBe(700)
    expect(read.idleMs).toBe(0)
    expect(read.postedAfterMs).toBeNaN()
  })

  it('never lets the click reach into the landing', () => {
    const read = readMainThread(watch([[10, 8], [300, 95]], { posted: 250, landed: 390 }))
    expect(read.clickMs).toBe(8)
    expect(read.landingMs).toBe(95)
  })

  it("reads the whole window both ways when there is no landing to find", () => {
    const read = readMainThread(watch([[10, 8], [4000, 35]], { posted: 20 }))
    expect(read.clickMs).toBe(35)
    expect(read.landingMs).toBe(35)
    expect(read.idleMs).toBe(0)
    expect(read.over30).toBe('4000+35')
  })

  it('reads zero from a watch with no entries', () => {
    const read = readMainThread(watch([], { posted: 20, landed: 100 }))
    expect([read.clickMs, read.landingMs, read.idleMs]).toEqual([0, 0, 0])
  })
})
