<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Shared view** (`TODO/io-016`): what a person who tapped a WarpCad link sees — the model,
 * large, with the project's name over it, the viewport's own navigation pad and view cube, and
 * one button, **Make my own copy to edit**. A quiet **Save a copy of the file** beside it. There is
 * no toolbar, timeline, library, inspector, assistant, File menu, gizmo or selection, and nothing
 * to dismiss first: it is for someone who has never used CAD.
 *
 * - **Read-only through Watch** (`TODO/ai-017`): the shared project is a throwaway document shown
 *   with `timeline.watchFork` (`stores/share.js`), so picking is off — tapping a body does
 *   nothing — and nothing can be appended. The viewport is mounted in its `presentation` form.
 * - **Opening never writes**: autosave is suspended for as long as this view is up.
 * - **Make my own copy to edit** goes through the File menu's open flow, so the browser's own
 *   project gets the existing **Replace the project?** question (mounted here, since the File
 *   menu is not) — or **Merge their changes** when the link is the same project.
 * - **A link that cannot be read** is a plain full-screen message with **Start WarpCad**, never a
 *   stack trace and never a half-loaded project.
 * - **Small screens first**: at 390px the title sits above the model and the action is a
 *   full-width button in the thumb zone; from 641px the action sits beside the title.
 *
 * Name and note arrived in a link: untrusted text, rendered as text only.
 *
 * ## Opened from inside the app (`TODO/ui-191`)
 *
 * A link from **File ▾ → Open link…** has a project behind it, and the native app has no reload or address bar to get
 * back with: the header has **Back to my project** (`shared-back`, `share.returnable`). The person's own project was
 * never touched.
 *
 * ## A heavy link: Cancel and the time limit (`TODO/FIND-core-123`)
 *
 * The project is built in a worker while the opening screen shows (`stores/share.js`), so the
 * screen stays live: a spinner turns beside *Opening the shared project…* and **Cancel**
 * (`shared-cancel`, tap size) sits under it. Cancel, or the build running past its time limit,
 * shows the stopped screen with the reason (`data-reason` `cancelled` or `too-slow`) in words, and
 * **Start WarpCad** to reach the editor. That wording wins over a gist or snippet's own failure
 * sentence: the link was not wrong, it was stopped.
 *
 * ## Export STL (`TODO/ui-166`)
 *
 * **Export STL…** (`shared-export-open`), between the main action and **Save a copy of the file**,
 * opens `SharedExportSheet.vue`: pick parts and a resolution and download them, with no copy made.
 * Disabled with *Nothing to export* beside it when the project has no 3D body.
 *
 * ## The About popup (`TODO/ui-091`)
 *
 * A project with a description (`TODO/io-023`) opens with it in a popup over the model
 * (`SharedAboutPopup.vue`; `share.offerAbout`, once per link, never for the owner's own link).
 * **View the model** dismisses it; the header's **About** button (`shared-about-open`, only when
 * there is text) opens it again.
 *
 * ## View on GitHub (`TODO/ui-171`)
 *
 * While a gist link is on screen (`gist.linkPhase` `shown` or `own-link`) the header has **View on
 * GitHub** (`shared-gist-link`) beside **About**, or in its place when there is no description. It
 * opens the gist's page in a new tab (the system browser in the native shell, `ExternalLink`). The
 * address is built from the validated id in the hash (`gistPageUrl`), never from the gist's
 * response. None while the gist is opening, after it failed, or for a long share link.
 *
 * ## A snippet link, `#/snippet/<id>` (`TODO/io-045`)
 *
 * The same screen through the snippet store, with **View on GitLab** (`shared-snippet-link`) built
 * from the validated id (`snippetPageUrl`), the failure sentence `shared-snippet-message`, and the
 * owner's `shared-snippet-edit` / `shared-snippet-copy`. Whichever link store is not `off` drives it.
 *
 * ## A gist link, `#/gist/<id>` (`TODO/io-017`)
 *
 * The same screen, read through the gist store:
 *
 * - **The gist's description** (`shared-description`), as plain text — already capped and
 *   stripped of controls (`plainGistDescription`) — when it says more than the title.
 * - **A gist that cannot be shown** (missing, deleted, empty, rate-limited, not a project) is the
 *   same full-screen message with **Start WarpCad**, worded by `gistMessages.js`
 *   (`gist.linkMessage`), never the "looks incomplete" text, which is about a long link cut short.
 * - **The owner's own link** (`gist.linkPhase === 'own-link'`): no read-only copy of their own
 *   work. **Open it to edit** (`shared-gist-edit`) stays in the current project and merges the
 *   gist's copy in (`mergeIn`, with its Undo-merge toast); **Make a copy** (`shared-gist-copy`)
 *   opens it as a separate new project through the File menu's open flow. Everyone else keeps
 *   the one button, **Make my own copy to edit**.
 */
import { computed, nextTick, ref } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import ExternalLink from '../controls/ExternalLink.vue'
import SharedAboutPopup from './SharedAboutPopup.vue'
import SharedExportSheet from './SharedExportSheet.vue'
import ReplaceConfirmDialog from '../storage/ReplaceConfirmDialog.vue'
import Viewport from '../viewport/Viewport.vue'
import { gistPageUrl, isGistId } from '../../core/gistLink.js'
import { isSnippetId, snippetPageUrl } from '../../core/gitlabLink.js'
import { useGistStore } from '../../stores/gist.js'
import { useSnippetStore } from '../../stores/snippet.js'
import { useShareStore } from '../../stores/share.js'
import { useSharedExportStore } from '../../stores/sharedExport.js'

defineEmits(['start'])

const share = useShareStore()
const gist = useGistStore()
const snippet = useSnippetStore()
const sharedExport = useSharedExportStore()

/**
 * The link store on screen: the snippet's while a `#/snippet/<id>` link is open (`TODO/io-045`),
 * else the gist's (idle, `off`, for a long share link). Opening one ends the other's state.
 */
const remote = computed(() => (snippet.linkPhase !== 'off' ? snippet : gist))
/** `gist` or `snippet`: the testid prefix and the service the header names. */
const noun = computed(() => (snippet.linkPhase !== 'off' ? 'snippet' : 'gist'))

/** Opening was stopped — by Cancel or the time limit — rather than the link failing (`TODO/FIND-core-123`). */
const stopped = computed(() => share.reason === 'cancelled' || share.reason === 'too-slow')
/** The link was a gist or snippet and it could not be shown: its own sentence, not the long link's. */
const remoteFailed = computed(() => !stopped.value && remote.value.linkPhase === 'failed' && remote.value.linkMessage !== '')
/** The person opening the link published it. */
const ownLink = computed(() => share.phase === 'ready' && remote.value.linkPhase === 'own-link')
/** The gist's description or the snippet's title, when it adds to the title. */
const description = computed(() => {
  const text = remote.value.linkDescription
  return text !== '' && text !== share.name ? text : ''
})

/**
 * The gist's page on GitHub (`TODO/ui-171`) or the snippet's on GitLab (`TODO/io-045`) while its
 * link is on screen, else `''`. Built from the validated id in the hash, never from the response.
 */
const remotePage = computed(() => {
  const onScreen = remote.value.linkPhase === 'shown' || remote.value.linkPhase === 'own-link'
  if (!onScreen) return ''
  const id = remote.value.linkId
  if (noun.value === 'snippet') return isSnippetId(id) ? snippetPageUrl(id) : ''
  return isGistId(id) ? gistPageUrl(id) : ''
})
const remotePageLabel = computed(() => (noun.value === 'snippet' ? 'View on GitLab' : 'View on GitHub'))

/** The header's About button, which gets focus back when the popup closes. */
const aboutButton = ref(/** @type {HTMLButtonElement | null} */ (null))
/** The project has a description to show (`TODO/ui-091`). */
const hasAbout = computed(() => share.phase === 'ready' && share.description.trim() !== '')

async function closeAbout() {
  share.closeAbout()
  await nextTick()
  aboutButton.value?.focus()
}
</script>

<template>
  <section class="shared" data-testid="shared-view" :data-state="share.phase" aria-label="Shared project">
    <div v-if="share.phase === 'incomplete'" class="shared__incomplete" data-testid="shared-incomplete" :data-reason="remoteFailed ? remote.linkReason : share.reason">
      <template v-if="share.reason === 'cancelled'">
        <h1 class="shared__incomplete-title">Opening stopped</h1>
        <p class="shared__incomplete-text">
          You cancelled opening this shared project. It may be very large, or made to be slow to build.
        </p>
      </template>
      <template v-else-if="share.reason === 'too-slow'">
        <h1 class="shared__incomplete-title">This project took too long to open</h1>
        <p class="shared__incomplete-text">
          WarpCad stopped building it. It may be very large, or made to be slow to build. Ask the person
          who sent it to send the file instead.
        </p>
      </template>
      <template v-else-if="remoteFailed">
        <h1 class="shared__incomplete-title">Can't show this shared project</h1>
        <p class="shared__incomplete-text" :data-testid="`shared-${noun}-message`">{{ remote.linkMessage }}</p>
      </template>
      <template v-else>
        <h1 class="shared__incomplete-title">This link looks incomplete</h1>
        <p class="shared__incomplete-text">
          Ask the person who sent it to send it again, or to send the file instead.
        </p>
      </template>
      <BaseButton size="large" variant="primary" data-testid="shared-start" @click="$emit('start')">
        Start WarpCad
      </BaseButton>
    </div>

    <template v-else>
      <header class="shared__head">
        <p class="shared__kicker">{{ ownLink ? 'Your published project · WarpCad' : 'Shared with you · WarpCad' }}</p>
        <h1 class="shared__title" data-testid="shared-title">{{ share.phase === 'ready' ? share.name : 'Opening…' }}</h1>
        <p v-if="share.note" class="shared__note" data-testid="shared-note">{{ share.note }}</p>
        <p v-if="share.phase === 'ready' && share.unbuiltText" class="shared__note shared__note--warn" data-testid="shared-unbuilt">{{ share.unbuiltText }}</p>
        <p v-if="description" class="shared__note" data-testid="shared-description">{{ description }}</p>
        <div v-if="share.returnable || hasAbout || remotePage" class="shared__links">
          <BaseButton v-if="share.returnable" variant="link" data-testid="shared-back" @click="$emit('start')">
            Back to my project
          </BaseButton>
          <BaseButton
            v-if="hasAbout"
            ref="aboutButton"
            variant="link"
            data-testid="shared-about-open"
            aria-haspopup="dialog"
            @click="share.openAbout()"
          >
            About
          </BaseButton>
          <ExternalLink v-if="remotePage" :href="remotePage" class="shared__link" :data-testid="`shared-${noun}-link`">{{ remotePageLabel }}</ExternalLink>
        </div>
        <p v-if="share.phase === 'ready'" class="shared__hint" data-testid="shared-hint">Drag to turn it · pinch or scroll to zoom</p>
      </header>

      <div class="shared__stage">
        <Viewport v-if="share.phase === 'ready'" presentation />
        <div v-else class="shared__opening-box">
          <p class="shared__opening" data-testid="shared-opening" role="status">
            <span class="shared__spinner" aria-hidden="true" />
            Opening the shared project…
          </p>
          <BaseButton size="large" data-testid="shared-cancel" @click="share.cancel()">Cancel</BaseButton>
        </div>
      </div>

      <div class="shared__actions">
        <template v-if="ownLink">
          <BaseButton size="large" variant="primary" :data-testid="`shared-${noun}-edit`" @click="remote.openOwnToEdit()">
            Open it to edit
          </BaseButton>
          <BaseButton size="large" :data-testid="`shared-${noun}-copy`" @click="remote.makeOwnCopy()">
            Make a copy
          </BaseButton>
        </template>
        <BaseButton
          v-else
          size="large"
          variant="primary"
          data-testid="shared-copy"
          :disabled="share.phase !== 'ready'"
          @click="share.makeCopy()"
        >
          Make my own copy to edit
        </BaseButton>
        <BaseButton
          size="large"
          data-testid="shared-export-open"
          aria-haspopup="dialog"
          :disabled="!sharedExport.available"
          @click="sharedExport.open()"
        >
          Export STL…
        </BaseButton>
        <p v-if="share.phase === 'ready' && !sharedExport.available" class="shared__empty" data-testid="shared-export-empty">Nothing to export</p>
        <BaseButton
          variant="link"
          data-testid="shared-save-file"
          :disabled="share.phase !== 'ready'"
          @click="share.saveFile()"
        >
          Save a copy of the file
        </BaseButton>
        <p v-if="share.status" class="shared__status" role="status" data-testid="shared-status">{{ share.status }}</p>
      </div>
    </template>

    <SharedAboutPopup :open="share.aboutOpen" :text="share.description" @close="closeAbout()" />
    <SharedExportSheet />
    <ReplaceConfirmDialog />
  </section>
</template>

<style scoped>
/* Phone first: one column — title, the model, then the action in the thumb zone. */
.shared {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'head'
    'stage'
    'actions';
  background: var(--surface-0);
  color: var(--text-1);
}

.shared__head {
  grid-area: head;
  min-width: 0;
  padding: var(--space-4h) var(--space-6) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: var(--surface-1);
}

.shared__kicker {
  margin: 0;
  font-size: var(--text-size-xs);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-3);
}

.shared__title {
  margin: 2px 0 0;
  font-size: var(--text-size-display);
  font-weight: var(--weight-bold);
  line-height: 1.25;
  color: var(--text-1);
  overflow-wrap: anywhere;
  /* A 10,000-character title must not push the model off the screen. */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.shared__note {
  margin: 4px 0 0;
  font-size: var(--text-size-lg);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
  white-space: pre-line;
  max-height: 4.2em;
  overflow-y: auto;
}

/* A warning keeps all its words: no inner scroll. */
.shared__note--warn {
  max-height: none;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--warn) 14%, var(--surface-1));
  color: var(--text-1);
}

.shared__hint {
  margin: 4px 0 0;
  font-size: var(--text-size-sm);
  color: var(--text-3);
}

/* About and View on GitHub, one row, hung a little left of the title as About always was. */
.shared__links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: var(--space-5);
  margin: 4px 0 0 -8px;
}

/* A real link, drawn like `BaseButton`'s `variant="link"` beside it. */
.shared__link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  padding: 0 var(--space-2);
  color: var(--accent);
  font-size: var(--text-size-md);
  text-decoration: underline;
  text-underline-offset: 3px;
  touch-action: manipulation;
}

.shared__link:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.shared__stage {
  grid-area: stage;
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 0;
}

.shared__stage > :deep(.viewport) {
  flex: 1 1 auto;
  min-height: 0;
}

.shared__opening-box {
  margin: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-5);
  padding: var(--space-6);
}

.shared__opening {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--text-size-lg);
  color: var(--text-2);
}

/* A compositor animation: it turns whatever the main thread is doing (`TODO/FIND-core-123`). */
.shared__spinner {
  flex: none;
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: var(--radius-round);
  animation: shared-spin 0.8s linear infinite;
}

@keyframes shared-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .shared__spinner {
    animation: none;
  }
}

.shared__actions {
  grid-area: actions;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4h) var(--space-6) calc(var(--space-4h) + var(--layout-safe-bottom));
  border-top: 1px solid var(--border);
  background: var(--surface-1);
}

.shared__empty {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--text-3);
  text-align: center;
}

.shared__status {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--text-2);
  text-align: center;
  overflow-wrap: anywhere;
}

.shared__incomplete {
  grid-row: 1 / -1;
  align-self: center;
  justify-self: center;
  box-sizing: border-box;
  width: min(440px, 100%);
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: var(--space-7) var(--space-6);
  text-align: center;
}

.shared__incomplete-title {
  margin: 0;
  font-size: var(--text-size-display);
  font-weight: var(--weight-bold);
}

.shared__incomplete-text {
  margin: 0;
  font-size: var(--text-size-title);
  line-height: 1.45;
  color: var(--text-2);
}

/* Wider than a phone: the same screen, the action beside the title. */
@media (min-width: 641px) {
  .shared {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas:
      'head actions'
      'stage stage';
  }

  .shared__head {
    padding: var(--space-5) var(--space-7);
  }

  .shared__actions {
    flex-direction: row;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    max-width: 520px;
    padding: var(--space-5) var(--space-7);
    border-top: 0;
    border-bottom: 1px solid var(--border);
  }

  .shared__status {
    flex-basis: 100%;
    text-align: right;
  }
}
</style>
