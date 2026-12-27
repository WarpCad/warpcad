// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How far Lighten's pockets move when almost nothing does (`TODO/FIND-core-169`, `docs/decisions/3d-print-analysis.md`,
 * "How far the pocket layout moves on tiny differences").
 *
 * Each part is lightened by the shipped tool once, up to its mesh. The pocket search (`topopt/asPockets.js`) then runs
 * on that one mesh several times, each with the load turned by a tiny angle ({@link TILTS}), and the pockets' peak
 * against the mesh's is compared. The mesh is held fixed, so what moves is the layout alone.
 *
 * ## Fixed before any candidate was run (2026-12-25)
 *
 * - Two sets of parts. A change is chosen on `choose` and confirmed once on `held`.
 * - The same seven tilts for every part. Each run is a process, so runs share nothing.
 * - **over**: the pockets' peak over the mesh's, percent. For the figures below a refusal without a stress (in
 *   pieces, no volume, time) counts as {@link WORST}, and nothing counts as more.
 * - **spread** of a part: the largest less the smallest over. **landing**: runs within the 10 % gate.
 * - A change is kept only when, on `choose`: the mean spread falls by a third or more; the mean of the parts' medians
 *   does not rise, and no part's median rises by more than 2 points; no fewer runs land in all; and the pocket stage is
 *   not over 25 % slower. Then on `held`: the mean spread falls, and the same three rules.
 *
 * ## What came of it
 *
 * Nothing tried is kept. Taking the correction of the optimality criteria to the power 0.35 instead of 0.5 passed on `choose`
 * (mean spread 41 to 4 points, 20 to 28 of 28 landing) and failed on `held` (6 to 13, 28 to 22 of 35, and `held-out`'s
 * median from 0 to 11 %). `held` has been looked at now: a next change needs parts of its own to be confirmed on. The
 * fixed arithmetic of `topopt/sameMaths.js` is kept under another rule, `bench/lighten-engines.mjs`'s.
 *
 * ## The second attempt, fixed before any candidate was run (2026-12-26, `TODO/FIND-core-182`)
 *
 * The same rule, with `confirm` in place of `held`: five new parts, run once on the one candidate that wins on `choose`,
 * and never tuned on. Added:
 *
 * - A change that only rounds the load, the part or the densities is not a candidate. It gives the seven tilts one
 *   answer by hiding them, and says nothing about a load turned by a little more.
 * - `corner-55` took the place of a `corner-6` with 6 mm walls after the baseline and before any candidate ran on `confirm`:
 *   its mesh was 9 % off its volume on the check's cells, so every run was refused whatever the pockets were.
 * - "Slower" is timed with nothing else of ours running: tilt 0 of every `choose` part, one at a time.
 *
 * ### What came of it
 *
 * Nothing is kept. The winner on `choose` gave each density a move limit of its own: 0.7 of it after the density turned back,
 * 1.2 after it went on, from 0.005 to 0.05. On `choose`: mean spread 31.8 to 9.9, 21 to 26 of 28 landing, 21 % slower (the
 * two-axis corner 37 %). On `confirm`: mean spread 14.5 to 1.0, 34 to 35 of 35 landing, the mean median 2.7 points lower.
 * But push-45's median rose from -29.4 to -25.2 %, and the rule allows no part more than 2 points. `confirm` has been
 * looked at now, so a next change needs parts of its own again.
 *
 * Usage: node bench/lighten-spread.mjs [--parts choose|held|confirm|all|long-z,corner,…] [--jobs 6] [--tilts 7]
 *   [--root <a checkout>] [--cache <dir>] [--json <file>] [--limit 600]
 *   `--root` runs another copy of `src/` on the same cached meshes. `--limit` is seconds a run.
 *
 * Plain Node, no browser: it says nothing about how the engines differ, which `bench/lighten-engines.mjs` measures.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, loadavg, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { deserialize, serialize } from 'node:v8'

/** @typedef {[number, number, number]} Vec3 */

/** What the load is turned by, as a share of its size. `unitLoads` keeps steps of 2⁻³², 2.3e-10. */
export const TILTS = [0, 1e-9, -1e-9, 4e-9, 1e-8, -3e-8, 1e-7]
/** The over a refusal counts as, percent, and the most any run counts as. */
export const WORST = 50
/** The gate, percent (`topopt/pocketsGate.js`). */
const GATE = 10

const LB_N = 4.4482216152605
const cuboid = (/** @type {string} */ id, /** @type {Vec3} */ size, /** @type {Vec3} */ center) => ({ id, op: 'primitive.cuboid', name: id, params: { size, center } })
const box = (/** @type {Vec3} */ size) => [cuboid('part', size, [0, 0, size[2] / 2])]
const union = (/** @type {any[]} */ ...parts) => [...parts, { id: 'whole', op: 'boolean.union', name: 'Whole', target: parts[0].id, operands: parts.slice(1).map(({ id }) => id), consumes: parts.map(({ id }) => id) }]
const down = (/** @type {number} */ n) => /** @type {Vec3} */ ([0, 0, -n])

/**
 * @typedef {object} Part
 * @property {any[]} records
 * @property {string} held
 * @property {string} loaded
 * @property {Vec3} forceN
 * @property {Vec3} tilt The way the load is turned: in the plane of the cuts, or a cut along it would be refused.
 * @property {string[]} keep
 * @property {number} fraction
 * @property {Vec3} build
 */

/** Held at -x, loaded at +x, printed as it sits, unless it says otherwise. */
const long = { held: 'minusX', loaded: 'plusX', keep: ['minusX'], fraction: 0.4, build: /** @type {Vec3} */ ([0, 0, 1]), tilt: /** @type {Vec3} */ ([1, 0, 0]) }

/** @type {Record<string, Part>} */
export const PARTS = {
  // The finding's block; `perf-014`'s long-z.
  'long-z': { ...long, records: box([60, 20, 30]), forceN: down(50 * LB_N) },
  'slab-edge': { ...long, records: box([120, 10, 60]), forceN: down(200 * LB_N), build: [0, 1, 0] },
  // `TODO/FIND-core-170`'s.
  'held-out-push': { ...long, records: box([50, 20, 30]), forceN: [-100, 0, -150], tilt: [0, 0, 1] },
  // `core-156`'s, as are post's shape and load. Three 5 mm walls, 50 mm square, meeting at a corner: cut along two axes.
  corner: {
    ...long,
    records: union(cuboid('back', [5, 50, 50], [2.5, 25, 25]), cuboid('floor', [50, 50, 5], [25, 25, 2.5]), cuboid('cheek', [50, 5, 50], [25, 2.5, 25])),
    forceN: down(150),
  },
  // Held out: not looked at while a change was chosen.
  'held-out-tall': { ...long, records: box([65, 20, 40]), forceN: [80, 0, -180] },
  'held-out': { ...long, records: box([70, 20, 35]), forceN: down(150) },
  pull: { ...long, records: box([80, 30, 10]), forceN: [200 * LB_N, 0, 0], tilt: [0, 1, 0] },
  post: {
    ...long,
    records: union(cuboid('base', [60, 30, 12], [0, 0, 6]), cuboid('post', [14, 18, 32], [-15, 4, 26])),
    held: 'minusZ',
    loaded: 'plusZ',
    keep: ['minusZ'],
    forceN: [150, 0, 0],
    tilt: [0, 0, 1],
  },
  // The firm one: 3 pockets, far under the mesh.
  block: { ...long, records: box([60, 20, 30]), held: 'plusY', loaded: 'minusY', keep: ['plusY', 'plusZ'], forceN: down(50 * LB_N), tilt: [0, 1, 0] },
  // Held out for `core-182`: chosen by shape alone, before any of them was run.
  'block-55': { ...long, records: box([55, 20, 28]), forceN: down(180) },
  'slab-90': { ...long, records: box([90, 12, 45]), forceN: down(500), build: [0, 1, 0] },
  'push-45': { ...long, records: box([45, 18, 32]), forceN: [-80, 0, -160], tilt: [0, 0, 1] },
  'corner-55': {
    ...long,
    records: union(cuboid('back', [5, 45, 45], [2.5, 22.5, 22.5]), cuboid('floor', [55, 45, 5], [27.5, 22.5, 2.5]), cuboid('cheek', [55, 5, 45], [27.5, 2.5, 22.5])),
    forceN: down(150),
  },
  'side-50': { ...long, records: box([50, 24, 30]), held: 'plusY', loaded: 'minusY', keep: ['plusY', 'plusZ'], forceN: down(200), tilt: [0, 1, 0] },
}
/** The sets the criterion above names. */
export const SETS = { choose: ['long-z', 'slab-edge', 'held-out-push', 'corner'], held: ['held-out-tall', 'held-out', 'pull', 'post', 'block'], confirm: ['block-55', 'slab-90', 'push-45', 'corner-55', 'side-50'] }

/**
 * The problem the shipped tool hands its pocket search, taken from the message to the worker.
 *
 * @param {string} name
 * @param {string} root A checkout.
 * @returns {Promise<any>}
 */
export async function pocketProblemOf(name, root) {
  const from = (/** @type {string} */ path) => import(pathToFileURL(join(root, 'src', path)).href)
  const [{ createDocument }, { optimiseLighten }, { setAnalysisClientDependencies }, { createAnalysisRunner }] = await Promise.all([
    from('core/document.js'),
    from('ai/tools/lighten.js'),
    from('core/analysis/analysisClient.js'),
    from('core/analysis/analysisJob.js'),
  ])
  /** @type {any} */
  let found = null
  setAnalysisClientDependencies({
    makeWorker: () => {
      /** @type {((event: any) => void)[]} */
      const heard = []
      const answer = (/** @type {any} */ data) => void setTimeout(() => heard.forEach((listener) => listener({ data })), 0)
      const runner = createAnalysisRunner(answer)
      return /** @type {any} */ ({
        addEventListener: (/** @type {string} */ type, /** @type {any} */ listener) => type === 'message' && heard.push(listener),
        terminate() {},
        postMessage(/** @type {any} */ message) {
          if (message.pockets === undefined) return runner.handle(message)
          found = structuredClone(message.pockets)
          answer({ id: message.id, done: true, solution: { ok: false, code: 'cancelled', reason: 'Only the problem was wanted.' } })
        },
      })
    },
  })
  const { records, held, loaded, forceN, keep, fraction, build } = PARTS[name]
  const document = createDocument()
  document.appendAll(records, { origin: 'local' })
  const outcome = optimiseLighten(
    document,
    { ids: [document.bodies()[0].id], fixed: [{ side: held }], loads: [{ side: loaded, force: { value: Math.hypot(...forceN), unit: 'N' }, direction: forceN }], keep: keep.map((side) => ({ side })), target: { volumeFraction: fraction }, material: 'pla', buildDirection: build },
    { byHand: true },
  )
  const landed = 'error' in outcome ? outcome : await outcome.pending
  if (found === null) throw new Error(`${name}: ${/** @type {any} */ (landed).error ?? 'the pocket search was never asked for'}`)
  return found
}

/** The problem with its load turned. @param {any} problem @param {Vec3} way @param {number} tilt */
export function tilted(problem, way, tilt) {
  return {
    ...problem,
    loads: problem.loads.map((/** @type {any} */ load) => {
      const size = Math.max(...load.forceN.map(Math.abs))
      return { ...load, forceN: load.forceN.map((/** @type {number} */ f, /** @type {number} */ a) => f + size * tilt * way[a]) }
    }),
  }
}

/**
 * A search's answer in one row.
 *
 * @param {any} answer @param {number} seconds
 */
export function rowOf(answer, seconds) {
  const over = answer.ok ? (answer.stress.clearMpa / answer.meshStress.clearMpa - 1) * 100 : (answer.overPercent ?? null)
  return {
    lands: answer.ok,
    code: answer.ok ? null : answer.code,
    reason: answer.ok ? null : answer.reason,
    over,
    pockets: answer.ok ? answer.pockets : null,
    outline: answer.ok ? createHash('sha256').update(JSON.stringify(answer.cut)).digest('hex').slice(0, 10) : null,
    tried: answer.tried?.map((/** @type {any} */ { axis, then, clearMpa, code }) => `${axis}${then ?? ''}:${clearMpa === undefined ? code : clearMpa.toPrecision(5)}`).join(' '),
    layoutS: answer.seconds?.layout ?? 0,
    seconds,
  }
}

const capped = (/** @type {{ over: number | null }} */ { over }) => (over === null ? WORST : Math.min(WORST, over))
const medianOf = (/** @type {number[]} */ values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
const mean = (/** @type {number[]} */ values) => values.reduce((sum, value) => sum + value, 0) / values.length

/** A part's figures over its runs. @param {any[]} rows */
export function figuresOf(rows) {
  const values = rows.map(capped)
  return {
    median: medianOf(values),
    spread: Math.max(...values) - Math.min(...values),
    lands: rows.filter(({ lands }) => lands).length,
    runs: rows.length,
    outlines: new Set(rows.map(({ outline, over, code }) => outline ?? `${code} ${over}`)).size,
    seconds: medianOf(rows.map(({ seconds }) => seconds)),
  }
}

/** @param {string} flag @param {string} fallback */
function flagOf(flag, fallback) {
  const at = process.argv.indexOf(`--${flag}`)
  return at < 0 ? fallback : process.argv[at + 1]
}

/** Run this file again for one thing; its last line is the answer. @param {string[]} args @param {number} limitS @returns {Promise<any>} */
function child(args, limitS) {
  return new Promise((done, fail) => {
    let late = false
    const made = spawn(process.execPath, [fileURLToPath(import.meta.url), ...args], { stdio: ['ignore', 'pipe', 'inherit'] })
    let said = ''
    const timer = setTimeout(() => { late = true; made.kill() }, limitS * 1000)
    made.stdout.on('data', (chunk) => (said += chunk))
    made.on('close', () => {
      clearTimeout(timer)
      const last = said.trim().split('\n').at(-1) ?? ''
      if (last.startsWith('{')) return done(JSON.parse(last))
      if (!late) return fail(new Error(`${args.join(' ')} gave no answer`))
      done({ lands: false, code: 'limit', reason: `No answer in ${limitS} s.`, over: null, pockets: null, outline: null, layoutS: 0, seconds: limitS })
    })
  })
}

async function main() {
  const here = resolve(fileURLToPath(import.meta.url), '../..')
  const root = resolve(flagOf('root', here))
  const cache = flagOf('cache', join(tmpdir(), 'lighten-spread'))
  const fileOf = (/** @type {string} */ name) => join(cache, `${name}.bin`)
  mkdirSync(cache, { recursive: true })

  const making = flagOf('make', '')
  if (making !== '') {
    writeFileSync(fileOf(making), serialize(await pocketProblemOf(making, root)))
    console.log('{}')
    return
  }
  const one = flagOf('one', '')
  if (one !== '') {
    const { lightenAsPockets } = await import(pathToFileURL(join(root, 'src/core/analysis/topopt/asPockets.js')).href)
    const problem = tilted(deserialize(readFileSync(fileOf(one))), PARTS[one].tilt, Number(flagOf('tilt', '0')))
    const start = performance.now()
    const answer = await lightenAsPockets(problem)
    console.log(JSON.stringify(rowOf(answer, (performance.now() - start) / 1000)))
    return
  }

  const asked = flagOf('parts', 'choose')
  const names = asked === 'all' ? Object.values(SETS).flat() : (SETS[/** @type {keyof typeof SETS} */ (asked)] ?? asked.split(','))
  for (const name of names) if (PARTS[name] === undefined) throw new Error(`no part ${name}: ${Object.keys(PARTS).join(', ')}, choose, held, confirm or all`)
  const limitS = Number(flagOf('limit', '600'))
  const tilts = TILTS.slice(0, Number(flagOf('tilts', String(TILTS.length))))
  /** @type {Record<string, any[]>} */
  const rows = Object.fromEntries(names.map((name) => [name, []]))
  /** @param {(() => Promise<void>)[]} tasks */
  const together = async (tasks) => {
    let next = 0
    await Promise.all(Array.from({ length: Math.max(1, Number(flagOf('jobs', '6'))) }, async () => { while (next < tasks.length) await tasks[next++]() }))
  }
  // The meshes are always this checkout's own, so another root is held to the same ones.
  await together(names.filter((name) => !existsSync(fileOf(name))).map((name) => async () => void (await child(['--make', name, '--cache', cache], limitS))))
  await together(
    tilts.flatMap((tilt, i) =>
      names.map((name) => async () => {
        rows[name][i] = { tilt, ...(await child(['--one', name, '--tilt', String(tilt), '--root', root, '--cache', cache], limitS)) }
        console.error(`${name} ${tilt}: ${rows[name][i].lands ? `${rows[name][i].pockets} pockets` : rows[name][i].code} ${rows[name][i].over?.toFixed(2) ?? ''} (${rows[name][i].seconds.toFixed(0)} s)`)
      }),
    ),
  )
  const json = flagOf('json', '')
  if (json !== '') writeFileSync(json, JSON.stringify({ root, tilts, rows }, null, 1))

  console.log(`# lighten-spread, ${new Date().toISOString().slice(0, 10)}, Node ${process.version}, ${cpus()[0].model}, load ${loadavg()[0].toFixed(1)}\n`)
  console.log(`| part | ${tilts.map((tilt) => tilt.toExponential(0)).join(' | ')} | median | spread | lands | outlines | s |`)
  console.log(`|---|${tilts.map(() => '---|').join('')}---|---|---|---|---|`)
  const all = names.map((name) => figuresOf(rows[name]))
  for (const [i, name] of names.entries()) {
    const { median, spread, lands, runs, outlines, seconds } = all[i]
    const cells = rows[name].map(({ over, code, pockets }) => (over === null ? code : `${over.toFixed(1)}${pockets === null ? ' mesh' : ` (${pockets})`}`))
    console.log(`| ${name} | ${cells.join(' | ')} | ${median.toFixed(1)} | ${spread.toFixed(1)} | ${lands}/${runs} | ${outlines} | ${seconds.toFixed(0)} |`)
  }
  const total = (/** @type {'lands' | 'runs'} */ key) => all.reduce((sum, part) => sum + part[key], 0)
  console.log(`\nMean median ${mean(all.map(({ median }) => median)).toFixed(1)}, mean spread ${mean(all.map(({ spread }) => spread)).toFixed(1)}, lands ${total('lands')}/${total('runs')}, mean ${mean(all.map(({ seconds }) => seconds)).toFixed(0)} s.`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
