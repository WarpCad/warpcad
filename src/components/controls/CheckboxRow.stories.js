// SPDX-License-Identifier: AGPL-3.0-or-later
import CheckboxRow from './CheckboxRow.vue'

/** @type {import('@storybook/vue3-vite').Meta} */
export default { title: 'controls/CheckboxRow', component: CheckboxRow }

export const Default = {
  render: () => ({ components: { CheckboxRow }, template: '<CheckboxRow checked>Keep direction</CheckboxRow>' }),
}

export const Radio = {
  render: () => ({ components: { CheckboxRow }, template: '<CheckboxRow type="radio" name="who" checked>Secret</CheckboxRow>' }),
}

export const Disabled = {
  render: () => ({ components: { CheckboxRow }, template: '<CheckboxRow disabled>Align phase</CheckboxRow>' }),
}
