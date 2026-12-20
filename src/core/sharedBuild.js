// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Building a shared project off the main thread (`TODO/FIND-core-123`).
 *
 * A short share link can stand for a lot of kernel work: sixty spheres, each unioned into the last,
 * is a link of about 2,100 characters and a fold of about 7 s. The limits in
 * `docs/decisions/share-link.md` bound a link's size, not the work it causes, and the Shared view
 * used to fold it on the main thread, so the tab froze until it was done — for anyone who sent a
 * link, and for a large honest project too.
 *
 * ## Two halves, one fold
 *
 * - **In the worker**, {@link runSharedBuildJob} parses the text with `parseProject` — the strict
 *   reader **Open…** uses — and folds it with the same `createDocument` and `loadEntries` the main
 *   thread uses, through a fold cache that remembers every build ({@link recordingFoldCache}). It
 *   answers each record's value, packed so it crosses bit-identical (planes included,
 *   `transport.js`). A project the fold refuses throws, and the caller shows "can't be opened".
 * - **On the main thread**, {@link foldProjectTextWithBuild} parses the same text again (linear,
 *   milliseconds) and folds it through a cache seeded with the worker's values
 *   ({@link seededFoldCache}). Every record that resolves to the same JSON and the same operand
 *   objects takes its value as built, so no kernel work runs here. Anything else — a record the
 *   worker did not build the same way — builds here as it always did, so a seed can make the fold
 *   faster but never different.
 *
 * {@link foldProjectText} is the plain fold, which is the fallback when no worker can be made and
 * the reference the specs compare against.
 *
 * ## Why not hand the main thread the finished document
 *
 * A document is more than its geometry: lineages, the timeline, broken rows, merge metadata, user
 * parts. Rebuilding all of that from a transported copy would be a second implementation of the
 * load. Re-running the same load against seeded builds keeps one implementation, and the cache's
 * identity rules (`TODO/core-031`) decide what is reused.
 *
 * ## User parts
 *
 * The worker has no library of its own: it folds with the definitions the file carries, as a fresh
 * page would. If a part the file carries is registered here with a different definition (the
 * open project's own copy, say), this thread would build that one, so no `user.*` op is seeded and
 * those rows build here as before.
 *
 * Framework-free: runs in the worker and on the main thread alike.
 *
 * @module core/sharedBuild
 */

import { createDocument } from './document.js'
import { parseProject } from './project.js'
import { recordingFoldCache, seededFoldCache } from './kernel/index.js'
import { policyFor } from './kernel/tessellation.js'
import { packGeometry, transferablesOf, unpackGeometry } from './kernel/transport.js'
import { effectiveUserPart, isUserPartOp } from './userPart.js'

/** @typedef {import('./kernel/transport.js').PackedGeometry} PackedGeometry */
/** @typedef {import('./kernel/index.js').FoldCache} FoldCache */
/** @typedef {import('./document.js').WarpDocument} WarpDocument */

/**
 * One record's build, as the worker made it. `value` and `inputs` index into the result's
 * `values`; `-1` is an operand value the worker did not build itself, which no seed can match.
 *
 * @typedef {object} PackedSharedBuild
 * @property {string} id
 * @property {string} json
 * @property {number} value
 * @property {number[]} inputs
 * @property {(string | undefined)[]} pieces
 */

/**
 * What the worker answers: every distinct value once, and each build by index into them, so two
 * records that shared a value there share one here too.
 *
 * @typedef {object} SharedBuildResult
 * @property {'sharedBuild'} kind
 * @property {PackedGeometry[]} values
 * @property {PackedSharedBuild[]} builds
 */

/**
 * Load parsed project text into a fresh throwaway document — the Shared view's load, the way
 * `mergeStateOfProject` does it for a merge.
 *
 * @param {ReturnType<typeof parseProject>} parsed
 * @param {FoldCache | null} foldCache
 * @returns {WarpDocument}
 */
function loadParsed(parsed, foldCache) {
  const scratch = createDocument({ resolution: parsed.resolution, foldCache })
  scratch.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, {
    standingInstructions: parsed.standingInstructions,
    buildVolume: parsed.buildVolume,
    userParts: parsed.userParts,
    unavailableParts: parsed.unavailableParts,
    ...(parsed.merge === undefined ? {} : { merge: parsed.merge }),
    ...(parsed.viewHidden === undefined ? {} : { viewHidden: parsed.viewHidden }),
  })
  return scratch
}

/**
 * Fold project text into a throwaway document on this thread — the plain fold, every record built.
 *
 * @param {string} text
 * @param {FoldCache | null} foldCache Shared with the live document, or `null` for none.
 * @returns {WarpDocument}
 * @throws When the text is not a project this build can load.
 */
export function foldProjectText(text, foldCache) {
  return loadParsed(parseProject(text), foldCache)
}

/**
 * The worker's job: fold the text exactly as the main thread would, and answer every record's
 * value. Throws for a project the fold refuses.
 *
 * @param {string} text
 * @returns {SharedBuildResult}
 */
export function runSharedBuildJob(text) {
  const { cache, builds } = recordingFoldCache()
  loadParsed(parseProject(text), cache)

  /** @type {Map<unknown, number>} */
  const indexOf = new Map()
  /** @type {PackedGeometry[]} */
  const values = []
  const recorded = builds()
  for (const build of recorded) {
    if (indexOf.has(build.value)) continue
    indexOf.set(build.value, values.length)
    values.push(packGeometry(build.value, { planes: true }))
  }
  return {
    kind: 'sharedBuild',
    values,
    builds: recorded.map((build) => ({
      id: build.id,
      json: build.json,
      value: /** @type {number} */ (indexOf.get(build.value)),
      inputs: build.inputs.map((input) => indexOf.get(input) ?? -1),
      pieces: [...build.pieces],
    })),
  }
}

/**
 * Every buffer in a result, for the worker to hand over rather than copy.
 *
 * @param {SharedBuildResult} result
 * @returns {ArrayBuffer[]}
 */
export function sharedBuildTransferables(result) {
  return transferablesOf(result.values)
}

/**
 * Whether every user part the file carries is registered here as the file defines it — the case
 * where this thread would build the same parts the worker built.
 *
 * @param {readonly import('./userPart.js').UserPartDefinition[]} definitions
 * @returns {boolean}
 */
function userPartsAgree(definitions) {
  return definitions.every((definition) => {
    const here = effectiveUserPart(definition.op)
    return here === undefined || JSON.stringify(here) === JSON.stringify(definition)
  })
}

/**
 * The worker's answer as seeds for this thread's folds: each value unpacked **once**, so two seeds
 * that shared a value there share one here, and a seed's operands are the very objects its
 * upstream seeds hand out — which is what lets a whole chain hit. An entry that names a value the
 * answer does not hold is dropped.
 *
 * `TODO/FIND-core-129`: the Shared view keeps these, so **Make my own copy to edit** loads from the
 * same builds instead of building the project again on the main thread.
 *
 * @param {SharedBuildResult} build {@link runSharedBuildJob}'s answer.
 * @returns {import('./kernel/index.js').FoldSeed[]}
 */
export function foldSeedsOf(build) {
  const values = build.values.map((packed) => unpackGeometry(packed))
  const inRange = (/** @type {number} */ index) => Number.isInteger(index) && index >= 0 && index < values.length
  return build.builds
    .filter((entry) => inRange(entry.value) && entry.inputs.every(inRange))
    .map((entry) => ({
      id: entry.id,
      json: entry.json,
      inputs: entry.inputs.map((index) => values[index]),
      pieces: entry.pieces,
      value: values[entry.value],
    }))
}

/**
 * Seeds for one fold of a project, with the rule for user parts: a `user.*` op is offered only when
 * every part the file carries is registered here as the file defines it (see the module note).
 * Read **before** a load swaps the project's parts in, so a project whose own copy of a part
 * differs never takes the worker's build of it.
 *
 * @param {readonly import('./kernel/index.js').FoldSeed[]} seeds
 * @param {readonly import('./userPart.js').UserPartDefinition[]} userParts What `parseProject` read.
 * @returns {import('./document.js').FoldSeeds}
 */
export function foldSeedsFor(seeds, userParts) {
  const agree = userPartsAgree(userParts)
  return { seeds, seedable: (op) => agree || !isUserPartOp(op) }
}

/**
 * A fold cache over `base` that offers `foldSeeds` at `resolution` — for a fold that is not a
 * document's `loadEntries` (which takes the seeds itself): the Shared view's own, and the incoming
 * side of a merge.
 *
 * @param {FoldCache | null} base
 * @param {import('./document.js').FoldSeeds} foldSeeds
 * @param {string} resolution
 * @returns {FoldCache}
 */
export function seededCacheFor(base, foldSeeds, resolution) {
  return seededFoldCache(base, foldSeeds.seeds, {
    policy: policyFor(resolution),
    ...(foldSeeds.seedable === undefined ? {} : { seedable: foldSeeds.seedable }),
  })
}

/**
 * Fold project text on this thread, taking every value the worker built for it.
 *
 * @param {string} text The text the worker was given.
 * @param {FoldCache | null} foldCache Where this document's builds are kept (the live document's,
 *   shared, or `null` for a fresh one).
 * @param {readonly import('./kernel/index.js').FoldSeed[]} seeds {@link foldSeedsOf} of the
 *   worker's answer for `text`.
 * @returns {WarpDocument}
 * @throws When the text is not a project this build can load, exactly as {@link foldProjectText}.
 */
export function foldProjectTextWithSeeds(text, foldCache, seeds) {
  const parsed = parseProject(text)
  return loadParsed(parsed, seededCacheFor(foldCache, foldSeedsFor(seeds, parsed.userParts), parsed.resolution))
}

/**
 * {@link foldProjectTextWithSeeds} straight from the worker's answer.
 *
 * @param {string} text
 * @param {FoldCache | null} foldCache
 * @param {SharedBuildResult} build
 * @returns {WarpDocument}
 */
export function foldProjectTextWithBuild(text, foldCache, build) {
  return foldProjectTextWithSeeds(text, foldCache, foldSeedsOf(build))
}
