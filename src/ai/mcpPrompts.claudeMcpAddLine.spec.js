// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { claudeMcpAddLine } from './mcpPrompts.js'

describe('claudeMcpAddLine (TODO/ai-058)', () => {
  it('is the plain loopback line without a token', () => {
    expect(claudeMcpAddLine('http://127.0.0.1:5183/mcp')).toBe('claude mcp add --scope user --transport http warpcad http://127.0.0.1:5183/mcp')
  })
  it('adds the native token header', () => {
    expect(claudeMcpAddLine('http://127.0.0.1:5184/mcp', 'abc')).toBe('claude mcp add --scope user --transport http warpcad http://127.0.0.1:5184/mcp --header "Authorization: Bearer abc"')
  })
  it('is empty with no URL', () => {
    expect(claudeMcpAddLine('')).toBe('')
  })
})
