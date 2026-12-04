// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { LOAD_ATTRIBUTES, browserEngine } from './loadMetrics.js'

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)'
const WEBKIT = 'AppleWebKit/605.1.15 (KHTML, like Gecko)'
const BLINK = 'AppleWebKit/537.36 (KHTML, like Gecko)'

describe('browserEngine (TODO/perf-008)', () => {
  it.each([
    ['Chrome', `${MAC} ${BLINK} Chrome/140.0.0.0 Safari/537.36`, 'chromium'],
    ['headless Chrome', `${MAC} ${BLINK} HeadlessChrome/140.0.0.0 Safari/537.36`, 'chromium'],
    ['Edge', `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${BLINK} Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0`, 'chromium'],
    ['Chrome on Android', `Mozilla/5.0 (Linux; Android 10; K) ${BLINK} Chrome/140.0.0.0 Mobile Safari/537.36`, 'chromium'],
    ['Chromium on Linux', `Mozilla/5.0 (X11; Linux x86_64) ${BLINK} Chromium/140.0.0.0 Safari/537.36`, 'chromium'],
    ['Firefox', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:142.0) Gecko/20100101 Firefox/142.0', 'firefox'],
    ['Firefox on Android', 'Mozilla/5.0 (Android 15; Mobile; rv:142.0) Gecko/142.0 Firefox/142.0', 'firefox'],
    ['Safari', `${MAC} ${WEBKIT} Version/26.0 Safari/605.1.15`, 'webkit'],
    ['Safari on iPhone', `${PHONE} ${WEBKIT} Version/26.0 Mobile/15E148 Safari/604.1`, 'webkit'],
    ['Chrome on iPhone', `${PHONE} ${WEBKIT} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 'webkit'],
    ['Firefox on iPhone', `${PHONE} ${WEBKIT} FxiOS/142.0 Mobile/15E148 Safari/605.1.15`, 'webkit'],
    ['Edge on iPhone', `${PHONE} ${WEBKIT} EdgiOS/140.0.0.0 Mobile/15E148 Safari/605.1.15`, 'webkit'],
    ['something else', 'curl/8.7.1', 'unknown'],
    ['an empty string', '', 'unknown'],
  ])('names the engine of %s', (_name, userAgent, engine) => {
    expect(browserEngine(userAgent)).toBe(engine)
  })

  it('answers unknown for a browser that gives no user agent, and only ever a listed word', () => {
    expect(browserEngine(undefined)).toBe('unknown')
    expect(LOAD_ATTRIBUTES.browser).toEqual(['chromium', 'firefox', 'webkit', 'unknown'])
  })
})
