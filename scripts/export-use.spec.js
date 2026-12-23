// SPDX-License-Identifier: AGPL-3.0-or-later
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * `TODO/core-131`: no named export under `src/` or `mcp/` that no code uses. An export that only
 * specs call reads as coverage of the app while the app never reaches it, and keeps a signature
 * alive for the type checker and the JSDoc rule. Delete it with its spec cases, unexport it when the
 * module uses it internally, or wire it in if it was meant to be called.
 *
 * A name counts as used when it appears as a word in a code file other than its own declaration:
 * elsewhere in the file that defines it, or in any other file of `src`, `mcp`, `scripts`, `bench`,
 * `e2e` or the repository root. Specs, stories and `__fixtures__` do not count, so a name only
 * specs mention is flagged. An export the module uses internally is a different thing (an exported
 * constant a spec pins, say) and is not this guard's business.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Exports that stay on purpose. `keywordsOf` and `planJoint` say in their own docs that they are
 * exported for specs; the `set…Dependencies` and `reset…` functions are the documented test seams.
 */
const ALLOWED_NAMES = new Set(['keywordsOf', 'planJoint'])
const ALLOWED_PATTERN = /^(set\w*Dependencies|reset\w*)$/

/**
 * Exports that stay although no code reads them, each with the reason. Test seams that do not fit the
 * pattern above, and tables a spec pins to a source of truth (a breakpoint to its CSS, a list of
 * contexts to loop over). Deleting one would drop a check, so a new entry needs a reason here.
 */
const ALLOWED_WITH_REASON = new Map([
  ['clearResultFields', 'seam: specs empty the result-field registry between cases (render-012); ai-080 adds callers'],
  ['releaseResultField', 'seam: a spec pins that a released handle reads back null (render-012); ai-080 adds callers'],
  ['tonnePerMm3ToGPerCm3', 'unit conversion for list_print_materials (ai-077); core-136 adds no caller'],
  ['solveFrame', 'entry point for analyse_frame (ai-079, ready next); core-138 adds no caller'],
  ['surfaceNodesNearPoint', 'load and support lookup for core-141 and ai-080; core-140 adds no caller'],
  ['surfaceNodesOnFace', 'load and support lookup for core-141 and ai-080; core-140 adds no caller'],
  ['creepAllowable', 'sustained-load allowable for the strength-check tool (ai-078); core-144 adds no caller'],
  ['fatigueLife', 'fatigue life band for the strength-check tool (ai-078); core-144 adds no caller'],
  ['solveThermalBlock', 'block entry the validation corpus runs by name (thermal.json); core-145 adds no code caller'],
  ['planformFromSketchParams', 'reads a wing planform from its sketch and loft parameters; the wing tool (ai-082) adds the caller, core-146 adds none'],
  ['planformFromSections', 'reads a wing planform from sections cut with core-135; the wing tool (ai-082) adds the caller, core-146 adds none'],
  ['wingLoads', 'entry the validation corpus runs by name (aero.json); the wing tool (ai-082) adds the caller, core-146 adds none'],
  ['thermalSolutionTransferables', 'buffers of a thermal solution for postMessage; the thermal worker job (ai-080) adds the caller'],
  ['SEA_WATER_DENSITY_KG_M3', 'default water density for the hull tool (ai-083); core-147 adds no caller'],
  ['rightingArmCurve', 'GZ curve for the hull tool (ai-083); core-147 adds no caller'],
  ['stopTheme', 'seam: specs stop the theme listener between cases'],
  ['setWrittenTargetsStorage', 'seam: specs swap the storage the written-target list reads'],
  ['SHORTHAND_GEAR_ALIASES', 'table a spec pins to the documented shorthand'],
  ['WORM_MAX_STARTS', 'limit a spec pins to WORM_LIMITS'],
  ['GIST_MESSAGE_CONTEXTS', 'list a spec loops over so every context has a message'],
  ['SNIPPET_MESSAGE_CONTEXTS', 'list a spec loops over so every context has a message'],
  ['NUT_PARAMS', 'list a spec pins to the thread parameters'],
  ['WOOD_FIT_CLASSES', 'list a spec pins to the table'],
  ['STORAGE_FULL_MESSAGE', 'wording a spec pins'],
  ['STORAGE_UNAVAILABLE_MESSAGE', 'wording a spec pins'],
  ['PANE_MIN_WIDTH_PX', 'limit a spec pins to the layout'],
  ['BREAKPOINT_NARROW_HEADER', 'breakpoint a spec pins to the CSS'],
  ['BREAKPOINT_PHONE_COMPACT', 'breakpoint a spec pins to the CSS'],
  ['BREAKPOINT_WIDE_HEADER', 'breakpoint a spec pins to the CSS'],
])

/** Modules that exist for the style specs alone: their whole export list is test support. */
const TEST_SUPPORT_MODULES = new Set(['src/styles/cssTokens.js', 'src/styles/guardScan.js'])

/** Directories that hold the exports under guard. */
const GUARDED = ['src', 'mcp']
/** Directories read for uses. */
const SCANNED = ['src', 'mcp', 'e2e', 'scripts', 'bench']
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git'])

/**
 * @param {string} path Absolute path.
 * @returns {boolean} True for a spec, a story, an e2e spec or a fixture: test support, not a use by the app.
 */
function isTestSupport(path) {
  return /\.(spec|test|e2e|stories|story)\.[mc]?js$/.test(path) || /\.stories?\./.test(path) || path.includes('/__fixtures__/')
}

/**
 * @param {string} dir
 * @param {string[]} [out]
 * @returns {string[]} Absolute paths of every file under `dir`, `node_modules` skipped.
 */
function walk(dir, out = []) {
  let names
  try {
    names = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of names) {
    if (SKIPPED_DIRS.has(name)) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

/**
 * @param {string} text Source text of a module.
 * @returns {string[]} The named exports it declares (not `default`).
 */
export function namedExportsOf(text) {
  const names = []
  for (const m of text.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) names.push(m[1])
  for (const m of text.matchAll(/^export\s*\{([^}]*)\}(?!\s*from)/gm)) {
    for (const part of m[1].split(',')) {
      const alias = part.trim().split(/\s+as\s+/).pop()
      if (alias && alias !== 'default') names.push(alias)
    }
  }
  return names
}

/**
 * @param {string} text
 * @param {string} name
 * @returns {number} How many times `name` appears in `text` as a word.
 */
function wordCount(text, name) {
  return text.match(new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g'))?.length ?? 0
}

/**
 * @param {Map<string, Set<string>>} usedIn Identifier to the code files that mention it.
 * @param {Map<string, { names: string[], text: string }>} exportsOf Defining file to its named exports and its text.
 * @returns {string[]} `path: name` for every export no code uses.
 */
export function unusedExports(usedIn, exportsOf) {
  const found = []
  for (const [file, { names, text }] of exportsOf) {
    for (const name of names) {
      if (ALLOWED_NAMES.has(name) || ALLOWED_PATTERN.test(name) || ALLOWED_WITH_REASON.has(name)) continue
      if ([...(usedIn.get(name) ?? [])].some((f) => f !== file)) continue
      // The declaration is one mention; `export { name }` is a second.
      const declared = new RegExp(`^export\\s*\\{[^}]*(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'm').test(text) ? 2 : 1
      if (wordCount(text, name) > declared) continue
      found.push(`${relative(ROOT, file)}: ${name}`)
    }
  }
  return found.sort()
}

/** @returns {string[]} `path: name` for every unused export under `src/` and `mcp/`. */
function scan() {
  const usedIn = new Map()
  const exportsOf = new Map()
  const files = SCANNED.flatMap((top) => walk(join(ROOT, top)))
  for (const name of readdirSync(ROOT)) if (/\.(m?js)$|^index\.html$/.test(name)) files.push(join(ROOT, name))
  for (const file of files) {
    if (!/\.(js|mjs|vue|html)$/.test(file) || isTestSupport(file) || TEST_SUPPORT_MODULES.has(relative(ROOT, file))) continue
    const text = readFileSync(file, 'utf8')
    for (const id of new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      if (!usedIn.has(id)) usedIn.set(id, new Set())
      usedIn.get(id).add(file)
    }
    const rel = relative(ROOT, file)
    if (GUARDED.some((g) => rel.startsWith(`${g}/`)) && /\.m?js$/.test(file)) {
      const names = namedExportsOf(text)
      if (names.length) exportsOf.set(file, { names, text })
    }
  }
  return unusedExports(usedIn, exportsOf)
}

describe('named exports under src/ and mcp/', () => {
  it('flags an export nothing else mentions and spares one used elsewhere or inside', () => {
    const file = join(ROOT, 'src/a.js')
    const text = 'export function used() {}\nexport function lonely() {}\nexport const inner = 1\nconst x = inner + 1\nexport { listed }\nfunction listed() {}\nlisted()\n'
    const exportsOf = new Map([[file, { names: ['used', 'lonely', 'inner', 'listed'], text }]])
    const usedIn = new Map([['used', new Set([file, join(ROOT, 'src/b.js')])]])
    expect(unusedExports(usedIn, exportsOf)).toEqual(['src/a.js: lonely'])
  })

  it('reads plain, async and braced export forms', () => {
    const text = 'export function a() {}\nexport async function b() {}\nexport const c = 1\nexport { d, e as f }\nexport default g\n'
    expect(namedExportsOf(text)).toEqual(['a', 'b', 'c', 'd', 'f'])
  })

  it('has none that no code uses', () => {
    expect(scan()).toEqual([])
  })
})
