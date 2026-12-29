# dsh-prompt-nul-guard

**提示词 NUL 防护 · Prompt NUL Guard**

> 一个 DSH 插件：把模型可见对话文本中的 U+0000（NUL）替换掉，避免 OpenAI 兼容网关（如 TokenRouter）因 `Prompt text cannot contain a NUL (U+0000) character` 拒绝请求。
>
> A DSH plugin that keeps U+0000 (NUL) out of model-visible conversation text, so OpenAI-compatible gateways such as TokenRouter do not reject a request with `Prompt text cannot contain a NUL (U+0000) character`.

---

## 中文

### 行为

- `tools/post-execute`（最外层）：在其他监听器都做出决定之后，把最终工具结果内容（以及 `value`、`additionalContexts`，如存在）中的每个 U+0000 替换为可见标记 `<NUL>`。持久化的 `tool/result` 消息因此不再包含 NUL。
- `agent/pre-step`（最外层）：在步骤提交前，把已接纳用户消息批次中的 U+0000 替换为 `<NUL>`，覆盖粘贴的二进制文本和从文件派生的消息内容。
- 每次替换都会通过 Harness logger 以 `warn` 级别输出被替换的数量和工具名。

### 限制

- 模型生成的 assistant 文本和工具调用参数在进入时不会被改写；模型自己在后续工具调用参数中发出的 NUL，只有在下一次请求时才会被处理。本安装的会话历史中尚未出现这种情况。
- 已经包含 NUL 工具结果的旧会话仍会在日志里保留这些字节（由它们构建的请求仍会被网关拒绝）。恢复这些会话前，请先用单独的修复脚本清理日志。

### 安装

克隆本仓库后，把克隆目录作为 bundle 安装：

- 在 DSH 中：**Plugins → Add plugin → local directory**，指向克隆得到的文件夹。
- 或用程序调用 `plugin_manager`：`action: install_bundle`，`target` 设为克隆目录的路径。

### 测试

```bash
node test.mjs
```

成功时输出 `ALL PASS`（退出码 0）。

---

## English

### Behavior

- `tools/post-execute` (outermost): after all other listeners decide, replaces every U+0000 in the final tool-result content (and `value`, `additionalContexts` when present) with the visible marker `<NUL>`. The durable `tool/result` message therefore never contains a NUL.
- `agent/pre-step` (outermost): replaces U+0000 in the admitted user-message batch before the step commits it. Covers pasted binary text and file-derived message content.
- Every replacement is announced through the Harness logger at `warn` level with the count and tool name.

### Limits

- Model-generated assistant text and tool-call arguments are not rewritten on their way in; a NUL the model itself emits in a later tool-call argument is only seen by the next request. That case has not occurred in this installation's session history.
- Sessions already holding NUL tool results keep those bytes in their logs (a request built from them is still rejected by the gateway). Repair those logs with a separate repair script before resuming.

### Install

Clone this repository, then install the cloned directory as a bundle:

- In DSH: **Plugins → Add plugin → local directory**, pointing at the cloned folder.
- Programmatically: `plugin_manager` with `action: install_bundle`, `target` set to the cloned directory path.

### Test

```bash
node test.mjs
```

Prints `ALL PASS` (exit code 0) on success.
