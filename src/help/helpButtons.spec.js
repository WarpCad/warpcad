// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — reads the repo's files through Node; the app code it checks is typechecked.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { TOPICS } from './topics.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const componentsDir = join(root, 'src', 'components')

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : name.endsWith('.vue') ? [full] : []
  })
}

const files = walk(componentsDir).map((full) => ({
  path: relative(root, full).split('\\').join('/'),
  source: readFileSync(full, 'utf-8'),
}))

/** Does the source render a pop-up, popover, sheet or dialog of its own? */
const isPopup = (source) => /role="dialog"|aria-modal|<BaseDialog|ops__popover"|<Teleport/.test(source)

/**
 * Pop-ups that show a tool or settings surface carry a **?** (`HelpButton`, or a `helpTopic` on
 * `BaseDialog`). These are the ones that deliberately do not, each with its reason — a
 * confirmation that asks one yes/no question has nothing to document, and the File menu is
 * itself where Help lives. A new pop-up fails here until it is either wired or named.
 */
const EXCEPTIONS = Object.freeze({
  'src/components/layout/BaseDialog.vue': 'the frame itself: it renders the button for any dialog that passes helpTopic',
  'src/components/layout/BaseSheet.vue': 'the frame itself: it renders the button for any sheet that passes helpTopic',
  'src/components/layout/BasePopover.vue': 'the frame itself: a popover that documents a tool carries its own HelpButton in its slot',
  'src/components/storage/FileMenu.vue': 'the menu that holds the Help entry; its dialogs are listed below',
  'src/components/storage/ReplaceConfirmDialog.vue': 'a one-question confirm; nothing to document beyond its own text',
  'src/components/storage/DiskChangeDialog.vue': 'a one-question confirm about a changed file',
  'src/components/storage/WriteTargetDialog.vue': 'a one-question confirm before a first write to a gist or snippet',
  'src/components/storage/ConflictDialog.vue': 'a conflict prompt documented by the page it links from, not by a tool',
  'src/components/inspector/DependentRepairDialog.vue': 'a repair prompt named by what is broken, not a tool',
  'src/components/inspector/VariableUsageDialog.vue': 'a delete-confirm',
  'src/components/layout/UserPartMenu.vue': 'a row menu with rename/delete confirms',
  'src/components/layout/HelpSheet.vue': 'the help itself',
  'src/components/layout/ToastHost.vue': 'the toast stack: feedback pills, not a tool pop-up',
  'src/components/layout/LibraryRowPopout.vue': 'one Library row\'s settings; the rail\'s own ? (LibraryPanel) is the help for the Library',
  'src/components/layout/LibrarySectionPopout.vue': 'one Library section\'s rows, opened from the rail; the rail\'s own ? (LibraryPanel) is the help for the Library',
  'src/components/viewport/OperationsGroupPopover.vue': 'a list of the Operations toolbar\'s own buttons; each member that opens a popover carries its ?, and at this pane width the File menu\'s Help row reaches Combining shapes (as for the icon row)',
})

/** Surfaces with headers that are not caught by the pop-up test above but are named in the TODO. */
const SURFACES = Object.freeze([
  'src/components/viewport/OperationsToolbar.vue',
  'src/components/viewport/AlignPopover.vue',
  // TODO/ui-201: the Operations toolbar's own popovers.
  'src/components/viewport/FilletChamferPopover.vue',
  'src/components/viewport/ResizeBisectPopover.vue',
  'src/components/viewport/MirrorPopover.vue',
  'src/components/storage/ExportPopover.vue',
  'src/components/storage/ResolutionPopover.vue',
  'src/components/storage/ProjectSettingsDialog.vue',
  'src/components/storage/ConnectDialog.vue',
  // TODO/ui-187: the GitHub and GitLab token dialogs are one component, described by their wrappers.
  'src/components/storage/TokenConnectDialog.vue',
  'src/components/storage/SaveAsGistDialog.vue',
  // TODO/io-045: the GitLab snippet dialogs.
  'src/components/storage/SaveAsSnippetDialog.vue',
  'src/components/storage/ProjectNameDialog.vue',
  // TODO/ui-191: File → Open link….
  'src/components/storage/OpenLinkDialog.vue',
  'src/components/storage/NativeOpenSheet.vue',
  'src/components/layout/SharedAboutPopup.vue',
  'src/components/sketch/SketchPanelSheet.vue',
  'src/components/sketch/ReferenceImagePanel.vue',
  'src/components/sketch/TraceTool.vue',
  'src/components/sketch/ScaleTool.vue',
  'src/components/layout/LibraryPanel.vue',
  'src/components/layout/SaveToLibrarySheet.vue',
  'src/components/layout/ShareSheet.vue',
  'src/components/features/SplitSheet.vue',
  'src/components/viewport/RepeatSheet.vue',
  'src/components/ai/ChatPanel.vue',
  'src/components/ai/KeySheet.vue',
  'src/components/ai/StepLimitSheet.vue',
  'src/components/ai/SubscriptionRoute.vue',
  'src/components/ai/ConnectClaudeCode.vue',
])

describe('every tool pop-up carries a help button (TODO/ui-061)', () => {
  it('the named surfaces each use HelpButton or pass helpTopic', () => {
    for (const path of SURFACES) {
      const file = files.find((f) => f.path === path)
      expect(file, `${path} exists`).toBeDefined()
      const wired = /<HelpButton\b/.test(file.source) || /\bhelp-topic=|\bhelpTopic=|:help-topic=/.test(file.source)
      expect(wired, `${path} has a help button`).toBe(true)
    }
  })

  it('any other component that renders a pop-up is a named exception', () => {
    const unnamed = files
      .filter((f) => isPopup(f.source))
      .filter((f) => !SURFACES.includes(f.path) && !(f.path in EXCEPTIONS))
      .map((f) => f.path)
    expect(unnamed, 'wire a HelpButton, or add the file to EXCEPTIONS with a reason').toEqual([])
  })

  it('the exceptions still exist, so the list cannot rot either', () => {
    for (const path of Object.keys(EXCEPTIONS)) expect(files.some((f) => f.path === path), path).toBe(true)
  })

  it('every topic id a component names exists in the topic map', () => {
    for (const file of files) {
      const literal = [
        ...file.source.matchAll(/<HelpButton\b[^>]*?\stopic="([\w-]+)"/g),
        ...file.source.matchAll(/\shelp-topic="([\w-]+)"/g),
        // A provider description handed to `TokenConnectDialog.vue` (`TODO/ui-187`).
        ...file.source.matchAll(/\bhelpTopic:\s*'([\w-]+)'/g),
      ].map((m) => m[1])
      // A bound topic (`:topic="a ? 'x' : 'y'"`): every quoted literal in the expression.
      const bound = [...file.source.matchAll(/<HelpButton\b[^>]*?:topic="([^"]*)"/g)].flatMap((m) =>
        [...m[1].matchAll(/'([\w-]+)'/g)].map((q) => q[1]),
      )
      const ids = [...literal, ...bound]
      for (const id of ids) expect(TOPICS, `${file.path} names unknown topic "${id}"`).toHaveProperty(id)
    }
  })
})
