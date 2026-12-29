const plugin = await import('./index.js')
const handlers = new Map()
const warnings = []
const ctx = {
  logger: { warn: (message) => warnings.push(message) },
  on: (name, handler) => { handlers.set(name, handler) },
}
plugin.apply(ctx)

const NUL = '\u0000'
const preStep = handlers.get('agent/pre-step')
const postExecute = handlers.get('tools/post-execute')
let failures = 0
function check(label, condition) {
  if (condition) console.log('PASS', label)
  else { failures += 1; console.log('FAIL', label) }
}

// 1. pre-step: NUL in admitted user message is replaced, original untouched
const originalText = 'head' + NUL + 'tail'
const userMessage = { role: 'user', content: [{ type: 'text', text: originalText }] }
const preDecision = await preStep({}, async () => ({ kind: 'enter', messages: [userMessage] }))
check('pre-step replaces NUL', preDecision.kind === 'enter'
  && preDecision.messages[0].content[0].text === 'head<NUL>tail')
check('pre-step does not mutate source', userMessage.content[0].text === originalText)

// 2. pre-step: reject decision passes through unchanged
const reject = { kind: 'reject' }
const rejected = await preStep({}, async () => reject)
check('pre-step reject passthrough', rejected === reject)

// 3. pre-step: no NUL keeps the same array reference
const cleanMessages = [{ role: 'user', content: [{ type: 'text', text: 'clean' }] }]
const cleanDecision = await preStep({}, async () => ({ kind: 'enter', messages: cleanMessages }))
check('pre-step clean keeps reference', cleanDecision.messages === cleanMessages)

// 4. post-execute: NUL in result content replaced
const result = { content: [{ type: 'text', text: 'x' + NUL + 'y' }], isError: false }
const toolDecision = await postExecute({ name: 'pwsh' }, result, async () => ({ kind: 'accept' }))
check('post-execute replaces NUL', toolDecision.kind === 'accept'
  && toolDecision.content[0].text === 'x<NUL>y')
check('post-execute does not mutate result', result.content[0].text === 'x' + NUL + 'y')

// 5. post-execute: downstream content override is scrubbed too
const override = { content: [{ type: 'text', text: NUL + NUL }], isError: false }
const overrideDecision = await postExecute({ name: 'read' }, result, async () => ({ kind: 'accept', content: override.content }))
check('post-execute scrubs override content', overrideDecision.content[0].text === '<NUL><NUL>')

// 6. post-execute: blocked decision is returned untouched
const blocked = { kind: 'block', feedback: 'no' }
const blockedResult = await postExecute({ name: 'pwsh' }, result, async () => blocked)
check('post-execute non-accept passthrough', blockedResult === blocked)

// 7. post-execute: clean content keeps reference and no extra content key
const cleanResult = { content: [{ type: 'text', text: 'clean' }], isError: false }
const accepted = await postExecute({ name: 'pwsh' }, cleanResult, async () => ({ kind: 'accept' }))
check('post-execute clean decision untouched', accepted.kind === 'accept' && !('content' in accepted))

check('warnings emitted for replacements', warnings.length === 3)
console.log('warnings=', warnings)
console.log(failures === 0 ? 'ALL PASS' : `FAILURES=${failures}`)
process.exit(failures === 0 ? 0 : 1)
