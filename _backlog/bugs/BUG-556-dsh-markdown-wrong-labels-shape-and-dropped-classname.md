---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-556: DshMarkdown 传入错误 labels 结构（code 为字符串而非对象）并丢弃 className，破坏代码块无障碍与 Hero 样式

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client uses DSH native primitives, brand identity, and accessible responsive layout" / "Decision view and brief surface present evidence, countercase, and HITL cues"）要求客户端正确委托 DSH 原生 `MarkdownText` 并保持完整样式与无障碍标签。
- **实际观察**（核对 `packages/bizsim-pack/src/client/dsh-primitives.mjs:130, 142-154` 与真实 `vendor/dsh/packages/client/ui-primitives/src/markdown/render.tsx:38-51, 407-409, 756` 及 `MarkdownText.tsx:174-183`）：
  1. `DshMarkdown` 向宿主 `MarkdownText` 传入 `labels: { copy: '', copied: '', code: '', diagram: '' }`。但 DSH `MarkdownLabels` 真实契约是 `{ code: { copyLabel: string; copiedLabel: string; toolbarLabels?: CodeToolbarLabels }; footnotes: string }`。
  2. 因为 `labels.code` 被传成了空字符串 `''`，DSH 渲染代码块时读取 `context.labels.code.copyLabel` / `copiedLabel` 及 `context.labels.footnotes` 全部为 `undefined`，导致代码块复制按钮无 `aria-label` / 提示文案、脚注标题丢失。
  3. 同时 `DshMarkdown` 调用宿主 `MarkdownText` 时完全丢弃了 `props.className`（宿主 `MarkdownText` 本身不接受 `className` prop），导致 `brief.mjs:259` 传入的 `.bsim-hero-reason` 与 `decision-studio.mjs:183` 传入的 `.bsim-studio-headline` 排版样式（字号、字重、间距）在真实 DSH 宿主中全部失效（仅在无原语 fallback 的单测里才生效）。

## 根因

- **Trigger**：在真实 DSH 宿主（存在 `PRIMITIVES.MarkdownText`）渲染 `Brief` 或 `Decision Studio` 的 Hero `confidence_reason`。
- **Mechanism**：`dsh-primitives.mjs`（`MD_LABELS` 与 `DshMarkdown`）未按 `vendor/dsh` 真实 `MarkdownLabels` 类型构造 `labels`（误把 `code` 设为字符串且遗漏 `footnotes`），且直接返回未包裹容器的 `<HostMd>`，丢失了调用方传入的 `className`。
- **Boundary**：货币 `$` 转义逻辑（`escapeCurrencyDollars`）与无原语环境的 `<p className={...}>` 回退行为必须保持不变；双语字典需同步补齐 `copyLabel` / `copiedLabel` / `footnotes` 文案。
- **Falsifier**：在真实 DSH `MarkdownText` 原语下渲染带 `className="bsim-studio-headline"` 与 fenced code block 的 `DshMarkdown`：修复前外层无 `.bsim-studio-headline` 且 `labels.code.copyLabel === undefined`；修复后外层容器携带 `className` 且 `labels` 严格符合 `MarkdownLabels`。

## 复现

1. 核对 `packages/bizsim-pack/src/client/dsh-primitives.mjs:130, 146-151` 与 `vendor/dsh/packages/client/ui-primitives/src/markdown/render.tsx:38-51, 407-409, 756`。
2. 在真实 dev GUI 打开 `case-rich` 的右栏 `简报`，检查 DOM 中 `Cash runway supports a capped pilot...` 区域：完全不存在 `.bsim-hero-reason` 类名（仅存在宿主 `MarkdownText` 内部默认样式）。

## 本该红的检查

- **入口 / 类型缺口**：`tests/contracts/cockpit-documents.spec.mjs` 在无真实 `PRIMITIVES.MarkdownText` 环境下走 `<p className="bsim-hero-reason">` fallback，且 `dsh-client-contracts.spec.mjs` 未对 `DshMarkdown` 传参做 `MarkdownLabels` 类型结构校验。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（真实 `MarkdownText` 渲染 `DshMarkdown` 保留 `className` 包裹并传入完整双语 `MarkdownLabels`）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/dsh-primitives.mjs`
- `vendor/dsh/packages/client/ui-primitives/src/markdown/render.tsx`
- `vendor/dsh/packages/client/ui-primitives/src/markdown/MarkdownText.tsx`
