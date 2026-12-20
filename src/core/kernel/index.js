// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The geometry kernel adapter's public entry point.
 *
 * Everything outside `src/core/kernel/` talks to the kernel through this module and
 * never imports `@jscad/modeling` directly — that indirection is what keeps the
 * kernel swappable if the Library-decisions health check ever has to revisit it
 * (`CLAUDE.md`, Project Structure).
 *
 * What lives here is the **fold**: `evaluate(records)` replays an ordered array of
 * plain-JSON op records into geometry, exactly as `Initial design.md` §3 describes,
 * and it is the same fold a composite recipe's expansion replays through (§4). That
 * sameness is the load-bearing property of the composite/native split — a
 * `hardware.bolt` line and the eleven primitive/transform/boolean records it expands
 * into are not two evaluation paths, they are one path called twice.
 *
 * This module is framework-free and synchronous, and it stays that way: the worker RPC
 * that keeps kernel work off the main thread (`CLAUDE.md`, Architecture) *wraps* it
 * rather than changing it — `./evaluation.worker.js` runs this same code on the other
 * side of a `postMessage`, so there is one fold, never two. What goes through that RPC so
 * far is recorded in `docs/decisions/kernel-evaluation-worker.md` (`TODO/core-029`: the
 * per-body measurement unions; `TODO/core-030`: the document fold itself).
 *
 * @module core/kernel
 */

import { add, combine, createGroup, isGroup, markSeparateParts, toGeom3 } from './group.js'
import { boltSpecs } from './tables/bolt-specs.js'
import { nutSpecs } from './tables/nut-specs.js'
import { screwSpecs } from './tables/screw-specs.js'
import { washerSpecs } from './tables/washer-specs.js'
import { bearingSpecs } from './tables/bearing-specs.js'
import { FIT_CLEARANCE_MM } from './tables/fit-clearances.js'
import { fastenerSpecs } from './tables/fastener-specs.js'
import { assertOperandCount, getEntry, lookupEntry, registry } from './registry.js'
import { LEGACY_POLICY } from './tessellation.js'

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('./group.js').Group} Group */
/** @typedef {import('./registry.js').OpRecord} OpRecord */
/** @typedef {import('./registry.js').RegistryEntry} RegistryEntry */

/**
 * @typedef {object} EvaluateOptions
 * @property {Readonly<Record<string, RegistryEntry>>} [registry] Op catalogue;
 *   defaults to the real one.
 * @property {Record<string, any>} [tables] Size tables handed to composite recipes.
 * @property {string} [name] Label for the resulting group, used in error messages.
 * @property {{ byId?: Map<string, Geom3 | Group>, group?: Group }} [initial] Prior
 *   fold state to continue from — lets a caller (e.g. `src/core/replay.js`'s
 *   per-action document fold) evaluate one more record against ids an earlier
 *   `evaluate` call already produced, without re-running the whole history. Copied,
 *   never mutated in place, so the caller's own `byId`/`group` stay untouched.
 *   Applies to *these* records only — a composite record's recipe always expands
 *   against an empty fold, never against this scene (TODO/core-020).
 * @property {FoldCache | null} [cache] Reuse a record's value when it is folded again
 *   against the very same inputs (TODO/core-031) — see {@link FoldCache}. Omitted or
 *   `null`: every record builds, as it always did.
 * @property {import('./tessellation.js').TessellationPolicy} [policy] The design
 *   resolution every curve without an explicit `segments` is faceted at
 *   (TODO/core-035), handed to each native build and carried into every composite's
 *   expansion. Omitted: `legacy`, the old fixed 32 — so every caller that predates it
 *   folds byte-identically.
 * @property {boolean} [exactBooleans] Run the three `boolean.*` ops on their operands exactly
 *   as built, without the flush rule (`TODO/FIND-core-111`, `flush.js`). The fold sets it on a
 *   built-in recipe's expansion, whose records are the recipe author's own geometry at exact
 *   dimensions (a hinge pin's 4.3 µm facet clearance is deliberate). A user part's expansion
 *   is the user's own records, so it inherits the caller's setting. Omitted: the rule applies.
 */

/**
 * @typedef {object} CachedBuild
 * @property {string} json The record as JSON when it was built, so an object mutated
 *   in place after the fact can never be served its old value.
 * @property {readonly unknown[]} inputs The operand values it resolved to, by identity.
 * @property {readonly (string | undefined)[]} pieces Each operand's `pieces` address.
 * @property {Readonly<Record<string, RegistryEntry>>} registry
 * @property {RegistryEntry} entry The entry it was built by (`TODO/core-037`). Part of the
 *   key because a runtime `user.*` entry can be re-registered under the same op with a
 *   different definition while the registry object itself stays the same; `userPart.js`
 *   hands out a new entry object exactly when the expansion would differ.
 * @property {Record<string, any>} tables
 * @property {import('./tessellation.js').TessellationPolicy} policy The resolution it
 *   was built at (TODO/core-035). Part of the key: the same record at another
 *   resolution is different geometry, so a hit under one must never serve the other.
 * @property {Geom3 | Group} value
 * @property {Geom3} [part] A Group value's `combine()`d solid — what adding it to the
 *   fold's group under its `name` stores — kept once computed, because that union
 *   (not the build) was most of a cached re-fold on a composite-heavy scene.
 */

/**
 * A record's last successful build, keyed by the record object (TODO/core-031).
 *
 * A build is a pure function of the record, the operand values it resolves and the
 * registry/tables it runs against; geometry values are immutable (`applyAction` and
 * this fold only ever make new ones). So when a re-fold meets the same record object,
 * with identical JSON, resolving to the **identical** operand objects, under the same
 * registry, tables and resolution policy (TODO/core-035), the cached value is exactly
 * what building again would return —
 * and a record downstream of a changed one sees a new operand object and rebuilds. A
 * build that throws is never cached. A `WeakMap`, so a record nothing holds any more
 * takes its value with it.
 *
 * @typedef {WeakMap<object, CachedBuild>} FoldCache
 */

/**
 * What `add(group, value, name)` stores for a cached build: the value itself, or for
 * a Group, its combined solid — computed at most once per cache entry. Identical to
 * what `add` computes from the Group, since `combine` is a pure function of it.
 *
 * @param {CachedBuild} cached
 * @returns {Geom3}
 */
function partOf(cached) {
  if (!isGroup(cached.value)) return /** @type {Geom3} */ (cached.value)
  if (cached.part === undefined) cached.part = combine(cached.value)
  return cached.part
}

/**
 * Add a named record's value to the fold's scene group. A group-valued body goes in **lazily**
 * (`TODO/io-024`): its combined solid is computed the first time the scene group's part is read,
 * through {@link partOf}, so it is still computed at most once per cache entry and is the same
 * object every time. Nothing in the app reads it, and a 29-part imported model took 0.4 s to
 * union on the main thread at every drop and load.
 *
 * @param {Group} group
 * @param {{ value: Geom3 | Group, part?: Geom3 }} built A cache entry, or a holder for a fresh value.
 * @param {OpRecord} record Named.
 * @returns {Group}
 */
function addToScene(group, built, record) {
  const name = /** @type {string} */ (record.name)
  if (!isGroup(built.value)) return add(group, /** @type {Geom3} */ (built.value), name, partOptions(record))
  return add(group, built.value, name, { ...partOptions(record), lazy: () => partOf(/** @type {CachedBuild} */ (built)) })
}

/**
 * What a named record passes to `add()` beyond its value: `hidden`, and the part colour
 * that rides alongside it (TODO/core-026). One helper so the cached and fresh-build
 * paths cannot drift apart — a colour that only survived one of them is exactly the
 * silent-drop this task exists to stop.
 *
 * @param {OpRecord} record
 * @returns {{ hidden: boolean, color?: number, colorAlpha?: number }}
 */
function partOptions(record) {
  return {
    hidden: record.hidden === true,
    ...(record.color !== undefined ? { color: record.color } : {}),
    ...(record.colorAlpha !== undefined ? { colorAlpha: record.colorAlpha } : {}),
  }
}

/**
 * @param {CachedBuild | undefined} cached
 * @param {string} json
 * @param {readonly unknown[]} inputs
 * @param {readonly (string | undefined)[]} pieces
 * @param {Readonly<Record<string, RegistryEntry>>} ops
 * @param {RegistryEntry} entry
 * @param {Record<string, any>} tables
 * @param {import('./tessellation.js').TessellationPolicy} policy
 * @returns {cached is CachedBuild}
 */
function cacheHit(cached, json, inputs, pieces, ops, entry, tables, policy) {
  if (cached === undefined) return false
  if (cached.registry !== ops || cached.entry !== entry || cached.tables !== tables || cached.json !== json) return false
  // TODO/core-035: policies are one frozen object per resolution, so identity is equality.
  if (cached.policy !== policy) return false
  if (cached.inputs.length !== inputs.length) return false
  for (let index = 0; index < inputs.length; index += 1) {
    if (cached.inputs[index] !== inputs[index] || cached.pieces[index] !== pieces[index]) return false
  }
  return true
}

/**
 * One build a fold made, as {@link recordingFoldCache} saw it: the record's id, its JSON, the
 * operand values it resolved (by identity) and the value it built.
 *
 * @typedef {object} RecordedBuild
 * @property {string} id
 * @property {string} json
 * @property {readonly unknown[]} inputs
 * @property {readonly (string | undefined)[]} pieces
 * @property {Geom3 | Group} value
 */

/**
 * A fold cache that also remembers every build put into it (`TODO/FIND-core-123`): what the
 * shared-project worker folds with, so it can hand each record's value back to the main thread.
 * Only records with an id are remembered (a value is addressed by its id); later builds of the
 * same id are kept too, in order.
 *
 * @returns {{ cache: FoldCache, builds: () => RecordedBuild[] }}
 */
export function recordingFoldCache() {
  /** @type {FoldCache} */
  const inner = new WeakMap()
  /** @type {RecordedBuild[]} */
  const builds = []
  const cache = /** @type {FoldCache} */ (/** @type {unknown} */ ({
    /** @param {object} record */
    get: (record) => inner.get(record),
    /** @param {object} record @param {CachedBuild} built */
    set(record, built) {
      inner.set(record, built)
      const id = /** @type {{ id?: unknown }} */ (record).id
      if (typeof id === 'string') builds.push({ id, json: built.json, inputs: built.inputs, pieces: built.pieces, value: built.value })
      return cache
    },
    /** @param {object} record */
    has: (record) => inner.has(record),
    /** @param {object} record */
    delete: (record) => inner.delete(record),
  }))
  return { cache, builds: () => builds }
}

/**
 * A build made elsewhere — in the shared-project worker — offered to this thread's fold
 * (`TODO/FIND-core-123`). `inputs` and `value` are this thread's objects (unpacked once, so two
 * seeds that shared a value there share one here).
 *
 * @typedef {object} FoldSeed
 * @property {string} id
 * @property {string} json
 * @property {readonly unknown[]} inputs
 * @property {readonly (string | undefined)[]} pieces
 * @property {Geom3 | Group} value
 */

/**
 * A fold cache that, when `base` has nothing for a record, offers the build another thread made
 * for the record with the same id and the same JSON (`TODO/FIND-core-123`).
 *
 * The offer is an ordinary {@link CachedBuild} on this thread's registry, tables and the given
 * resolution policy, so {@link cacheHit} still decides: it is taken only when the record resolves
 * to the **identical** operand objects the seed names — which is true exactly when everything
 * upstream was taken from the seeds as well. A record that differs from what the other thread
 * built (other JSON, other operands, another resolution, an op `seedable` turns down) misses, and
 * builds here as it always did. A seed is never served stale; at worst it is not used.
 *
 * @param {FoldCache | null} base Where builds are kept, and looked up first. `null`: a fresh one.
 * @param {readonly FoldSeed[]} seeds
 * @param {{ policy: import('./tessellation.js').TessellationPolicy, seedable?: (op: string) => boolean }} options
 *   `policy`: the resolution the fold runs at. `seedable`: whether a seed may be offered for an op.
 * @returns {FoldCache}
 */
export function seededFoldCache(base, seeds, options) {
  /** @type {FoldCache} */
  const inner = base ?? new WeakMap()
  /** @type {Map<string, FoldSeed[]>} */
  const byId = new Map()
  for (const seed of seeds) {
    const list = byId.get(seed.id)
    if (list === undefined) byId.set(seed.id, [seed])
    else list.push(seed)
  }
  const seedable = options.seedable ?? (() => true)

  /**
   * @param {object} record
   * @returns {CachedBuild | undefined}
   */
  function offer(record) {
    const { id, op } = /** @type {{ id?: unknown, op?: unknown }} */ (record)
    if (typeof id !== 'string' || typeof op !== 'string' || !seedable(op)) return undefined
    const candidates = byId.get(id)
    if (candidates === undefined) return undefined
    const json = JSON.stringify(record)
    /** @type {FoldSeed | undefined} */
    let seed
    for (let index = candidates.length - 1; index >= 0 && seed === undefined; index -= 1) {
      if (candidates[index].json === json) seed = candidates[index]
    }
    const entry = seed === undefined ? undefined : lookupEntry(op, registry)
    if (seed === undefined || entry === undefined) return undefined
    return { json, inputs: seed.inputs, pieces: seed.pieces, registry, entry, tables: DEFAULT_TABLES, policy: options.policy, value: seed.value }
  }

  const cache = /** @type {FoldCache} */ (/** @type {unknown} */ ({
    /**
     * `TODO/FIND-core-129`: an offer is kept in `inner` as it is handed out. The fold calls `set`
     * only after a build, so a seed it takes would otherwise leave `inner` with nothing for the
     * record, and the next re-fold of a document loaded from seeds — which reads `inner` alone —
     * would build every row again. Kept, it is an ordinary entry: {@link cacheHit} still decides,
     * against the operand objects it names, and a fold that builds the record instead replaces it.
     *
     * @param {object} record
     */
    get(record) {
      const own = inner.get(record)
      if (own !== undefined) return own
      const offered = offer(record)
      if (offered !== undefined) inner.set(record, offered)
      return offered
    },
    /** @param {object} record @param {CachedBuild} built */
    set(record, built) {
      inner.set(record, built)
      return cache
    },
    /** @param {object} record */
    has: (record) => inner.has(record),
    /** @param {object} record */
    delete: (record) => inner.delete(record),
  }))
  return cache
}

/** The ops whose result can be built off the main thread and handed in (`TODO/core-079`). */
export const PREBUILT_BOOLEAN_OPS = Object.freeze(['boolean.union', 'boolean.subtract', 'boolean.intersect'])

/**
 * @typedef {object} PrebuiltBoolean
 * @property {string} op
 * @property {readonly unknown[]} operands The operand values it was built from, by identity.
 * @property {readonly (string | undefined)[]} pieces Each operand's `pieces` address.
 * @property {Geom3} value
 */

/**
 * Booleans built elsewhere, by their first operand's value (`TODO/core-079`).
 *
 * @type {WeakMap<object, PrebuiltBoolean[]>}
 */
const prebuiltBooleans = new WeakMap()

/**
 * Hand the fold a boolean the evaluation worker built (`TODO/core-079`): the next fold of a
 * `boolean.*` record over these **identical** operand values and `pieces` takes `value` instead
 * of building it. A boolean is a pure function of its operands, and kernel values are immutable,
 * so this is exactly what the fold would have built — the worker runs this same fold, and
 * `transport.js` carries planes so the result arrives bit-identical. A record over any other
 * values (the document changed while the worker worked) misses, and builds here as ever.
 *
 * @param {string} op One of {@link PREBUILT_BOOLEAN_OPS}.
 * @param {readonly unknown[]} operands Target first, as the record lists them.
 * @param {readonly (string | undefined)[]} pieces
 * @param {Geom3} value
 * @returns {void}
 */
export function rememberPrebuiltBoolean(op, operands, pieces, value) {
  const first = operands[0]
  if (!PREBUILT_BOOLEAN_OPS.includes(op) || first === null || typeof first !== 'object') return
  const held = prebuiltBooleans.get(first) ?? []
  held.push({ op, operands: [...operands], pieces: [...pieces], value })
  prebuiltBooleans.set(first, held)
}

/**
 * @param {OpRecord} record
 * @param {RegistryEntry} entry
 * @param {readonly { id: string, pieces?: string }[]} refs
 * @param {Map<string, Geom3 | Group>} byId
 * @returns {Geom3 | undefined}
 */
function prebuiltBooleanOf(record, entry, refs, byId) {
  // Only the stock entry, with no params: a re-registered op is a different build.
  if (!PREBUILT_BOOLEAN_OPS.includes(record.op) || entry !== registry[record.op]) return undefined
  if (record.params !== undefined && Object.keys(record.params).length > 0) return undefined
  const values = refs.map((ref) => byId.get(ref.id))
  const first = values[0]
  if (first === undefined) return undefined
  const held = prebuiltBooleans.get(first)
  if (held === undefined) return undefined
  const match = held.find(
    (candidate) =>
      candidate.op === record.op &&
      candidate.operands.length === values.length &&
      candidate.operands.every((operand, index) => operand === values[index] && candidate.pieces[index] === refs[index].pieces)
  )
  return match?.value
}

/**
 * @typedef {object} EvaluateResult
 * @property {Group} group Named results, in document order.
 * @property {Map<string, Geom3 | Group>} byId Every record's value, by its `id`.
 */

/** Size tables every composite recipe can read. */
const DEFAULT_TABLES = Object.freeze({
  boltSpecs,
  nutSpecs,
  washerSpecs,
  bearingSpecs,
  screwSpecs,
  FIT_CLEARANCE_MM,
  // TODO/core-060: `hardware.bolt`'s sizes per Type.
  fastenerSpecs,
})

/**
 * Normalise one `target`/`operands` entry to `{ id, pieces }`.
 *
 * A reference is either a bare id — every op's shape, unchanged since `core-001` —
 * or `{ id, pieces }`, which names a subset of that record's parts (TODO/core-013).
 * `pieces` reads the same on both sides of a `group.*` op: *measure using only these
 * named parts*. Which side it is decides what that measurement then does — the
 * moving group still travels as a whole, the reference never moves at all — but
 * that asymmetry belongs to the op, not to the address.
 *
 * A `boolean.*` op reads it the same way, one verb along: *cut/join/keep using only
 * these named parts* (TODO/core-024). One vocabulary for every op that accepts the
 * address, so `pieces` never has to be re-learned per op — which is also why the
 * comma-separated list is kept rather than a single name. The corpus this project
 * ports from addresses several parts at once constantly: `combine('head,thread')`
 * is its most common sub-part call of all, and `pi.combine('ethernet,usb1,usb2')`
 * cutting three port clearances from a case in one boolean is the shape of the real
 * work.
 *
 * V1 spelled the reference side `hinge.parts.body`, and the dot-path string
 * `'hinge.body'` was the obvious transcription of it. It was rejected: every id
 * lookup in this fold (`byId.get`, the duplicate-id check) would have to special-case
 * a `.`-delimited string, which is a change to the shared path for the sake of two
 * ops — and ids are user-supplied, so a legitimate id containing a dot would become
 * unaddressable.
 *
 * @param {unknown} ref
 * @param {string} op Named in the error, so a bad record says which line it is.
 * @returns {{ id: string, pieces?: string }}
 */
function normalizeRef(ref, op) {
  if (typeof ref === 'string') return { id: ref }
  if (ref !== null && typeof ref === 'object') {
    const { id, pieces } = /** @type {{ id?: unknown, pieces?: unknown }} */ (ref)
    if (typeof id === 'string' && id.length > 0) {
      if (pieces !== undefined && typeof pieces !== 'string') {
        throw new Error(
          `${op}: operand "${id}" has a non-string \`pieces\` — it must be a ` +
            `comma-separated part name list, e.g. "head" or "head,thread"`
        )
      }
      return pieces === undefined ? { id } : { id, pieces }
    }
  }
  throw new Error(
    `${op}: operand reference must be an id or { id, pieces }, got ${JSON.stringify(ref)}`
  )
}

/**
 * Fold op records into geometry.
 *
 * A record's value is bound to its `id` and can be referenced by later records; a
 * record with a `name` also becomes a part of the returned group. A composite op's
 * value is the `Group` its expansion produced, which collapses to geometry via
 * `combine` the moment something consumes it as an operand — the same implicit
 * coercion `jscad-utils` did when a `Group` was handed to something wanting a solid.
 *
 * @param {readonly OpRecord[]} records
 * @param {EvaluateOptions} [options]
 * @returns {EvaluateResult}
 */
export function evaluate(records, options = {}) {
  const ops = options.registry ?? registry
  const tables = options.tables ?? DEFAULT_TABLES
  /** @type {Map<string, Geom3 | Group>} */
  const byId = new Map(options.initial?.byId ?? [])
  let group = options.initial?.group ?? createGroup(options.name ?? '')
  const cache = options.cache ?? null
  const policy = options.policy ?? LEGACY_POLICY
  const exactBooleans = options.exactBooleans === true

  for (const record of records) {
    const entry = lookupEntry(record.op, ops)
    if (!entry) throw new Error(`unknown op "${record.op}" — not in the kernel registry`)

    const inputRefs = [
      ...(record.target === undefined || record.target === null ? [] : [record.target]),
      ...(record.operands ?? []),
    ].map((ref) => normalizeRef(ref, record.op))
    assertOperandCount(record.op, inputRefs.length, ops)

    // TODO/core-031: the same record against the same operand objects is the same
    // value. Resolution is checked first (and throws exactly as below), so a hit can
    // never skip a reference error — only the build.
    /** @type {string | undefined} */
    let json
    /** @type {unknown[] | undefined} */
    let resolvedInputs
    if (cache !== null) {
      json = JSON.stringify(record)
      resolvedInputs = inputRefs.map((ref) => byId.get(ref.id))
      const pieces = inputRefs.map((ref) => ref.pieces)
      const cached = cache.get(record)
      if (!resolvedInputs.includes(undefined) && cacheHit(cached, json, resolvedInputs, pieces, ops, entry, tables, policy)) {
        if (record.id !== undefined) {
          if (byId.has(record.id)) {
            throw new Error(`duplicate record id "${record.id}" — ids must be unique within a fold`)
          }
          byId.set(record.id, cached.value)
        }
        if (record.name) group = addToScene(group, cached, record)
        continue
      }
    }

    // Two independent questions are asked of every operand here, and keeping them
    // apart is what makes this readable (TODO/core-024):
    //
    //  1. **Does `build` see the value un-combined?** (`rawOperands`) Most ops want
    //     a flat `Geom3` and must have one. The `group.*` pair needs the group
    //     itself — snapping a bolt *by its head* needs the head, and the answer has
    //     to keep the thread and tap so the next record can still name them — and
    //     the two `transform.*` ops need it so that a moved composite stays a
    //     composite.
    //  2. **May the record name a subset of the operand's parts?**
    //     (`subPartOperands`) The `group.*` pair and the three booleans may; a
    //     boolean discards geometry anyway, so naming a subset costs nothing that
    //     was not already being discarded. A transform may *not*: it edits one body
    //     in place, so honouring `pieces` would silently delete the parts it did not
    //     name.
    //
    // Whatever the answers, a `pieces` address is never *ignored*. Dropping it would
    // subtract the whole bolt while the record plainly says `tap` — wrong geometry
    // with no error, the exact failure class this project has already shipped twice.
    //
    // The array is typed loosely because its element type is the entry's choice, not
    // the fold's; each raw op narrows it, the same way `profile.extrudeLinear`
    // narrows a geom2.
    const wantsRaw = entry.rawOperands === true
    const acceptsPieces = entry.subPartOperands === true
    // TODO/core-079: a boolean the evaluation worker already built from these very operand
    // values — a whole multi-part model as the cutter — is taken as built, so neither its union
    // nor the boolean runs on this thread. The operands still resolve (and throw) below as ever.
    const prebuilt = prebuiltBooleanOf(record, entry, inputRefs, byId)
    /** @type {any[]} */
    const inputs = prebuilt !== undefined ? [] : inputRefs.map((ref) => {
      const resolved = byId.get(ref.id)
      if (resolved === undefined) {
        throw new Error(
          `${record.op}: operand "${ref.id}" has not been evaluated ` +
            `(known ids: ${[...byId.keys()].join(',') || 'none'})`
        )
      }
      if (ref.pieces !== undefined) {
        if (!acceptsPieces) {
          throw new Error(
            `${record.op}: operand "${ref.id}" names pieces ("${ref.pieces}"), but ` +
              `${record.op} consumes its operand whole — only group.snap/group.align ` +
              `and the boolean.* ops can address a sub-part`
          )
        }
        if (!isGroup(resolved)) {
          throw new Error(
            `${record.op}: operand "${ref.id}" names pieces ("${ref.pieces}") but is a ` +
              `single solid, not a group — only a composite item (a hardware.* or kit.* ` +
              `line) has named parts to address`
          )
        }
        if (!wantsRaw) {
          // A named subset, flattened the same way the whole thing would have been —
          // `combine` is what `bolt.combine('tap')` meant in V1, and it re-validates
          // the names itself. Its throw is re-raised with the op and the operand in
          // front of it, so a bad `pieces` says which document line is wrong rather
          // than only which part is missing.
          try {
            return combine(resolved, ref.pieces)
          } catch (error) {
            throw new Error(
              `${record.op}: operand "${ref.id}" — ` +
                `${error instanceof Error ? error.message : String(error)}`
            )
          }
        }
      }
      if (wantsRaw) return { value: resolved, pieces: ref.pieces }
      return toGeom3(resolved)
    })

    /** @type {Geom3 | Group} */
    let value
    if (entry.kind === 'composite') {
      if (!entry.recipe) throw new Error(`${record.op}: composite entry has no recipe`)
      // Only `registry`, `tables` and `policy` cross into the expansion — deliberately *not*
      // `options.initial`, and so deliberately not `...options` (TODO/core-020).
      // A recipe is a closed definition: its records address its own ids and
      // assemble into its own group. Spreading the caller's options carried
      // `initial` in, and since `initial.group` is what this fold seeds `group`
      // from, the expansion assembled into the *scene* group instead of a fresh
      // one — so a bolt appended after two bodies came back owning them as parts,
      // and spanning them. That never showed in a batch `evaluate([...])`, where
      // no caller passes `initial`; it appeared only on the incremental path
      // every document append takes (`src/core/replay.js`'s applyAction).
      // `policy` does cross (TODO/core-035): a bolt's clearance hole is a curve like any
      // other, and a recipe expansion is the same fold, one level down.
      // TODO/FIND-core-111: a built-in recipe's own booleans keep the exact kernel answer; a user
      // part replays the user's records, so it folds under the same rule its source body did.
      const expansion = evaluate(entry.recipe(record.params ?? {}, tables), {
        registry: ops,
        tables,
        name: record.op,
        policy,
        exactBooleans: entry.resultId === undefined ? true : exactBooleans,
      })
      if (entry.resultId === undefined) {
        // TODO/FIND-core-088: an assembly the recipe declares clear of itself (the gear sets) is
        // marked here, the one place a composite's group is born, so an export writes its parts
        // as separate shells. A group with no visible part is left as it is.
        value = entry.separateParts === true && expansion.group.names.length > 0 ? markSeparateParts(expansion.group) : expansion.group
      } else {
        // TODO/core-037: a user part's answer is one record's value, parts intact — the
        // body it was captured from — not a group of whatever records happen to be named.
        const result = expansion.byId.get(entry.resultId)
        if (result === undefined) throw new Error(`${record.op}: its result "${entry.resultId}" produced no value`)
        value = result
      }
    } else {
      if (!entry.build) throw new Error(`${record.op}: native entry has no build function`)
      // A `profile.*` op returns a flat `geom2` rather than a solid (TODO/core-012).
      // Such a value only ever transits the fold as an *unnamed* intermediate inside
      // a composite recipe's own nested `evaluate` below — whose `byId` is discarded,
      // only its `group` escaping — and a group is built from `name`d records alone,
      // every one of which is a solid. So the fold's public types stay solid-only and
      // this is the one place the wider possibility is acknowledged.
      // A `group.*` op hands back the `Group` it was given, parts intact — that is
      // what lets V1's `.snap(...).snap(...)` chain survive the fold as two records.
      // A flattened sub-part op (the booleans) also sees its base un-combined, so a record's
      // `params.keepParts` can cut the named parts and keep the rest (TODO/FIND-ai-041).
      const baseValue = acceptsPieces && !wantsRaw && inputRefs.length > 0 ? byId.get(inputRefs[0].id) : undefined
      const base = baseValue === undefined ? undefined : { value: baseValue, pieces: inputRefs[0].pieces }
      value = prebuilt ?? /** @type {Geom3 | Group} */ (entry.build({ params: record.params ?? {}, inputs, policy, ...(base === undefined ? {} : { base }), ...(exactBooleans ? { exactBooleans } : {}) }))
    }

    /** @type {CachedBuild | undefined} */
    let built
    if (cache !== null && json !== undefined && resolvedInputs !== undefined) {
      built = {
        json,
        inputs: resolvedInputs,
        pieces: inputRefs.map((ref) => ref.pieces),
        registry: ops,
        entry,
        tables,
        policy,
        value,
      }
      cache.set(record, built)
    }

    if (record.id !== undefined) {
      if (byId.has(record.id)) {
        throw new Error(`duplicate record id "${record.id}" — ids must be unique within a fold`)
      }
      byId.set(record.id, value)
    }

    if (record.name) {
      group = addToScene(group, built ?? { value }, record)
    }
  }

  return { group, byId }
}

/**
 * Evaluate a single op the way a document line would, without building a record array
 * by hand. A native op yields geometry; a composite op yields its `Group`.
 *
 * @param {string} op
 * @param {Record<string, any>} [params]
 * @param {EvaluateOptions} [options]
 * @returns {Geom3 | Group}
 */
export function evaluateOp(op, params = {}, options = {}) {
  const { byId } = evaluate([{ id: op, op, params }], options)
  const value = byId.get(op)
  if (value === undefined) throw new Error(`${op}: produced no value`)
  return value
}

/**
 * The op records a composite op expands into, without evaluating them.
 *
 * This is the introspection §4 promises: a composite library item's definition can be
 * dumped, diffed and reviewed as plain JSON — by a human, or by the AI partner, which
 * can read a bolt's definition in the same vocabulary as the rest of the document
 * without understanding `@jscad/modeling` call semantics at all.
 *
 * @param {string} op
 * @param {Record<string, any>} [params]
 * @param {EvaluateOptions} [options]
 * @returns {OpRecord[]}
 */
export function expand(op, params = {}, options = {}) {
  const entry = getEntry(op)
  if (entry.kind !== 'composite' || !entry.recipe) {
    throw new Error(`${op} is a native op — it has no recipe to expand`)
  }
  return entry.recipe(params, options.tables ?? DEFAULT_TABLES)
}

export {
  acceptsOperandCount,
  assertOperandCount,
  DEFAULT_SEGMENTS,
  degToRad,
  getEntry,
  registry,
} from './registry.js'
export {
  add,
  addHole,
  align,
  axisApply,
  boundsOf,
  calcCenterWith,
  calcSnap,
  centroidOf,
  combine,
  createGroup,
  drawnSolidOf,
  isGroup,
  pick,
  sizeOf,
  snap,
  toGeom3,
  translate,
  SNAP_SIDES,
} from './group.js'
export { boltSpecs, FIT_CLASSES, inchToMm } from './tables/bolt-specs.js'
export { nutSpecs } from './tables/nut-specs.js'
export { screwSpecs } from './tables/screw-specs.js'
export { washerSpecs } from './tables/washer-specs.js'
export { bearingSpecs } from './tables/bearing-specs.js'
export { FIT_CLEARANCE_MM } from './tables/fit-clearances.js'
export {
  CHOOSABLE_RESOLUTIONS,
  DEFAULT_RESOLUTION,
  LEGACY_POLICY,
  LEGACY_SEGMENTS,
  RESOLUTION_IDS,
  RESOLUTION_PRESETS,
  chordDeviationMm,
  isResolution,
  policyFor,
  resolutionHint,
  resolutionLabel,
  segmentsFor,
} from './tessellation.js'
