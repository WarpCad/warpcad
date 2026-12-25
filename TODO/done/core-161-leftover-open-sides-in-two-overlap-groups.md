---
title: Close the leftover open sides of two groups of overlapping parts (a dropped fragment and a doubled diagonal)
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table (filed 2026-12-25 by `core-159`)
depends: []
status: done
---

**What shipped (2026-12-25).** All three filed or newly found cases write closed files. 1267 was not a fragment the
boolean left out, as the Problem below says: three corners in a chain leave a gap 1.16 weld tolerances wide after the
greedy weld, and `cleanFlatFaces` then moves one end 48 tolerances away, out of reach of `closeLeftoverLoops`. Where a
surface is still open after the usual order, `makeWatertight` now closes first and cleans second, from a copy, and
keeps that only if it closes. 1239 was the suspected T-junction pass: `joinFlattenedFaces` joins the two flattened
needles before `turnQuads`. A third case from a new seed (1978 of 990017, a bowed quad 0.4 tolerances wide) is cut by
`cutBowedQuad`. `openEdgesOf` now counts the sides of the triangles the file holds, so it can report "Not watertight"
where it read 0 before. One case of seed 31337 is still open, filed as
[`core-163`](../FIND-core-163-four-faces-on-a-side-after-closing-a-loop.md).

## Problem

Two leftovers of `core-159`'s second seed, both failing before that change too.

- **1267** (STL union): the boolean left out a fragment about 21 weld tolerances wide. 4 open edges before and after.
- **1239** (3MF, one shell per colour): 4 unmatched sides before `core-159`, 2 now, and `openEdgesOf` reads 0. After
  the snap, JSCAD's `generalize` returns 2 fewer polygons and two quads share a diagonal. That its T-junction pass
  makes those quads is a suspicion, not traced.

**Also: the closed-edge check does not see what the serializer's triangulation does** (added by `core-160`).
`openEdgesOf` walks the polygons, so it reads 0 where the serializer's cut into triangles opens a side or doubles one
(1239 above, and a quad's diagonal on an existing side, `TROUBLESHOOTING.md` 2026-12-25). `core-160` made it count the
sides of a face the serializer leaves out, and no more. Checking the written triangles
(`generalize({ snap: true, triangulate: true })`) would let the printability check report these.

## Reproduction

`seed = 20261224`; case `n` is the `n`th pass of the loop, counting from 0, so every earlier case has to be generated too.
Measured 2026-12-25 on the tree that landed `core-159`; the script is corrected for `io-068`, which made `writeThreeMf`
async, and gives the same numbers for 1239 and 1267 on the tree that landed `core-160`.

```js
const R=process.cwd()+'/' // save as repro.mjs and run from the repository root
const {default:m}=await import(R+'node_modules/@jscad/modeling/src/index.js')
const {createGroup,add,colorShellsOf,exportSolidsOf}=await import(R+'src/core/kernel/group.js')
const {makeWatertight,openEdgesOf}=await import(R+'src/core/kernel/watertight.js')
const {writeThreeMf}=await import(R+'src/io/meshFormats/threeMfWrite.js')
const {parseThreeMf}=await import(R+'src/io/meshFormats/threeMf.js')
let seed=20261224;const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}
const r=(a,b)=>a+(b-a)*rnd()
const shape=()=>{const k=Math.floor(rnd()*4);let s
 if(k===0)s=m.primitives.cuboid({size:[r(4,30),r(4,30),r(4,30)]})
 else if(k===1)s=m.primitives.cylinder({radius:r(2,12),height:r(5,30),segments:48})
 else if(k===2)s=m.primitives.sphere({radius:r(4,14),segments:32})
 else s=m.primitives.roundedCuboid({size:[r(8,24),r(8,24),r(8,24)],roundRadius:1.5,segments:16})
 if(rnd()<.5)s=m.transforms.rotate([r(0,3),r(0,3),r(0,3)],s)
 return m.transforms.translate([r(-9,9)+50,r(-9,9)-30,r(-9,9)],s)}
const open=p=>{const e=new Map();for(let i=0;i<p.indices.length;i+=3)for(let k=0;k<3;k++){const x=p.indices[i+k]+','+p.indices[i+(k+1)%3];e.set(x,(e.get(x)??0)+1)}let o=0;for(const[x,c]of e)if(c!==1||e.get(x.split(',').reverse().join(','))!==1)o++;return o}
const file=async ss=>(await parseThreeMf((await writeThreeMf([{name:'G',parts:ss.map((solid,i)=>({name:'s'+i,color:i,solid}))}])).bytes)).parts.map(open)
for(let n=0;n<2500;n++){const count=2+Math.floor(rnd()*3);const sh=[];for(let i=0;i<count;i++)sh.push(shape())
 if(![487,1239,1267].includes(n))continue
 let g=createGroup('G');sh.forEach((s,i)=>g=add(g,s,'p'+i,{color:1+(i%3)}))
 const raw=exportSolidsOf(g)[0].solid,u=makeWatertight(raw)
 const shells=colorShellsOf(g,x=>g.colors[x].color).map(s=>makeWatertight(s.solid))
 console.log(n,'union openEdgesOf',openEdgesOf(u).openEdges,'file',await file([u]),'shells openEdgesOf',shells.map(s=>openEdgesOf(s).openEdges),'file',await file(shells),'polys raw',m.geometries.geom3.toPolygons(raw).length,'volume ratio',m.measurements.measureVolume(u)/m.measurements.measureVolume(raw))
}
```

It prints, for the three cases (re-run 2026-12-25 on the tree that fixed this; before the fix 1239 wrote 2
unmatched sides in one colour shell, and 1267's union 4 with `openEdgesOf` reading 4):

```
487  union openEdgesOf 0  file [0]  shells openEdgesOf [0,0,0]  file [0,0,0]
1239 union openEdgesOf 0  file [0]  shells openEdgesOf [0,0,0]  file [0,0,0]
1267 union openEdgesOf 0  file [0]  shells openEdgesOf [0,0,0]  file [0,0,0]
```

## Affected files

- `src/core/kernel/watertight.js` and its specs

## Proposed fix

Trace each to the step that leaves it. For 1239, compare the polygons before and after `generalize({ snap: true })`
first. Move no corner further than the existing limits allow.

## Testing

- **Unit:** each case writes 0 unmatched sides, volume unchanged within 0.1 %. If the check is changed, a solid whose
  file has open sides reads more than 0 from `openEdgesOf`.
- **Regression:** `src/core/kernel/watertightOverlaps.spec.js`, and the `io-004`, `core-088`, `core-089`, `core-149` and
  `core-151` shapes stay closed.
- **Acceptance scenarios that could break:** 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
