<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Assistant's chat (`TODO/ai-006`), replacing `ai-004`'s minimal connected panel (the
 * connection line, model name, **Key and model…** and **Close** keep their test ids).
 *
 * **Never hides the viewport.** Not a modal: at phone and tablet width it is a translucent
 * bottom sheet that snaps to three heights (peek / half / full) — peek is a one-line status
 * ("Working… step 4") so a long turn stays visible with the chat folded away — and at laptop
 * width a persistent column beside the viewport. `AppView` insets the viewport's overlays by the
 * sheet's height (`data-chat-sheet`).
 *
 * The composer stays above the on-screen keyboard: the sheet is lifted by the gap the
 * **visual viewport** reports (`--layout-kb-inset`), because iOS Safari does not resize the layout
 * viewport for the keyboard and a plain `bottom: 0` sheet ends up behind it.
 *
 * Everything the model said is shown as plain text — assistant text and tool reasons can quote
 * project text, so nothing in this panel is ever rendered as markup.
 *
 * **Watch** (`ai-watch`, `TODO/ai-017`) sits on the status line, beside `ai-status`, so it is in
 * reach at the folded (peek) height too. Enabled only while a turn runs; on, the viewport shows the
 * Assistant's fork read-only in the amber preview (`stores/timeline.js`); off, or the turn ending,
 * returns to the live project. The user is never paused: every other control works during a turn.
 *
 * **Live MCP access** (`TODO/ai-023`): the live bridge's chip sits on the status line too
 * (`BridgeChip`), and the lease control sits beside **Key and model…** (`ConnectButton`). Any
 * local MCP client's changes land in the live project as
 * `mcp` rows; **Undo AI turn** takes back whichever AI change landed last.
 *
 * **Browser agents** (`TODO/ai-021`): where the browser has WebMCP, the header carries the
 * **Browser agents · on / off** switch (`WebMcpChip`). A browser agent's changes land as `webmcp`
 * rows, and **Undo AI turn** takes them back the same way.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import { nextStepAfter } from '../../ai/transcript.js'
import { formatSteps } from '../../core/aiBudget.js'
import { useAgent } from '../../composables/useAgent.js'
import { useOverlayStack } from '../../composables/useOverlayStack.js'
import { useKeyboardInset } from '../../composables/useKeyboardInset.js'
import { useAiChatStore } from '../../stores/aiChat.js'
import { useAiLimitStore } from '../../stores/aiLimit.js'
import { useAssistantStore } from '../../stores/assistant.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useTimelineStore } from '../../stores/timeline.js'
import HelpButton from '../controls/HelpButton.vue'
import ConnectionDot from '../display/ConnectionDot.vue'
import ActivityRow from './ActivityRow.vue'
import AnalysisResultCard from './AnalysisResultCard.vue'
import BridgeChip from './BridgeChip.vue'
import ConnectAgentCard from './ConnectAgentCard.vue'
import { useConnectCardStore } from '../../stores/connectCard.js'
import BrowserAgentSetup from './BrowserAgentSetup.vue'
import WebMcpChip from './WebMcpChip.vue'
import ConnectButton from './ConnectButton.vue'
import Composer from './Composer.vue'
import SaveProposal from './SaveProposal.vue'
import TokenReadout from './TokenReadout.vue'
import BaseButton from '../controls/BaseButton.vue'

const assistant = useAssistantStore()
const chat = useAiChatStore()
/** `TODO/ai-033`: the project's step limit — the bar's button and the stop notice. */
const aiLimit = useAiLimitStore()
const agent = useAgent()
const documentStore = useDocumentStore()
const selection = useSelectionStore()
const timeline = useTimelineStore()

/** `TODO/ai-058`: the **Connect an agent** card, offered when a local host was found. */
const connectCard = useConnectCardStore()

/**
 * `TODO/ui-182`: on a short screen the card folds to its title row once there is a conversation;
 * `cardOpen` is the person opening it again. The sheet's height follows (see the `max-height` rule).
 */
const cardOpen = ref(false)
/** @type {import('vue').ComputedRef<'none' | 'folded' | 'open'>} */
const cardState = computed(() => {
  if (!connectCard.visible || chat.items.length === 0) return 'none'
  return cardOpen.value ? 'open' : 'folded'
})

const open = computed(() => assistant.view === 'chat')
useOverlayStack(() => open.value, () => assistant.close(), { persistent: true })

const peek = computed(() => chat.sheet === 'peek')

/**
 * `TODO/ui-071`: an MCP agent is connected through the live bridge, so the chat is not in use. The
 * panel shows its header (the bridge chip is the status) and **Undo AI turn**; everything else is
 * hidden with `v-show`, never unmounted, so the draft, the transcript and the key path keep their
 * state. Keyed on the bridge state alone (not `assistant.mcpOnly`, which also covers `enabled`).
 */
const linked = computed(() => chat.bridge === 'connected')

/** The compact sheet's own height, for the viewport's overlay inset (`AppView`); 0 when not linked. */
/** @type {import('vue').Ref<HTMLElement | null>} */
const root = ref(null)
/** @type {ResizeObserver | null} */
let sizeWatch = null
function watchSize() {
  sizeWatch?.disconnect()
  sizeWatch = null
  if (!linked.value || !root.value || typeof ResizeObserver === 'undefined') {
    chat.linkedHeight = 0
    return
  }
  sizeWatch = new ResizeObserver(([entry]) => {
    chat.linkedHeight = Math.round(entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height)
  })
  sizeWatch.observe(root.value)
}
watch([linked, root], watchSize, { flush: 'post' })

/** The one line the peek sheet (and the header) shows. */
const statusLine = computed(() => {
  if (chat.running) return `Working… step ${chat.step}`
  const last = chat.items.at(-1)
  if (last?.kind === 'notice') return last.message
  return 'Ready'
})

/** The single selected body, for the "Ask about this" chip. */
const selectedBody = computed(() =>
  selection.ids.length === 1 ? documentStore.bodies.find((body) => body.id === selection.ids[0]) : undefined
)

function askAboutSelection() {
  const body = selectedBody.value
  if (!body) return
  const reference = `About "${body.name}" (${body.id}): `
  chat.draft = chat.draft === '' ? reference : `${reference}${chat.draft}`
}

/**
 * `TODO/ai-008`: the save proposal to pin — the latest one while it still waits for an answer,
 * and once answered, until the next message moves the conversation on. Its tool row stays in the
 * log either way ("Proposed saving … to My parts").
 */
const pinnedSave = computed(() => {
  const items = chat.items
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index]
    if (item.kind !== 'save') continue
    const waiting = item.status === 'proposed' || item.status === 'saving' || item.status === 'failed'
    const movedOn = items.slice(index + 1).some((later) => later.kind === 'user')
    return waiting || !movedOn ? { item, index } : null
  }
  return null
})

/** @param {string} id */
function isLive(id) {
  const current = documentStore.raw.currentIdOf(id) ?? id
  return documentStore.bodies.some((body) => body.id === current)
}

/** @param {import('../../ai/transcript.js').ToolItem} item */
function selectable(item) {
  return item.status === 'ok' && item.bodyIds.some(isLive)
}

// Keep the newest line in view as the transcript grows.
/** @type {import('vue').Ref<HTMLElement | null>} */
const log = ref(null)
watch(
  () => chat.items,
  async () => {
    await nextTick()
    if (log.value) log.value.scrollTop = log.value.scrollHeight
  }
)
// And when the transcript is mounted again (Fold then Half, close then reopen): a new element
// starts at the oldest line (`TODO/testing-062`).
watch(log, (el) => el && (el.scrollTop = el.scrollHeight), { flush: 'post' })

// The on-screen keyboard: lift the sheet by the part of the layout viewport the visual viewport
// no longer covers. Zero everywhere the keyboard does not behave this way.
const { keyboardInsetPx } = useKeyboardInset(() => open.value)
onBeforeUnmount(() => {
  sizeWatch?.disconnect()
  chat.linkedHeight = 0
})

const HEIGHTS = /** @type {const} */ ([
  { id: 'peek', label: 'Fold' },
  { id: 'half', label: 'Half' },
  { id: 'full', label: 'Tall' },
])
</script>

<template>
  <section
    v-if="open"
    ref="root"
    class="chat"
    :class="{ 'chat--linked': linked, 'chat--deciding': pinnedSave !== null && pinnedSave.item.status !== 'saved' && pinnedSave.item.status !== 'cancelled' }"
    role="complementary"
    aria-label="Assistant"
    data-testid="assistant-panel"
    :data-sheet="chat.sheet"
    :data-linked="linked ? 'true' : 'false'"
    :data-card="cardState"
    :data-running="chat.running ? 'true' : 'false'"
    :style="{ '--layout-kb-inset': `${keyboardInsetPx}px` }"
  >
    <header class="chat__head">
      <ConnectionDot :state="assistant.dotState" testid="assistant-panel-dot" />
      <strong class="chat__title">Assistant</strong>
      <span v-if="assistant.scripted" class="chat__scripted" role="note" title="A recorded transcript is standing in for the model. Nothing here shows what the live model would do." data-testid="ai-scripted-badge">Scripted</span>
      <span class="chat__status" role="status" data-testid="ai-status">{{ statusLine }}</span>
      <BridgeChip />
      <WebMcpChip />
      <BaseButton
        class="chat__watch"
        narrow
        data-testid="ai-watch"
        :disabled="!chat.canWatch"
        :pressed="timeline.watching"
        :title="
          timeline.watching
            ? 'Back to your project'
            : chat.canWatch
              ? 'Show what the Assistant is building, read-only. Your project is unchanged.'
              : 'Available while the Assistant is working'
        "
        @click="agent.toggleWatch()"
      >
        Watch
      </BaseButton>
      <div class="chat__heights" role="group" aria-label="Assistant height">
        <BaseButton
          v-for="height in HEIGHTS"
          :key="height.id"
          class="chat__height"
          narrow
          :pressed="chat.sheet === height.id"
          :data-testid="`ai-sheet-${height.id}`"
          @click="chat.setSheet(height.id)"
        >
          {{ height.label }}
        </BaseButton>
      </div>
      <BaseButton class="chat__close" narrow data-testid="assistant-close" aria-label="Close the assistant" @click="assistant.close()">
        ✕
      </BaseButton>
    </header>

    <template v-if="!peek">
      <!-- `TODO/ui-233`: everything between the header and the composer. It lays out as if it were not
           there, except in a short phone window, where it scrolls so the composer stays at the foot. -->
      <div class="chat__body">
        <ConnectAgentCard v-if="connectCard.visible" class="chat__connect-card" :conversation="chat.items.length > 0" :open="cardOpen" @update:open="cardOpen = $event" @dismiss="connectCard.dismiss()" />
        <div v-show="!linked" class="chat__meta">
          <p class="chat__connection" data-testid="assistant-connection" :data-status="assistant.status">
            <span data-testid="assistant-connection-text">{{ assistant.statusText }}</span>
          </p>
          <p class="chat__model">
            <template v-if="!assistant.mcpOnly && !assistant.browserAgentOnly">Model: <strong data-testid="assistant-model-name">{{ assistant.modelName }}</strong></template>
            <BaseButton v-if="!assistant.scripted" class="chat__link" narrow data-testid="assistant-keys" @click="assistant.openKeySheet()">Key and model…</BaseButton>
            <ConnectButton testid="ai-connect-open" only-where-usable />
            <!-- Help for the Assistant (`TODO/ui-061`): at the end of the Model line, not in the header,
                 which has no spare width at phone width (its extra row costs the log its height). -->
            <HelpButton topic="assistant" class="chat__help" />
          </p>
          <p v-if="chat.webMcpMessage || chat.webMcpFailureText" class="chat__warn" role="status" data-testid="ai-webmcp-message">{{ [chat.webMcpFailureText, chat.webMcpMessage].filter(Boolean).join(' ') }}</p>
          <BrowserAgentSetup v-if="chat.webMcp === 'on'" />
          <p v-if="assistant.storageNote" class="chat__warn" role="status" data-testid="assistant-storage-note">
            {{ assistant.storageNote }}
          </p>
        </div>

        <ol v-show="!linked" ref="log" class="chat__log" data-testid="ai-transcript" aria-live="polite">
          <li v-if="chat.items.length === 0" class="chat__empty" data-testid="ai-empty">
            Describe a part — “a 40 mm cube with a 10 mm hole through the middle” — and it appears in the viewport.
          </li>
          <template v-for="(item, index) in chat.items" :key="index">
            <li v-if="item.kind === 'user'" class="chat__bubble chat__bubble--user" data-testid="ai-user-message">
              {{ item.text }}<span v-if="item.images > 0" class="chat__images"> · {{ item.images }} image{{ item.images === 1 ? '' : 's' }}</span>
            </li>
            <li v-else-if="item.kind === 'assistant'" class="chat__bubble" data-testid="ai-assistant-message">{{ item.text }}</li>
            <li v-else-if="item.kind === 'tool'">
              <ActivityRow
                :item="item"
                :next="nextStepAfter(chat.items, index) ?? ''"
                :selectable="selectable(item)"
                @select="agent.selectBodies($event)"
              />
              <!-- TODO/ui-205: a strength check's numbers and its Show on part marker. -->
              <AnalysisResultCard v-if="item.analysis" :item="item" />
            </li>
            <li v-else-if="item.kind === 'notice'" class="chat__notice" :data-level="item.level" data-testid="ai-notice">{{ item.message }}</li>
          </template>
        </ol>

        <!-- TODO/ai-008: a proposed Save is pinned outside the scrolling log, so it is readable at phone height. -->
        <SaveProposal
          v-if="pinnedSave"
          v-show="!linked"
          :item="pinnedSave.item"
          :busy="chat.running"
          @confirm="agent.confirmSave(pinnedSave.index)"
          @cancel="agent.cancelSave(pinnedSave.index)"
        />

        <!-- TODO/ai-033: outside v-show="!linked", so a live or WebMCP agent's stop is seen too. -->
        <p v-if="aiLimit.stoppedAt !== null" class="chat__notice chat__limit-stop" role="status" data-testid="ai-step-limit-notice">
          This turn reached the project's limit of {{ formatSteps(aiLimit.stoppedAt) }} steps.
          <BaseButton class="chat__chip" narrow data-testid="ai-step-limit-from-notice" @click="aiLimit.openFromNotice()">Change limit…</BaseButton>
        </p>

        <div class="chat__bar">
          <BaseButton
            class="chat__undo"
            narrow
            data-testid="ai-undo-turn"
            :disabled="!chat.canUndoTurn"
            title="Take back everything the assistant did in its last turn"
            @click="agent.undoTurn()"
          >
            Undo AI turn
          </BaseButton>
          <!-- TODO/ai-033: in the bar, not .chat__meta, which hides while an agent is connected. -->
          <BaseButton
            class="chat__chip"
            narrow
            data-testid="ai-step-limit-open"
            :data-untrusted="aiLimit.untrusted ? 'true' : 'false'"
            title="How many steps one AI turn may build in this project"
            @click="aiLimit.open()"
          >
            Limit: {{ aiLimit.label }}<span class="chat__limit-unit"> steps</span>
          </BaseButton>
          <BaseButton
            v-if="selectedBody"
            v-show="!linked"
            class="chat__chip"
            narrow
            data-testid="ai-ask-selection"
            @click="askAboutSelection()"
          >
            Ask about {{ selectedBody.name }}
          </BaseButton>
          <TokenReadout v-show="!linked" :usage="chat.usage" :cost="chat.turnCost" :session="chat.sessionCost" />
        </div>
      </div>

      <Composer v-show="!linked" />
    </template>
  </section>
</template>

<style scoped>
/* Phone and tablet first: a bottom sheet over the viewport, translucent so the model shows through. */
.chat {
  --layout-chat-sheet-height: 36dvh;
  position: fixed;
  left: 0;
  right: 0;
  bottom: var(--layout-kb-inset);
  z-index: var(--z-chat);
  box-sizing: border-box;
  height: var(--layout-chat-sheet-height);
  max-height: calc(100dvh - var(--layout-kb-inset) - 60px);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-5) var(--space-4h);
  border-top: 1px solid var(--border-strong);
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: color-mix(in srgb, var(--surface-1) 95%, transparent);
  backdrop-filter: var(--blur-panel);
  color: var(--text-1);
}

/* A sheet (below 1100 px): the strip at the app's foot stays in view, so its buttons can be pressed (`TODO/ui-223`,
   `TODO/ui-228`). A raised keyboard is over the strip, so the sheet takes whichever is taller, not their sum. */
@media (max-width: 1099px) {
  .chat {
    bottom: max(var(--layout-kb-inset), var(--layout-app-strip-height));
    max-height: calc(100dvh - max(var(--layout-kb-inset), var(--layout-app-strip-height)) - 60px);
  }
}

.chat[data-sheet='peek'] {
  --layout-chat-sheet-height: auto;
}

/* `TODO/ui-071`: connected, the sheet is its header and one row, whatever height was chosen. */
@media (max-width: 1099px) {
  .chat.chat--linked[data-sheet] {
    --layout-chat-sheet-height: auto;
  }
}

.chat[data-sheet='full'] {
  --layout-chat-sheet-height: 60dvh;
}

/*
 * `TODO/ui-142`: at phone width the half sheet's header (two rows), model line, bar and composer
 * used to leave the transcript a 26 px strip (0 with a body selected), so an activity row was out
 * of sight until Tall. Half is taller here, Tall taller still, and the connection line (the
 * header's dot already shows the state; a failure still shows its text) folds away in Half.
 */
@media (max-width: 480px) {
  .chat[data-sheet='half'] {
    --layout-chat-sheet-height: 50dvh;
  }

  .chat[data-sheet='full'] {
    --layout-chat-sheet-height: 68dvh;
  }

  .chat[data-sheet='half'] .chat__connection:not([data-status='failed']) {
    display: none;
  }
}

/* `TODO/ui-233`: no box of its own, so the parts are the sheet's own flex items (see below). */
.chat__body {
  display: contents;
}

/*
 * `TODO/ui-182`: with the **Connect an agent** card on offer and a turn in the transcript, a short
 * phone (360x640, 375x667) ran out of room: the card, already squeezed to nothing, still left Send
 * past the screen. The card folds to its 44 px title row (it does not shrink the target), so Half is
 * a little taller there; opened again it takes the Tall height and scrolls inside what is left.
 */
@media (max-width: 480px) and (max-height: 720px) {
  /* `TODO/ui-233`: at 568 px high a half is less than the header, a row of conversation, the bar and
     the composer need, so Half has a floor. `AppView` insets the viewport by the same. */
  .chat[data-sheet='half'] {
    --layout-chat-sheet-height: max(50dvh, 19rem);
  }

  /* A Save proposal waiting for its answer needs its own height, or its buttons sit on the edge. */
  .chat--deciding[data-sheet='half'] {
    --layout-chat-sheet-height: max(50dvh, 22.5rem);
  }

  .chat[data-sheet='half'][data-card='folded'] {
    --layout-chat-sheet-height: 63dvh;
  }

  .chat[data-sheet='half'][data-card='open'] {
    --layout-chat-sheet-height: max(68dvh, 27rem);
  }

  /* Beside **Ask about**, Half leaves the token readout and the step limit to Tall, so that
     **Undo AI turn** fits (the limit is kept when it is warning that the project raised it). */
  .chat[data-sheet='half'] .chat__bar > .usage,
  .chat[data-sheet='half'] .chat__bar:has([data-testid='ai-ask-selection']) > [data-untrusted='false'] {
    display: none;
  }
}

/*
 * `TODO/ui-236`: the same fault from 481 to 1099 px wide in a window under 700 px tall (a short split
 * window, a phone held sideways): 36 % of the height did not hold the header, the Model line, the bar and
 * the composer. The header is one row here, so the floors are 3rem under the phone's. `AppView` insets the
 * viewport by the same heights.
 */
@media (min-width: 481px) and (max-width: 1099px) and (max-height: 699px) {
  .chat[data-sheet='half'] {
    --layout-chat-sheet-height: max(36dvh, 16rem);
  }

  /* Never less than Half. */
  .chat[data-sheet='full'] {
    --layout-chat-sheet-height: max(60dvh, 20rem);
  }

  .chat[data-sheet='half'][data-card='open']:not(.chat--linked) {
    --layout-chat-sheet-height: max(60dvh, 20rem);
  }
}

/* A Save proposal, or the card's folded row, needs more height to be seen without scrolling. Not below
   500 px, where it would leave no viewport: there the body scrolls. Not the linked sheet, which is compact. */
@media (min-width: 481px) and (max-width: 1099px) and (min-height: 500px) and (max-height: 699px) {
  .chat--deciding[data-sheet='half'],
  .chat[data-sheet='half'][data-card='folded']:not(.chat--linked) {
    --layout-chat-sheet-height: max(36dvh, 19.5rem);
  }
}

/* `TODO/ui-233`, `ui-236`: in a short window the composer is held at the sheet's foot and what is above it
   scrolls, so the message box and Send stay in view whatever else the sheet is showing, or with a keyboard up. */
@media (max-width: 480px) and (max-height: 720px), (min-width: 481px) and (max-width: 1099px) and (max-height: 699px) {
  .chat__body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    gap: var(--space-3);
  }

  .chat__meta,
  .chat__body > .save,
  .chat__bar,
  .chat__limit-stop {
    flex-shrink: 0;
  }

  /* The conversation keeps a row's height to read and scroll, and takes whatever is left over. */
  .chat .chat__body > .chat__log {
    flex: 1 0 3.75rem;
  }

  /* Before the first turn the offered card keeps enough height to be read as a card. */
  .chat[data-card='none'] .chat__connect-card {
    flex-shrink: 0;
    max-height: 6rem;
  }

  /* Half leaves the Model line, only read or set once in a while, to Tall (kept when it is the way out:
     no key, or a failure). */
  .chat[data-sheet='half'] .chat__connection:not([data-status='failed']) {
    display: none;
  }

  .chat[data-sheet='half'] .chat__connection:not([data-status='failed']) + .chat__model:has(strong) {
    display: none;
  }

  /* The folded row keeps its whole 44 px target: it is never the one that gives up height. */
  .chat[data-card='folded'] .chat__connect-card {
    flex-shrink: 0;
    overflow: visible;
  }

  .chat[data-card='open'] .chat__connect-card {
    flex: 1 1 6rem;
    min-height: 6rem;
    max-height: none;
  }
}

/*
 * `TODO/ui-240`: from 700 px tall up, the same window still had no room while the **Connect an agent** card
 * was offered (Send ran out of the sheet up to 879 px after a turn, 912 px with no key, about 1,000 px with
 * access on or the step-limit notice, and the card was a 22 px sliver). So while the card is offered the
 * composer is held at the sheet's foot at any height, which changes nothing where it all fits.
 */
@media (min-width: 481px) and (max-width: 1099px) and (min-height: 700px) {
  .chat:has(.chat__connect-card) .chat__body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    gap: var(--space-3);
  }

  .chat:has(.chat__connect-card) :is(.chat__meta, .chat__body > .save, .chat__bar, .chat__limit-stop) {
    flex-shrink: 0;
  }

  /* The card's title row is never cut; its share stays the sheet's, not the scrolling body's. */
  .chat:has(.chat__connect-card) .chat__connect-card {
    min-height: var(--tap);
    max-height: calc(var(--layout-chat-sheet-height) * 0.38);
  }
}

/* Up to 919 px tall, where the ordinary states did not fit, Half has a floor and leaves the Model line to
   Tall, and the card folds after a turn (`ConnectAgentCard.vue`). `AppView` insets the viewport to match. */
@media (min-width: 481px) and (max-width: 1099px) and (min-height: 700px) and (max-height: 919px) {
  .chat[data-sheet='half']:has(.chat__connect-card) {
    --layout-chat-sheet-height: max(36dvh, 20rem);
  }

  .chat[data-sheet='half'][data-card='open']:has(.chat__connect-card) {
    --layout-chat-sheet-height: max(60dvh, 20rem);
  }

  .chat[data-sheet='half']:has(.chat__connect-card) .chat__connection:not([data-status='failed']),
  .chat[data-sheet='half']:has(.chat__connect-card) .chat__connection:not([data-status='failed']) + .chat__model:has(strong) {
    display: none;
  }

  .chat[data-card='folded'] .chat__connect-card {
    flex-shrink: 0;
    overflow: visible;
  }

  .chat[data-card='open'] .chat__connect-card {
    flex: 1 1 6rem;
    min-height: 6rem;
    max-height: none;
  }
}

/* `TODO/ui-233`: below this height Tall's share does not hold the Model line, the bar, the composer and more
   conversation than Half, so Tall is all there is under the header. */
@media (max-width: 480px) and (max-height: 600px) {
  .chat[data-sheet='full'] {
    --layout-chat-sheet-height: 100dvh; /* `max-height` stops it under the app's header */
  }
}

.chat__help {
  /* A 44px target that adds no height to the Model line. */
  margin: -6px -8px -6px auto;
}

/* Never shrunk by the sheet's column: when the row wraps (a narrow column, the Browser agents
   chip), the header grows instead of drawing its second line over the text below. */
.chat__head {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
  row-gap: var(--space-2);
  min-height: var(--tap);
}

.chat__scripted {
  flex: none;
  padding: var(--space-1) var(--space-4);
  border: 1px dashed var(--warn);
  border-radius: var(--radius-pill);
  color: var(--warn);
  font-size: var(--text-size-sm);
  font-weight: var(--weight-medium);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.chat__title {
  font-size: var(--text-size-lg);
}

.chat__status {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.chat__heights {
  display: flex;
}

.chat__heights .chat__height {
  padding: 0 var(--space-4);
  border-radius: 0;
}

/* `TODO/ai-017`: a 44px toggle; the accent when it is on, like the height buttons. */
.chat__head .chat__watch {
  flex: none;
  padding: 0 var(--space-4);
}

/* At phone width the status line holds the title, the status, Watch, three heights and Close:
   it wraps rather than pushing Close off-screen (the Scripted badge is what tips it over). */
@media (max-width: 480px) {
  .chat__head {
    flex-wrap: wrap;
  }
}

.chat__meta p {
  margin: 0;
}

.chat__connection {
  font-size: var(--text-size-sm);
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.chat__connection[data-status='failed'] {
  color: var(--danger);
}

.chat__model {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  flex-wrap: wrap;
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.chat__model .chat__link {
  padding: 0 var(--space-4h);
}

.chat__warn {
  font-size: var(--text-size-sm);
  color: var(--warn);
}

.chat__connect-card {
  /* `TODO/ai-058`: the card scrolls inside its share of the panel, so the transcript and composer
     below it always keep room (the sheet is only 36dvh at half height). */
  flex: 0 1 auto;
  min-height: 0;
  max-height: 38%;
  overflow-y: auto;
}

/* The transcript never collapses to nothing while the card is above it. */
.chat__connect-card ~ .chat__log {
  min-height: 4rem;
}

/*
 * Once there is a conversation, the card gives up its height first, so the newest activity row and
 * the line under it stay in view (`TODO/ui-142`, `TODO/testing-062`). A flex basis, not a bigger
 * minimum: on a phone too short to hold both, the log still falls back to the minimum above.
 */
.chat__connect-card:has(~ .chat__log > li + li) {
  flex-shrink: 999;
}

.chat__connect-card ~ .chat__log:has(> li + li) {
  flex-basis: 5.5rem;
}

.chat__log {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.chat__empty,
.chat__notice {
  font-size: var(--text-size-sm);
  line-height: 1.5;
  color: var(--text-2);
}

.chat__notice[data-level='failed'] {
  color: var(--danger);
}

.chat__bubble {
  align-self: flex-start;
  max-width: 92%;
  padding: var(--space-3) var(--space-4h);
  border-radius: var(--radius-md);
  background: var(--surface-2);
  font-size: var(--text-size-lg);
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.chat__bubble--user {
  align-self: flex-end;
  background: color-mix(in srgb, var(--accent) 22%, var(--surface-2));
}

.chat__images {
  color: var(--text-2);
}

.chat__bar {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.chat__undo,
.chat__bar .chat__chip,
.chat__notice .chat__chip {
  padding: 0 var(--space-5);
}

.chat__limit-stop {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
  margin: 0;
}

/* `TODO/ai-033`: at phone width the bar is already full; the button reads "Limit: 1,000". */
@media (max-width: 480px) {
  .chat__limit-unit {
    display: none;
  }
}

/* Laptop: a persistent column beside the viewport (a grid cell of `.app__body`), not an overlay. */
/*
 * TODO/ai-008: while a Save proposal waits for an answer, the bottom sheet folds away the static
 * connection lines (the header's dot still shows the state), so the proposal, the bar and the
 * composer all fit the half-height sheet at phone size.
 */
@media (max-width: 1099px) {
  .chat--deciding .chat__meta {
    display: none;
  }
}

@media (min-width: 1100px) {
  .chat {
    position: static;
    height: auto;
    max-height: none;
    min-height: 0;
    border-top: 0;
    border-left: 1px solid var(--border-strong);
    border-radius: 0;
    background: var(--surface-1);
    backdrop-filter: none;
  }

  /* The fold/half/tall control is a small-screen device; a column has one height. */
  .chat__heights {
    display: none;
  }
}
</style>
