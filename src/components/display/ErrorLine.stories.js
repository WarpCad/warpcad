// SPDX-License-Identifier: AGPL-3.0-or-later
import ErrorLine from './ErrorLine.vue'

/** @type {import('@storybook/vue3-vite').Meta} */
export default {
  title: 'display/ErrorLine',
  component: ErrorLine,
  args: { text: 'Height must be more than 0 mm.' },
}

export const Danger = {}
export const Warn = { args: { tone: 'warn', text: 'This picture could not be read.' } }
