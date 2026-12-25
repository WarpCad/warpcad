// SPDX-License-Identifier: AGPL-3.0-or-later
// Overlapping parts export closed (TODO/FIND-core-159): the failing groups of that finding's
// 2,500-group sweep, each cut down to the parts that matter. Two causes. In 137, 1178, 1368 and
// 1461 a strip thinner than the weld lay folded back along several sides of its neighbour, so four
// faces met on them (`foldedStrip`, watertight.js). In 1357 the sliver cleanup renamed a corner and
// flattened the part's tip into a flap on the wall beside it, which only the written triangles
// show (`cutSharedRuns`, flatFaces.js).
//
// And 487 (TODO/FIND-core-160), which needs all four of its parts: the serializer dropped a whole cap
// face, because three of the cap's six corner normals point up and three down and it adds them up.
//
// And three of TODO/FIND-core-161. 1239: two needles that the serializer's snap flattens to a line went
// into the file by way of its own T-junction pass, which cut a quad along a side the surface had. 1267:
// a gap 1.16 welds wide, which the sliver cleanup widened to 48 before the pass that closes such gaps.
// 1978 (a third seed, 990017): a bowed quad under a weld wide, whose corner normals cancel.
//
// And 362 of seed 31337 (TODO/FIND-core-163), which needs two of its four parts: closing the last gap put
// four faces on a side 1.04 welds long, one of them a strip with a corner 0.76 welds from its end.
// 1815 (seed 4242025) is the same in a colour shell, where the second cleanup finds nothing to do.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { parseThreeMf } from '../../io/meshFormats/threeMf.js'
import { writeThreeMf } from '../../io/meshFormats/threeMfWrite.js'
import { add, colorShellsOf, createGroup, exportSolidsOf } from './group.js'
import { makeWatertight, openEdgesOf } from './watertight.js'

const { geometries, measurements, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').maths.vec3.Vec3} Vec3 */

/** @param {Geom3} solid @param {Vec3} at @param {Vec3} [turn] Radians. */
const placed = (solid, at, turn) => transforms.translate(at, turn ? transforms.rotate(turn, solid) : solid)
/** @param {number} radius */
const ball = (radius) => primitives.sphere({ radius, segments: 32 })
/** @param {number} radius @param {number} height */
const rod = (radius, height) => primitives.cylinder({ radius, height, segments: 48 })
/** @param {Vec3} size */
const softBox = (size) => primitives.roundedCuboid({ size, roundRadius: 1.5, segments: 16 })

// The sweep's own numbers in full: the defects are a fraction of a weld wide, and rounding loses them.
/** @type {Record<string, () => Geom3[]>} */
const GROUPS = {
  487: () => [
    placed(ball(10.083760131150484), [45.804450751747936, -36.363223255611956, 0.05967601994052529], [0.7106173443607986, 1.04332607681863, 0.046220448799431324]),
    placed(primitives.cuboid({ size: [20.608235092367977, 20.65489110071212, 18.747180136386305] }), [46.92380849039182, -35.423307043500245, 8.092641266528517]),
    placed(rod(9.159191721584648, 19.902626036200672), [48.64077534340322, -33.172298243734986, 6.515070534311235]),
    placed(softBox([20.551132917404175, 22.296429749578238, 8.50600428134203]), [46.01983348513022, -32.41894010826945, 1.9655062998645008], [1.3252916252240539, 0.7506799867842346, 2.31320594670251]),
  ],
  137: () => [
    placed(ball(4.7262346195057034), [57.68112780340016, -32.493821839336306, -8.547897753305733]),
    placed(rod(8.673585250973701, 9.626391822239384), [54.95581207703799, -28.653244828339666, -8.098668571561575], [0.5242058399599046, 1.4339631786569953, 2.26815795362927]),
  ],
  1178: () => [
    placed(ball(10.416478666942567), [50.54065241012722, -24.297809473704547, 6.935005450621247], [1.261583406245336, 0.8274844363331795, 0.23959140409715474]),
    placed(ball(13.770064293406904), [54.31861403957009, -28.71656107949093, 8.418383871205151]),
    placed(
      primitives.cuboid({ size: [8.761398857459426, 27.570979944895953, 27.530545230023563] }),
      [56.938850418198854, -33.75842404179275, 3.4710584334097803],
      [2.1914049424231052, 0.019990737782791257, 2.791011819150299]
    ),
  ],
  1357: () => [
    placed(rod(9.854934819042683, 24.350866874447092), [46.32083088438958, -26.72293792432174, 0.000741865485906601], [0.8084158252459019, 0.059721353463828564, 0.3940782977733761]),
    placed(rod(9.96261037234217, 20.976756444433704), [42.3529229699634, -22.644198157824576, -3.6894294410012662]),
  ],
  1368: () => [
    placed(ball(11.338581387884915), [57.24322201544419, -27.62551924958825, 0.8203026275150478], [2.754745784215629, 2.934675438562408, 1.342577010858804]),
    placed(primitives.cuboid({ size: [25.126395917031914, 8.301564840599895, 10.35406683338806] }), [44.51416107127443, -31.79361341893673, 5.873067851644009]),
    placed(ball(13.124524912331253), [50.715187195688486, -26.78387311147526, 1.8583451556041837], [0.3443118876311928, 2.4529632297344506, 1.328177654882893]),
    placed(ball(9.595058491453528), [56.76613730099052, -23.05984524032101, 7.350578181445599]),
  ],
  1461: () => [
    placed(softBox([10.7870116494596, 22.342904306948185, 22.56861049309373]), [41.575436474289745, -22.353409350849688, 1.5495004341937602]),
    placed(ball(13.478021895047277), [52.56100009428337, -27.0688394587487, 4.24914983427152]),
    placed(softBox([19.957475055009127, 23.94302663207054, 10.181834783405066]), [42.560285915154964, -29.837853172793984, -8.303221395704895]),
  ],
  1239: () => [
    placed(rod(11.973525742534548, 18.243180117569864), [44.64569315640256, -27.34961552079767, -2.525532230269164], [0.4353275843895972, 0.35561001277528703, 1.4647187031805515]),
    placed(ball(7.389030068647116), [53.356380762998015, -32.06124721840024, 4.723015851806849]),
    placed(primitives.cuboid({ size: [27.27422114321962, 13.086184931918979, 18.111569731961936] }), [49.86851692805067, -38.61111295223236, -8.537591059226543]),
  ],
  1267: () => [
    placed(ball(9.60856506228447), [58.2316457638517, -25.58570123417303, 6.902411649003625]),
    placed(ball(5.058394475840032), [52.72214003279805, -23.612683311570436, 8.56003173161298]),
    placed(softBox([8.43494425714016, 19.366703789681196, 14.402606658637524]), [46.1727701430209, -21.528464628383517, -5.336336562875658], [1.442536186426878, 1.2539161175955087, 0.4338445826433599]),
    placed(rod(10.574455671478063, 25.46811687760055), [48.83110904414207, -35.96907591400668, 4.163461541756988]),
  ],
  1978: () => [
    placed(softBox([15.944441765546799, 21.70688435062766, 23.450816072523594]), [54.53122093388811, -37.22579638659954, -4.481181089300662], [1.4698773035779595, 1.226942021632567, 2.376761867199093]),
    placed(ball(11.224314829800278), [58.74455943470821, -25.957718809135258, -7.651552354451269]),
  ],
  362: () => [
    placed(softBox([13.271603476256132, 23.553402803838253, 15.579146433621645]), [43.67624027840793, -23.901359526906163, -8.21729996893555], [0.8915356595534831, 1.1019221800379455, 1.7249315797816962]),
    placed(rod(4.899707369506359, 24.424768252065405), [55.12255395995453, -24.62058317475021, 6.04027241980657]),
  ],
  1815: () => [
    placed(primitives.cuboid({ size: [16.603824371472, 16.899691726546735, 29.508897497318685] }), [48.02582788094878, -22.59724021749571, 2.9761964650824666]),
    placed(rod(9.188013149425387, 29.870567553443834), [42.346757606603205, -25.045645288657397, 5.525121057406068], [2.63302307180129, 0.4367939606308937, 2.1755230568815023]),
  ],
}

/** The group as the sweep built it: three colours, in turn. @param {string} name */
function groupOf(name) {
  let group = createGroup('G')
  GROUPS[name]().forEach((solid, index) => {
    group = add(group, solid, `p${index}`, { color: 1 + (index % 3) })
  })
  return group
}

/**
 * Directed sides of each written mesh that their reverse does not match exactly once, after a write
 * and a read.
 *
 * @param {Geom3[]} solids
 */
async function openInFile(solids) {
  const { bytes } = await writeThreeMf([{ name: 'G', parts: solids.map((solid, index) => ({ name: `s${index}`, color: index, solid })) }])
  const read = await parseThreeMf(bytes)
  if (!read.ok) throw new Error(read.reason)
  return read.parts.map(({ indices }) => {
    /** @type {Map<string, number>} */
    const sides = new Map()
    for (let at = 0; at < indices.length; at += 3) {
      for (let corner = 0; corner < 3; corner += 1) {
        const side = `${indices[at + corner]},${indices[at + ((corner + 1) % 3)]}`
        sides.set(side, (sides.get(side) ?? 0) + 1)
      }
    }
    return [...sides].filter(([side, count]) => count !== 1 || sides.get(side.split(',').reverse().join(',')) !== 1).length
  })
}

/** @param {Geom3} raw @param {Geom3} repaired */
function expectSameShape(raw, repaired) {
  const before = measurements.measureVolume(raw)
  expect(Math.abs(measurements.measureVolume(repaired) / before - 1)).toBeLessThan(1e-3)
  expect(measurements.measureBoundingBox(repaired)).toEqual(measurements.measureBoundingBox(raw))
  // Nothing is invented: every corner written is one the kernel made.
  const corners = new Set(geometries.geom3.toPolygons(raw).flatMap(({ vertices }) => vertices.map((vertex) => vertex.join(','))))
  expect(geometries.geom3.toPolygons(repaired).every(({ vertices }) => vertices.every((vertex) => corners.has(vertex.join(','))))).toBe(true)
}

describe('overlapping parts export closed (FIND-core-159, core-160, core-161, core-163)', () => {
  it('group 1357: the tip that holds the bounding box is not flattened into a flap', () => {
    const group = groupOf('1357')
    const repaired = makeWatertight(colorShellsOf(group, (part) => group.colors[/** @type {string} */ (part)].color ?? 0)[0].solid)
    // Three corners in a row of one face, walked back by another, are two faces lying on each other.
    const runs = geometries.geom3.toPolygons(repaired).flatMap(({ vertices }) => {
      const names = vertices.map((vertex) => vertex.join(','))
      return names.map((name, at) => [name, names[(at + 1) % names.length], names[(at + 2) % names.length]])
    })
    const forward = new Set(runs.map((run) => run.join(' ')))
    expect(runs.filter((run) => forward.has([...run].reverse().join(' ')))).toEqual([])
  })

  it.each(Object.keys(GROUPS))('group %s: the union, as STL and 3MF write it', async (name) => {
    const raw = exportSolidsOf(groupOf(name))[0].solid
    const repaired = makeWatertight(raw)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(await openInFile([repaired])).toEqual([0])
    expectSameShape(raw, repaired)
  })

  it.each(Object.keys(GROUPS))('group %s: one shell per colour, as 3MF writes them', async (name) => {
    const group = groupOf(name)
    const raw = colorShellsOf(group, (part) => group.colors[/** @type {string} */ (part)].color ?? 0).map((shell) => shell.solid)
    const repaired = raw.map((solid) => makeWatertight(solid))
    expect(repaired.map((solid) => openEdgesOf(solid).openEdges)).toEqual(raw.map(() => 0))
    expect(await openInFile(repaired)).toEqual(raw.map(() => 0))
    raw.forEach((solid, index) => expectSameShape(solid, repaired[index]))
  })
})

describe('a face whose corner normals cancel is still written (FIND-core-160)', () => {
  // A right-angled wedge, 5 mm thick. Its long side is bowed inward by less than a micron, at three
  // corners: each cap then has three corners turning one way and three the other.
  /** @type {[number, number][]} */
  const CAP = [[0, 0], [10, 0], [7.4995, 2.4995], [4.9993, 4.9993], [2.4995, 7.4995], [0, 10]]
  const wedge = () => {
    /** @param {number} z @returns {Vec3[]} */
    const ring = (z) => CAP.map(([x, y]) => [x, y, z])
    const [low, high] = [ring(0), ring(5)]
    return geometries.geom3.create([
      geometries.poly3.create(high),
      geometries.poly3.create(low.slice().reverse()),
      ...CAP.map((_, at) => {
        const next = (at + 1) % CAP.length
        return geometries.poly3.create([low[at], low[next], high[next], high[at]])
      }),
    ])
  }

  it('has a cap the serializer reads as area-less, and the check sees it missing', () => {
    const solid = wedge()
    // The other cap, walked the other way, sums to a rounding error instead of 0, and is kept.
    expect(geometries.poly3.measureArea(geometries.geom3.toPolygons(solid)[0])).toBe(0)
    expect(openEdgesOf(solid).openEdges).toBe(6)
  })

  it('is written closed, with the same volume and box', async () => {
    const solid = wedge()
    const repaired = makeWatertight(solid)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(await openInFile([repaired])).toEqual([0])
    expectSameShape(solid, repaired)
  })
})
