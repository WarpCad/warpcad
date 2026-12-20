// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { initAnalytics, COLLECT_URL } from './analytics.js'

/**
 * A browser stand-in with no DOM and no network: `win.fetch` records each request the page
 * would have made.
 *
 * @param {Record<string, any>} [over]
 */
function browser(over = {}) {
  /** @type {{ type: string, fn: () => void }[]} */
  const listeners = []
  /** @type {{ url: string, init: any }[]} */
  const requests = []
  /** @type {Record<string, any>} */
  const win = {
    location: { protocol: 'https:', hostname: 'app.warpcad.com', origin: 'https://app.warpcad.com', pathname: '/', search: '?x=1', hash: '#/gist/abc123' },
    navigator: { webdriver: false, doNotTrack: null, globalPrivacyControl: false, language: 'en-GB' },
    screen: { width: 390, height: 844 },
    fetch: (/** @type {string} */ url, /** @type {any} */ init) => {
      requests.push({ url, init })
      return Promise.resolve({ ok: true })
    },
    addEventListener: (/** @type {string} */ type, /** @type {() => void} */ fn) => listeners.push({ type, fn }),
    ...over.win,
  }
  /** @type {Record<string, any>} */
  const doc = { readyState: 'complete', referrer: '', title: 'My secret bracket - WarpCad', ...over.doc }
  return { win, doc, requests, listeners }
}

const GOOD = { id: 'G-TEST000000', prod: true }

/** @param {{ url: string }} request */
const params = (request) => Object.fromEntries(new URL(request.url).searchParams)

describe('initAnalytics', () => {
  it('is inert without a measurement id: no request', () => {
    for (const id of ['', undefined, '   ', 'UA-123456-1', 'G-', 'not an id', 'G-AB CD']) {
      const b = browser()
      expect(initAnalytics({ ...GOOD, id, win: b.win, doc: b.doc })).toBe(false)
      expect(b.requests).toEqual([])
    }
  })

  it('is inert in a non-production build, even with an id', () => {
    const b = browser()
    expect(initAnalytics({ id: 'G-TEST000000', prod: false, win: b.win, doc: b.doc })).toBe(false)
    expect(b.requests).toEqual([])
  })

  it('is inert on localhost, loopback, *.localhost, and any non-https page (preview servers)', () => {
    for (const [protocol, hostname] of [
      ['https:', 'localhost'],
      ['https:', '127.0.0.1'],
      ['https:', '[::1]'],
      ['https:', 'warpcad.localhost'],
      ['http:', 'app.warpcad.com'],
      ['http:', '192.168.1.20'],
      ['file:', ''],
    ]) {
      const b = browser({ win: { location: { protocol, hostname, origin: `${protocol}//${hostname}`, pathname: '/', search: '', hash: '' } } })
      expect(initAnalytics({ ...GOOD, win: b.win, doc: b.doc })).toBe(false)
      expect(b.requests).toEqual([])
    }
  })

  it('is inert in an automated browser (navigator.webdriver) and when the visitor asks not to be tracked', () => {
    for (const navigator of [
      { webdriver: true },
      { webdriver: false, doNotTrack: '1' },
      { webdriver: false, globalPrivacyControl: true },
    ]) {
      const b = browser({ win: { navigator } })
      expect(initAnalytics({ ...GOOD, win: b.win, doc: b.doc })).toBe(false)
      expect(b.requests).toEqual([])
    }
  })

  it('in production on a real host sends exactly one page_view POST to the collect endpoint', () => {
    const b = browser()
    expect(initAnalytics({ ...GOOD, win: b.win, doc: b.doc })).toBe(true)
    expect(b.requests).toHaveLength(1)
    const [{ url, init }] = b.requests
    expect(COLLECT_URL).toBe('https://www.google-analytics.com/g/collect')
    expect(url.startsWith(`${COLLECT_URL}?`)).toBe(true)
    expect(init).toEqual({ method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true })
    expect(params(b.requests[0])).toMatchObject({ v: '2', tid: 'G-TEST000000', en: 'page_view', npa: '1', ul: 'en-gb', sr: '390x844' })
  })

  it('sends only the listed fields: no title, no document content, no body', () => {
    const b = browser({ doc: { referrer: 'https://example.com/a/b?q=secret#frag' } })
    initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
    expect(Object.keys(params(b.requests[0])).sort()).toEqual(['_ss', 'cid', 'dl', 'dr', 'en', 'npa', 'sct', 'sid', 'sr', 'tid', 'ul', 'v'])
    expect(b.requests[0].init.body).toBeUndefined()
    expect(decodeURIComponent(b.requests[0].url)).not.toContain('bracket')
  })

  it('never sends the hash, the query, or anything but origin and path', () => {
    const b = browser()
    initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
    const sent = decodeURIComponent(b.requests[0].url)
    expect(sent).not.toContain('gist')
    expect(sent).not.toContain('abc123')
    expect(sent).not.toContain('#')
    expect(sent).not.toContain('x=1')
    expect(params(b.requests[0]).dl).toBe('https://app.warpcad.com/')
  })

  it('keeps a deploy sub-path (the Pages project path) but still drops the hash', () => {
    const b = browser({ win: { location: { protocol: 'https:', hostname: 'u.github.io', origin: 'https://u.github.io', pathname: '/warpcad/', search: '', hash: '#/help/booleans' } } })
    initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
    expect(params(b.requests[0]).dl).toBe('https://u.github.io/warpcad/')
  })

  it('sends only the origin of another site as the referrer', () => {
    const b = browser({ doc: { referrer: 'https://example.com/a/b?q=secret#frag' } })
    initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
    expect(params(b.requests[0]).dr).toBe('https://example.com/')
  })

  it('sends no referrer when there is none, it is the app itself, or it is not a web address', () => {
    for (const referrer of ['', 'https://app.warpcad.com/help/x', 'android-app://com.example/', 'not a url']) {
      const b = browser({ doc: { referrer } })
      initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
      expect(b.requests).toHaveLength(1)
      expect(params(b.requests[0])).not.toHaveProperty('dr')
    }
  })

  it('takes a new client id each load and stores nothing (no cookie, no web storage)', () => {
    /** @type {string[]} */
    const touched = []
    const trap = (/** @type {string} */ name) => new Proxy({}, { get: () => { touched.push(name); return () => null }, set: () => { touched.push(name); return true } })
    const ids = [1, 2].map(() => {
      const b = browser({ win: { localStorage: trap('localStorage'), sessionStorage: trap('sessionStorage') } })
      Object.defineProperty(b.doc, 'cookie', { get: () => { touched.push('cookie'); return '' }, set: () => { touched.push('cookie') } })
      initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
      return params(b.requests[0]).cid
    })
    expect(ids[0]).toMatch(/^\d+\.\d+$/)
    expect(ids[0]).not.toBe(ids[1])
    expect(touched).toEqual([])
  })

  it('adds no script and no gtag or dataLayer global', () => {
    /** @type {any[]} */
    const appended = []
    const b = browser({ doc: { head: { append: (/** @type {any} */ n) => appended.push(n) }, createElement: (/** @type {string} */ tag) => ({ tag }) } })
    initAnalytics({ ...GOOD, win: b.win, doc: b.doc })
    expect(appended).toEqual([])
    expect(b.win.gtag).toBeUndefined()
    expect(b.win.dataLayer).toBeUndefined()
  })

  it('waits for the load event instead of delaying first paint', () => {
    const b = browser({ doc: { readyState: 'loading' } })
    expect(initAnalytics({ ...GOOD, win: b.win, doc: b.doc })).toBe(true)
    expect(b.requests).toEqual([])
    expect(b.listeners.map((l) => l.type)).toEqual(['load'])
    b.listeners[0].fn()
    expect(b.requests).toHaveLength(1)
  })

  it('never throws into the app, whether fetch throws or rejects', async () => {
    const thrown = browser({ win: { fetch: () => { throw new Error('blocked') } } })
    expect(() => initAnalytics({ ...GOOD, win: thrown.win, doc: thrown.doc })).not.toThrow()
    const rejected = browser({ win: { fetch: () => Promise.reject(new Error('offline')) } })
    initAnalytics({ ...GOOD, win: rejected.win, doc: rejected.doc })
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  it('does not read the id from anywhere but its argument or the build define (no hard-coded id)', () => {
    const b = browser()
    expect(initAnalytics({ prod: true, win: b.win, doc: b.doc })).toBe(false)
  })
})
