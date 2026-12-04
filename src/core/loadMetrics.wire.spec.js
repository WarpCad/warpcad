// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What actually leaves the SDK (`TODO/perf-007`): the real `@sentry/core`, a transport that keeps
 * the envelope instead of sending it. The mocked specs cannot see an attribute the SDK adds itself.
 */
import { describe, expect, it } from 'vitest'
import * as Sentry from '@sentry/vue'
import { DATA_COLLECTION, scrubMetric } from './errorReporting.js'

describe('load metrics on the wire', () => {
  it('carries only the listed attributes plus the SDK’s own, and no user', async () => {
    /** @type {any[]} */
    const envelopes = []
    Sentry.init({
      dsn: 'https://abc@o1.ingest.us.sentry.io/2',
      release: 'deadbeef',
      environment: 'production',
      defaultIntegrations: false,
      dataCollection: /** @type {any} */ (DATA_COLLECTION),
      beforeSendMetric: /** @type {any} */ (scrubMetric),
      transport: () => ({ send: async (/** @type {any} */ envelope) => (envelopes.push(envelope), {}), flush: async () => true }),
    })
    Sentry.metrics.distribution('load.frame', 812, { unit: 'millisecond', attributes: { visit: 'first', browser: 'webkit', project: 'Bracket' } })
    Sentry.metrics.distribution('load.shown', 900, { attributes: { browser: 'Mozilla/5.0 (a whole user agent)' } })
    Sentry.metrics.distribution('not.listed', 1)
    await Sentry.flush(500)
    const items = envelopes.flatMap((envelope) => envelope[1]).filter(([header]) => header.type === 'trace_metric')
    const sent = items.flatMap(([, payload]) => payload.items)
    expect(sent.map((metric) => metric.name)).toEqual(['load.frame', 'load.shown'])
    expect(sent[0].attributes.browser.value).toBe('webkit')
    expect(sent[1].attributes).not.toHaveProperty('browser')
    expect(Object.keys(sent[0].attributes).sort()).toEqual(
      ['browser', 'sentry.environment', 'sentry.release', 'sentry.sdk.name', 'sentry.sdk.version', 'sentry.timestamp.sequence', 'visit'],
    )
    expect(items[0][1].ingest_settings?.infer_ip).not.toBe('auto')
    // With user info off Sentry may not read the browser from the request either, which is why the
    // app names the engine itself (`TODO/perf-008`).
    expect(items[0][1].ingest_settings?.infer_user_agent).not.toBe('auto')
    await Sentry.close(0)
  })
})
