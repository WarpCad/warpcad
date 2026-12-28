// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The open project's steps this build can't build (`TODO/core-204`), for the banner that names them.
 *
 * Read off the document, never stored: the message shortens as steps are repaired and goes with the
 * last one. **Dismiss** hides it until another project is loaded; History keeps the broken rows and
 * the Export popover keeps its note.
 */

import { defineStore } from 'pinia'
import { computed, ref, toRaw, watch } from 'vue'

import { describeUnbuilt } from '../core/unbuiltText.js'
import { useDocumentStore } from './document.js'
import { useTimelineStore } from './timeline.js'

export const useUnbuiltStore = defineStore('unbuilt', () => {
  const documentStore = useDocumentStore()
  const timeline = useTimelineStore()
  const dismissed = ref(false)

  watch(
    () => documentStore.loadRevision,
    () => {
      dismissed.value = false
    },
    { flush: 'sync' },
  )

  /** @param {'open' | 'export'} subject */
  const textFor = (subject) =>
    computed(() => {
      void documentStore.version
      return describeUnbuilt(toRaw(documentStore.raw), subject)
    })
  const openText = textFor('open')
  /** What the Export popover says about the file it would write, or `''`. */
  const exportText = textFor('export')
  /** The banner's sentence, or `''` when there is nothing to say or it was dismissed. */
  const text = computed(() => (dismissed.value ? '' : openText.value))

  /** **Show**: open History at the first of the steps, where its reason is. */
  function show() {
    const [first] = toRaw(documentStore.raw).unbuiltSteps()
    timeline.setOpen(true)
    if (first !== undefined && first.id !== '') timeline.selectRow(first.id)
  }

  function dismiss() {
    dismissed.value = true
  }

  return { text, exportText, show, dismiss }
})
