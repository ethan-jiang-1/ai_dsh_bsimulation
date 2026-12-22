---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-gate-placeholder
---

# BUG-979: Zero-width space (`\u200b`) bypasses `isPlaceholderText()` and `writeBrief` → `checkBrief`

## 症状

在占位符前或后插入不可见的零宽空格 `\u200b` 后，`isPlaceholderText()` 全部返回 `false`；将 `brief.call.owner` 设为 `"待定\u200b"` 可完整穿透 `validateBrief`、`writeBrief` 与 `runGate(dir, 'brief')`（全部返回 `ok: true`）。

## 根因

`packages/bizsim-pack/src/lib/document.ts` 的 `isPlaceholderText()` 仅依赖 `String.prototype.trim()`，不会剥离 `\u200b` 等零宽格式字符，且 `BARE_PLACEHOLDER` 使用 `^...$` 全串锚定，导致一个不可见字符就能让所有中英文占位符与纯零宽字符串逃逸校验。（英文 `"TBD\u200b"` 仅因 `brief-core.ts` 另有 `INLINE_PLACEHOLDER = /\b(?:TBD|TODO)\b/i` 侥幸拦住，中文 `"待定\u200b"` 端到端全绿。）

Boundary：正常的含中英文内容及合法标点文本必须不受影响。

## 复现

1. 直接调用 `isPlaceholderText`：
   - `isPlaceholderText("待定\u200b")` → 观察：`false`（预期：`true`）
   - `isPlaceholderText("TBD\u200b")` → 观察：`false`（预期：`true`）
   - `isPlaceholderText("\u200bTBD")` → 观察：`false`（预期：`true`）
   - `isPlaceholderText("\u200b")` → 观察：`false`（预期：`true`）
2. 端到端 brief 往返：将有效 `assessment/DECISION.json` 的 `call.owner` 改为 `"待定\u200b"`：
   - `writeBrief(dir)` → 观察：`ok=true`（预期：`ok=false`）
   - `runGate(dir, 'brief')` → 观察：`ok=true, errors=[]`（预期：`ok=false`）

## 本该红的检查

`tests/lib/gates/bilingual-gates.spec.ts` 与 `round4-field-semantics.spec.ts` 仅测了普通空白与 ASCII 标点，未测零宽字符（`\u200b`/`\u200c`/`\u200d`/`\ufeff`）。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的占位符校验必须复用统一语义且覆盖所有必填列与多行正文块，避免以单列或单行非空蒙混过关。
- 同组: `BUG-973`, `BUG-974`, `BUG-979`

## 修好判据

- 永久回归: `tests/lib/gates/bilingual-gates.spec.ts` :: `isPlaceholderText and brief gate reject zero-width padded placeholders`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/document.ts` (`isPlaceholderText`, `BARE_PLACEHOLDER`)
- `packages/bizsim-pack/src/lib/brief-core.ts`
- `packages/bizsim-pack/src/lib/brief-render.ts`
