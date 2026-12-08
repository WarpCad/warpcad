---
title: Let a rotation follow a variable, and its pivot follow the body
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, found while rebuilding the picam-touch case (2026-12-08)
depends: []
status: done
---

**Shipped (2026-12-08).** A turn made in the app or by the Assistant now carries `pivot: 'body'` and
turns about the body's centre as evaluated; older turns keep their stored `center`. A rotate step's
angles are bindable (through `bind_param`; there is no in-app bind control on a Rotate row), and from
the first bound turn a body's absolute rotation is derived from the resolved angles
(`src/core/boundRotation.js`). The carried `rotation` itself stays unbindable.

## Problem

Neither a rotate step's angle nor its pivot can be bound. `bind_param` on `center.0` of a `transform.rotate` record is
refused: "a rotate step's angles become the absolute rotation every later move carries, so a bound value would be
silently overwritten — rotations are not bindable".

- The `picam-touch` JSCAD design turns the camera 90° for the Camera Modules and 180° for the HQ modules, so the ribbon
  leaves on the same side. A project whose camera is a variable cannot do that: the ribbon exit moves from side to side.
- A rotate step stores an absolute pivot, so a body whose centre is bound drifts once it has been turned. The build
  works round it by turning each body where it was made and then moving it with a bound translate.

## Fix

Decide how a bound angle composes with later moves, then make the angle bindable and let the pivot default to the body's
own centre at evaluation time. A conditioned pair of rotate steps (`ai-060`) covers the camera case without this.

## Testing

`src/core/` unit tests: a bound-centre cylinder turned 90° stays centred when the variable changes; an angle bound to a
choice-dependent number updates the body.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
