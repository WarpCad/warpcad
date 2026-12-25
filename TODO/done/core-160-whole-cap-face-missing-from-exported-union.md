---
title: Keep a cap face the serializer drops as area-less, so the exported union has no hole
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table (filed 2026-12-25 by `core-159`)
depends: []
status: done
---

**What shipped (2026-12-25).** A face the serializer would leave out is cut into triangles with its own corners
(`splitVanishingFaces`), and `openEdgesOf` counts the sides of any face it would still leave out. Starting the polygon
at another corner, as proposed below, would not have helped: the sum is over every corner. `makeWatertight` itself made
the face, by inserting corners a hair inside a straight side. Case 487 writes 0 unmatched sides (6 before) in STL, OBJ
and 3MF. The closed-edge check still does not look at the written triangles (added to
[`core-161`](../FIND-core-161-leftover-open-sides-in-two-overlap-groups.md)), and `layFlat` can misread such a face's
area (filed [`core-162`](../FIND-core-162-layflat-misreads-faces-with-cancelling-normals.md)).

## Problem

Case 487: the STL of a union of overlapping parts is written with a whole flat cap face missing (6 unmatched sides), and
`openEdgesOf` reads 0, so neither `check_printability` nor any other check in the app notices. It failed the same way
before `core-159`.

The cause as measured: JSCAD's `snapPolygons`, run by `generalize` in the serializer, sums the unit normals at a
polygon's corners to decide whether it has any area. On this cap (6 corners, some in a line) the sum cancels to exactly
0, so the face reads as area-less and is dropped.

## Reproduction

`seed = 20261224`; case `n` is the `n`th pass of the loop, counting from 0, so every earlier case has to be generated too.
Measured 2026-12-25 on the tree that landed `core-159`.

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
const file=async ss=>(await parseThreeMf(writeThreeMf([{name:'G',parts:ss.map((solid,i)=>({name:'s'+i,color:i,solid}))}]).bytes)).parts.map(open)
for(let n=0;n<2500;n++){const count=2+Math.floor(rnd()*3);const sh=[];for(let i=0;i<count;i++)sh.push(shape())
 if(![487,1239,1267].includes(n))continue
 let g=createGroup('G');sh.forEach((s,i)=>g=add(g,s,'p'+i,{color:1+(i%3)}))
 const raw=exportSolidsOf(g)[0].solid,u=makeWatertight(raw)
 const shells=colorShellsOf(g,x=>g.colors[x].color).map(s=>makeWatertight(s.solid))
 console.log(n,'union openEdgesOf',openEdgesOf(u).openEdges,'file',await file([u]),'shells openEdgesOf',shells.map(s=>openEdgesOf(s).openEdges),'file',await file(shells),'polys raw',m.geometries.geom3.toPolygons(raw).length,'volume ratio',m.measurements.measureVolume(u)/m.measurements.measureVolume(raw))
}
```

It prints, for the three cases:

```
487  union openEdgesOf 0  file [6]  shells openEdgesOf [0,0,0]  file [0,0,0]
1239 union openEdgesOf 0  file [0]  shells openEdgesOf [0,0,0]  file [2,0,0]
1267 union openEdgesOf 4  file [4]  shells openEdgesOf [0,0,0]  file [0,0,0]
```

## Affected files

- `src/core/kernel/watertight.js` and its specs

## Proposed fix

Hand the serializer a polygon whose area test cannot cancel: for example split or re-order such a face (start it at
a corner that is not in a line) inside `makeWatertight`, after checking it with the same test `snapPolygons` uses. Move
no corner. Consider whether the closed-edge check should look at the written triangles.

## Testing

- **Unit:** case 487 writes 0 unmatched sides, volume unchanged within 0.1 %.
- **Regression:** `src/core/kernel/watertightOverlaps.spec.js`, and the `io-004`, `core-088`, `core-089`, `core-149` and
  `core-151` shapes stay closed.
- **Acceptance scenarios that could break:** 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
