// SPDX-License-Identifier: AGPL-3.0-or-later
import TextArea from './TextArea.vue'

/** @type {import('@storybook/vue3-vite').Meta} */
export default { title: 'controls/TextArea', component: TextArea }

export const Default = { args: { modelValue: 'Four walls at 1.6 mm,\nprinted in PETG.', rows: 3 } }
export const Mono = { args: { modelValue: 'width * 2 + clearance', mono: true, rows: 2 } }
