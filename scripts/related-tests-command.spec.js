// SPDX-License-Identifier: AGPL-3.0-or-later
// Guard for TODO/testing-051: `/test`'s changed scope documented `npm run test:unit -- related <files>`.
// `test:unit` is `vitest run`, so `related` was read as a file-name filter: no test files, exit 0, and a
// changed run reported green with nothing run. `related` is a Vitest subcommand and has to come first.
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const COMMANDS = fileURLToPath(new URL('../.claude/commands/', import.meta.url))
const read = (file) => readFileSync(COMMANDS + file, 'utf-8')

describe('the documented related-tests command (TODO/testing-051)', () => {
  const documented = read('test.md').match(/^\s*2\. Unit: `([^`]+)`/m)?.[1]

  it('calls the related subcommand, in one-shot mode', () => {
    expect(documented).toMatch(/^npx vitest related --run /)
    expect(documented).toContain('<changed src files>')
  })

  it('keeps the progress reporters, which a CLI --reporter flag would replace', () => {
    if (documented?.includes('--reporter')) expect(documented).toContain('./scripts/test-progress/vitest.mjs')
    expect(documented).toBeDefined()
  })

  it.each(readdirSync(COMMANDS).filter((f) => f.endsWith('.md')))('%s never passes related to an npm script', (file) => {
    expect(read(file)).not.toMatch(/npm (run )?test\S* (-- )?related\b/)
  })
})
