// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Entry point of the WarpCad Claude Desktop extension: reads JSON-RPC lines from stdin, forwards
 * each to the WarpCad app over HTTP (`forwarder.js`), writes the replies to stdout, and each
 * notification as it arrives (`TODO/ai-095`).
 *
 * Settings come from the environment, set by `manifest.json` from the extension's settings:
 * `WARPCAD_MCP_ENDPOINT` (optional full URL) and `WARPCAD_MCP_TOKEN` (optional bearer token).
 * Diagnostics go to stderr, which Claude Desktop keeps in its MCP log.
 *
 * @module mcp/desktop-extension/server/index
 */
import { createInterface } from 'node:readline'

import { createForwarder } from './forwarder.js'

/** @param {unknown} message One JSON-RPC message, written as one line. */
const write = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)

const forwarder = createForwarder({
  onNotification: write,
  endpoint: process.env.WARPCAD_MCP_ENDPOINT,
  token: process.env.WARPCAD_MCP_TOKEN,
  log: (line) => process.stderr.write(`[warpcad] ${line}\n`),
})

/** @type {Set<Promise<unknown>>} */
const inFlight = new Set()

const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  if (!line.trim()) return
  let message
  try {
    message = JSON.parse(line)
  } catch {
    process.stderr.write('[warpcad] ignored a line that is not JSON\n')
    return
  }
  const work = forwarder
    .forward(message)
    .then((replies) => {
      for (const reply of replies) write(reply)
    })
    .catch((error) => process.stderr.write(`[warpcad] ${String(error)}\n`))
    .finally(() => inFlight.delete(work))
  inFlight.add(work)
})
// When Claude Desktop closes stdin: let calls in flight finish, end the session with DELETE (a short
// timeout, `TODO/ai-067`) so the app forgets this client at once, then exit.
lines.on('close', () =>
  void Promise.allSettled([...inFlight])
    .then(() => forwarder.close())
    .finally(() => process.exit(0)),
)
