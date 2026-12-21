// SPDX-License-Identifier: AGPL-3.0-or-later
// What a skill's Markdown names in code, for `mcp/skills.spec.js` to check against the registries.
// The server never reads a skill this way, so it lives with the spec (`TODO/core-131`).

/**
 * The text a skill writes as code: inline `…` spans and fenced blocks.
 *
 * @param {string} markdown
 * @returns {string[]}
 */
function codeIn(markdown) {
  const fenced = [...markdown.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map((match) => match[1])
  const rest = markdown.replace(/^```[^\n]*\n[\s\S]*?^```/gm, '')
  const inline = [...rest.matchAll(/`([^`\n]+)`/g)].map((match) => match[1])
  return [...fenced, ...inline]
}

/**
 * The tool names a skill mentions, so a spec can check each against the one registry
 * (`TODO/ai-035` point 3: no second tool list). In code only: every snake_case word
 * (`describe_scene`; the rule `src/ai/mcpInstructions.spec.js` uses), and every lowercase word
 * written as a call, `name {` (`measure { ids }`). Skills therefore write a one-word tool as a
 * call, never bare.
 *
 * @param {string} markdown
 * @returns {string[]} Sorted, each once.
 */
export function mentionedToolNames(markdown) {
  const names = new Set()
  for (const code of codeIn(markdown)) {
    for (const match of code.matchAll(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g)) names.add(match[0])
    for (const match of code.matchAll(/(?<![\w.:"])([a-z][a-z0-9]*) ?\{/g)) names.add(match[1])
  }
  return [...names].sort()
}

/**
 * The op names a skill mentions in code: `family.name` where `family` is one of `families`
 * (`boolean`, `modify`, …), so a param path like `jointOptions.stock` is not taken for an op.
 *
 * @param {string} markdown
 * @param {readonly string[]} families
 * @returns {string[]} Sorted, each once.
 */
export function mentionedOpNames(markdown, families) {
  const known = new Set(families)
  const names = new Set()
  for (const code of codeIn(markdown)) {
    for (const match of code.matchAll(/\b([a-z]+)\.([a-zA-Z][a-zA-Z0-9]*)\b/g)) {
      if (known.has(match[1])) names.add(match[0])
    }
  }
  return [...names].sort()
}
