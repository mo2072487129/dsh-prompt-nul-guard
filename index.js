/**
 * Prompt NUL guard: keep U+0000 out of model-visible conversation text.
 *
 * Two extension points, both outermost in their waterfall so later listeners
 * and the harness core have already produced their decision:
 *   - tools/post-execute: rewrite a tool result's content before it becomes a
 *     durable tool/result message, so the session log never stores a NUL.
 *   - agent/pre-step: rewrite the admitted user-message batch before the step
 *     commits it, covering pasted binary text and file-derived content.
 *
 * Existing sessions that already contain NUL tool results must be repaired
 * separately; this plugin only protects every request built after it loads.
 */

const NUL = '\u0000'
const MARKER = '<NUL>'

/**
 * Deep-copy only the containers along a path that actually contains U+0000.
 * Untouched branches keep their original references and prototypes; only
 * plain JSON containers are traversed so non-plain values pass through.
 */
function scrubNul(value, state) {
  if (typeof value === 'string') {
    if (!value.includes(NUL)) return value
    const pieces = value.split(NUL)
    state.replaced += pieces.length - 1
    return pieces.join(MARKER)
  }
  if (Array.isArray(value)) {
    let changed = false
    const copy = new Array(value.length)
    for (let i = 0; i < value.length; i += 1) {
      const next = scrubNul(value[i], state)
      copy[i] = next
      if (next !== value[i]) changed = true
    }
    return changed ? copy : value
  }
  if (value !== null && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value)
    if (prototype !== Object.prototype && prototype !== null) return value
    let changed = false
    const copy = {}
    for (const key of Object.keys(value)) {
      const next = scrubNul(value[key], state)
      copy[key] = next
      if (next !== value[key]) changed = true
    }
    return changed ? copy : value
  }
  return value
}

export const name = 'prompt-nul-guard'

export function apply(ctx) {
  ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next()
    if (decision.kind !== 'enter') return decision
    const state = { replaced: 0 }
    const messages = scrubNul(decision.messages, state)
    if (state.replaced === 0) return decision
    ctx.logger?.warn(`prompt-nul-guard: replaced ${state.replaced} U+0000 in admitted user messages`)
    return { ...decision, messages }
  }, { prepend: true })

  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    if (decision.kind !== 'accept') return decision
    const state = { replaced: 0 }
    let output = decision
    if (decision.value !== undefined) {
      const value = scrubNul(decision.value, state)
      if (value !== decision.value) output = { ...output, value }
    } else {
      const content = decision.content ?? result.content
      const cleaned = scrubNul(content, state)
      if (cleaned !== content) output = { ...output, content: cleaned }
    }
    if (decision.additionalContexts !== undefined) {
      const contexts = scrubNul(decision.additionalContexts, state)
      if (contexts !== decision.additionalContexts) output = { ...output, additionalContexts: contexts }
    }
    if (state.replaced > 0) {
      ctx.logger?.warn(`prompt-nul-guard: replaced ${state.replaced} U+0000 in ${exec.name} tool result`)
    }
    return output
  }, { prepend: true })
}
