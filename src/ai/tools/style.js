// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `set_color` tool (`TODO/FIND-ai-056`): the Inspector's Color control, for an agent. Without it
 * an agent could not make a case see-through to look at what is behind it.
 *
 * It writes what the person's pick writes, through `document.setColorOverride` (one
 * `style.recolor` record, one atomic change), so **Undo AI turn** takes it back like any record the
 * turn wrote. The rules mirror `TODO/ui-174`: opacity runs from {@link MIN_OPACITY} to 1 (below
 * that a part is unfindable); a colour alone keeps the opacity already in force. Opacity alone
 * writes what the Inspector's slider writes (`opacityOverrideOf`, `TODO/FIND-ai-073`): the user's
 * own colour if the key has one, else **no colour**, so the theme the person is looking at, or the
 * parts' recipe colours, go on colouring it. The tool reads no theme, so it imports nothing from
 * `src/render/`.
 *
 * @module ai/tools/style
 */

import { effectiveOverrideOf, opacityOverrideOf } from '../../core/colorOverride.js'
import { composeIntent } from '../../core/intent.js'
import { isGroup } from '../../core/kernel/group.js'
import { assertWriteOrigin } from './limits.js'
import { findBody, sceneSummary } from './read.js'
import { objectSchema, withRationale } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */

/** The least opacity a part may be given: below it a part cannot be found on screen (`ui-174`'s slider floor). */
export const MIN_OPACITY = 0.1

/** @returns {Tool} */
export function createSetColorTool() {
  return {
    name: 'set_color',
    description:
      'Colour and/or opacity of a body on screen, or of one part of a group, e.g. { "id": "case-1", "opacity": 0.3 } to see through a case. ' +
      'color is "#rrggbb"; opacity is 0.1 to 1 (1 is solid). Give either or both: a colour alone keeps the opacity; opacity alone changes only the opacity, ' +
        'keeping a colour the user gave, and otherwise leaving the colour to the theme on screen (it follows a switch between light and dark) or the parts’ own colours. ' +
      'part names one part of a group, from describe_body. The user can undo it with Undo AI turn. ' +
      'Refused, changing nothing, for a bad colour, an opacity outside 0.1 to 1, an id that is not a body on screen, or a part the body does not have.',
    inputSchema: withRationale(
      objectSchema(
        {
          id: { type: 'string', description: 'A body id from describe_scene.' },
          color: { type: 'string', description: 'A colour as "#rrggbb". Omit to change only the opacity.' },
          opacity: { type: 'number', description: 'From 0.1 (nearly clear) to 1 (solid). Omit to keep the opacity in force.' },
          part: { type: 'string', description: 'One part of a group, from describe_body. Omit to colour the whole body.' },
        },
        ['id']
      )
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      assertWriteOrigin(ctx.origin)
      const { document, turn } = ctx
      const { color, opacity, part } = input
      if (color === undefined && opacity === undefined) return { error: 'Give a color, an opacity, or both: there is nothing to change.' }
      if (color !== undefined && !(typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color))) {
        return { error: `color must be "#rrggbb" (six hex digits), got ${JSON.stringify(color)}.` }
      }
      if (opacity !== undefined && !(typeof opacity === 'number' && opacity >= MIN_OPACITY && opacity <= 1)) {
        return { error: `opacity must be a number from ${MIN_OPACITY} to 1 (below ${MIN_OPACITY} a part cannot be found), got ${JSON.stringify(opacity)}.` }
      }
      const found = findBody(document, input.id)
      if (found.reason !== undefined) return { error: found.reason }
      const { body } = found
      const geometry = body.geometry
      if (part !== undefined) {
        if (!isGroup(geometry)) return { error: `${body.name} (${body.id}) is a single solid and has no parts to name; leave part out.` }
        const known = Object.keys(geometry.parts)
        if (!known.includes(part)) return { error: `${body.name} has no part named "${part}"; its parts are ${known.join(', ')}.` }
      }

      /** @type {{ color?: number, colorAlpha?: number, keepPartColors?: boolean, subPart?: string }} */
      let override
      if (color !== undefined) {
        const colorAlpha = opacity ?? effectiveOverrideOf(body.colorOverrides, part)?.colorAlpha
        override = {
          color: Number.parseInt(color.slice(1), 16),
          ...(colorAlpha !== undefined && colorAlpha !== 1 ? { colorAlpha } : {}),
          ...(part !== undefined ? { subPart: part } : {}),
        }
      } else {
        override = opacityOverrideOf(body.colorOverrides, {
          recipeColors: isGroup(geometry) ? geometry.colors : undefined,
          subPart: part,
          alpha: /** @type {number} */ (opacity),
        })
      }

      const hit = turn.canAppend(1)
      if (hit) return hit
      const intent = composeIntent(ctx.request ?? ctx.prompt?.text, input.rationale)
      const what = [color !== undefined ? 'colour' : undefined, opacity !== undefined ? 'opacity' : undefined].filter(Boolean).join(' and ')
      try {
        document.setColorOverride(body.id, override, {
          origin: /** @type {string} */ (ctx.origin),
          ...(intent === undefined ? {} : { intent }),
          label: `Set ${what} of ${part ?? body.name}`,
        })
      } catch (error) {
        if (error instanceof Error) return { error: error.message.replace(/^document\.setColorOverride: /, '') }
        throw error
      }
      turn.commitRecords(1)
      return {
        colored: { id: body.id, ...(part === undefined ? {} : { part }), ...(color === undefined ? {} : { color: color.toLowerCase() }), ...(opacity === undefined ? {} : { opacity }) },
        scene: sceneSummary(document),
      }
    },
  }
}
