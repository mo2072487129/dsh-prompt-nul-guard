# dsh-prompt-nul-guard

Keeps U+0000 (NUL) out of model-visible conversation text, so OpenAI-compatible gateways such as TokenRouter do not reject a request with `Prompt text cannot contain a NUL (U+0000) character`.

## Behavior

- `tools/post-execute` (outermost): after all other listeners decide, replaces every U+0000 in the final tool-result content (and `value`, `additionalContexts` when present) with the visible marker `<NUL>`. The durable `tool/result` message therefore never contains a NUL.
- `agent/pre-step` (outermost): replaces U+0000 in the admitted user-message batch before the step commits it. Covers pasted binary text and file-derived message content.
- Every replacement is announced through the Harness logger at `warn` level with the count and tool name.

## Limits

- Model-generated assistant text and tool-call arguments are not rewritten on their way in; a NUL the model itself emits in a later tool-call argument is only seen by the next request. That case has not occurred in this installation's session history.
- Sessions already holding NUL tool results keep those bytes in their logs (a request built from them is still rejected by the gateway). Repair those logs with a separate repair script before resuming.

## Install

Clone this repository, then install the cloned directory as a bundle:

- In DSH: **Plugins → Add plugin → local directory**, pointing at the cloned folder.
- Programmatically: `plugin_manager` with `action: install_bundle`, `target` set to the cloned directory path.

## Test

```bash
node test.mjs
```

Prints `ALL PASS` (exit code 0) on success.
