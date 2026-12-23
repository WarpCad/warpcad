// SPDX-License-Identifier: AGPL-3.0-or-later
import SideChooser from './SideChooser.vue'

/** @type {import('@storybook/vue3-vite').Meta} */
export default { title: 'controls/SideChooser', component: SideChooser }

export const Sides = { args: { modelValue: '-x', label: 'Held at' } }

export const Axes = { args: { modelValue: 'x', label: 'Supports along', axes: true } }
