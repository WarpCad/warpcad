// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Plain MCP client stand-in for the live bridge's app-level spec (`e2e/ai-mcp-agent-pairing.e2e.js`,
 * `TODO/ai-023`): a real `@modelcontextprotocol/client` over Streamable HTTP. It lives in `mcp/`
 * only because that is where the SDK is installed (`mcp/package.json`); the e2e spec imports it.
 * Test scaffolding — nothing in the app or the server imports it.
 *
 * @module mcp/claudeCodeStandIn
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

/** The MCP revisions the stand-in can speak (`TODO/FIND-ai-062`). @typedef {'2026-07-28' | '2025-11-25'} StandInProtocol */

/**
 * @typedef {object} StandIn
 * @property {string | undefined} protocol The revision the connection negotiated.
 * @property {(name: string, args: Record<string, unknown>) => Promise<{ isError: boolean, text: string }>} call
 * @property {() => Promise<string[]>} toolNames
 * @property {(name: string, args?: Record<string, string>) => Promise<any>} getPrompt
 * @property {() => Promise<void>} close
 */

/**
 * Connect to the dev server's `/mcp`, as `claude mcp add --transport http` would.
 *
 * `protocol: '2026-07-28'` pins the client to that revision: `server/discover`, then a `_meta`
 * envelope and `Mcp-Method` on every POST, no session and no DELETE. A host that cannot speak it
 * fails the connect rather than falling back. `'2025-11-25'` (the default) opens with `initialize`
 * and holds an `Mcp-Session-Id`, as every client did before 2026-07-28.
 *
 * @param {string} url e.g. `http://localhost:5183/mcp`.
 * @param {{ protocol?: StandInProtocol }} [options]
 * @returns {Promise<StandIn>}
 */
export async function connectMcpClient(url, { protocol = '2025-11-25' } = {}) {
  const modern = protocol === '2026-07-28'
  const client = new Client({ name: 'mcp-client-stand-in', version: '0.0.0' }, modern ? { versionNegotiation: { mode: { pin: protocol } } } : undefined)
  const transport = new StreamableHTTPClientTransport(new URL(url))
  await client.connect(transport)
  return {
    protocol: client.getNegotiatedProtocolVersion(),
    async call(name, args) {
      const response = /** @type {any} */ (await client.callTool({ name, arguments: args }))
      return {
        isError: response.isError === true,
        text: response.content.map((/** @type {any} */ block) => block.text ?? '').join('\n'),
      }
    },
    async toolNames() {
      return (await client.listTools()).tools.map((tool) => tool.name)
    },
    async getPrompt(name, args) {
      return client.getPrompt({ name, ...(args ? { arguments: args } : {}) })
    },
    async close() {
      // DELETE first, so the host drops this session at once; a bare close() leaves it counted.
      // A 2026-07-28 client has no session to end: the host drops it after its idle window.
      if (!modern) await transport.terminateSession().catch(() => {})
      await client.close()
    },
  }
}
