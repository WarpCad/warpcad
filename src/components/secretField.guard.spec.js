// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseSfc } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

/**
 * `TODO/ui-200`: a secret field is uncontrolled and wiped through its element, and that lives in one place,
 * `composables/useTokenField.js` (`TODO/ui-187`). A component with a password input takes its field from the
 * composable and never empties an input itself, so a change to how a pasted secret is read or wiped lands once.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')

const passwordComponents = readdirSync(join(SRC, 'components'), { recursive: true })
  .filter((file) => String(file).endsWith('.vue'))
  .map((file) => join(SRC, 'components', String(file)))
  .map((path) => ({ path: relative(SRC, path), source: readFileSync(path, 'utf8') }))
  .filter(({ source }) => /type="password"/.test(source))

describe('the secret-field guard (ui-200)', () => {
  it('finds the components that take a secret', () => {
    expect(passwordComponents.map((c) => c.path).sort()).toEqual([
      'components/ai/KeySheet.vue',
      'components/storage/ConnectDialog.vue',
      'components/storage/TokenConnectDialog.vue',
    ])
  })

  it('has every password field come from useTokenField', () => {
    const missing = passwordComponents.filter(({ source }) => !/useTokenField\(/.test(source)).map((c) => c.path)
    expect(missing).toEqual([])
  })

  it('never has a component empty a password input itself', () => {
    const own = passwordComponents
      .filter(({ source }) => {
        const script = (parseSfc(source).descriptor.scriptSetup?.content ?? '') + (parseSfc(source).descriptor.script?.content ?? '')
        return /\w*[Ii]nput\w*(\.value)+\s*=\s*(''|"")/.test(script)
      })
      .map((c) => c.path)
    expect(own).toEqual([])
  })
})
