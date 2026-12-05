---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-566: FINAL 预览页在 /bizsim/final 拒绝或失败（如符号链接 400）时仍静默复制 3 行摘要并谎报「已复制」

## 症状

- **契约要求**：`openspec/specs/cockpit/projection/spec.md`（"FINAL route and native document previews stay contained and consistent"："every `FINAL` consumer SHALL agree on availability"）与 `openspec/specs/cockpit/ui/spec.md` 要求文档操作栏对 `FINAL.md` 的复制操作真实反映服务端可用性与安全拒绝结果，不得将 4xx/5xx 拒绝伪装为成功复制。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs:9-23, 66-112` 并在真实 `case-symlink` 上实测）：
  1. 对 `case-symlink`（`deliverables` 为越界符号链接），`GET /bizsim/final?run=.../runs/case-symlink` 正确返回 **`HTTP 400 { code: "symlink-final" }`**。
  2. 但用户在文档预览栏点击「一页纸」（复制 `FINAL.md`）时，`readFinalOnePager` 在 `.catch()` 中吞掉 HTTP 400 拒绝并静默回退到 `cachedBriefText(runRoot)`，仅往剪贴板写入 3 行残缺摘要（`case-symlink\nconditional_go\nCash runway...`），随即把按钮文案切换为 **`已复制`（`docActions.copied`）**，完全不告知用户 `FINAL.md` 未能读取！用户粘贴发给管理层时得到的是残缺 3 行而非完整一页纸报告。
  3. 此外，`CASE_PATH_RE`（`surfaces/doc-actions.mjs`）贪婪匹配路径中第一个 `/runs/<x>/`，当项目工作区本身位于名为 `runs` 的祖先目录下（例如 `<home>/runs/proj-a/runs/case-rich/deliverables/FINAL.md`）时，错误提取 `runRoot = "<home>/runs/proj-a"`，导致 `/bizsim/final` 恒返回 404。

## 根因

- **Trigger**：在 `CaseDocActions` 点击「一页纸」复制按钮，而 `/bizsim/final` 返回 400（符号链接/不可读）、404（缺失）或 500；或工作区路径祖先包含 `/runs/` 目录段。
- **Mechanism**：`surfaces/doc-actions.mjs`（`readFinalOnePager`）在非 2xx 错误分支及空响应分支无条件回退返回 `cachedBriefText(runRoot)`，且调用方 `copyOnePager` 无法区分「真正读取到 `FINAL.md`」与「服务端拒绝后降级为 3 行缓存摘要」，直接把状态置为 `copied`；同时 `matchCaseDocPath` 的正则未锚定到末级 `runs/<slug>/<artifact>`，被祖先 `/runs/` 截断。
- **Boundary**：合法常规 `deliverables/FINAL.md` 返回 HTTP 200 非空 Markdown 时，点击「一页纸」必须继续完整复制并显示「已复制」；非案件文档路径继续返回 `null` 不挂载操作栏。
- **Falsifier**：在 `/bizsim/final` 返回 `HTTP 400 (symlink-final)` 时点击 `CaseDocActions` 复制按钮：修复前剪贴板写入 3 行 stub 且按钮变为「已复制」；修复后不谎报「已复制」而是显式报告失败/不可用状态（`docActions.copyFailed` 或拒绝提示），且嵌套 `/runs/` 路径能正确解析最内层 `runRoot`。

## 复现

1. 向运行中 dev GUI 请求 `GET /bizsim/final?run=<workspace>/runs/case-symlink` 验证返回 `HTTP 400 {"code":"symlink-final",...}`。
2. 在挂载了 `case-symlink` 缓存投影的客户端渲染 `CaseDocActions({ absolutePath: '<workspace>/runs/case-symlink/deliverables/FINAL.md' })` 并点击「一页纸」。
3. 观察按钮文案变为 `已复制`，剪贴板内容仅为 3 行 stub：`case-symlink\nconditional_go\nCash runway...`。
4. 调用 `matchCaseDocPath('<home>/runs/proj-a/runs/case-rich/deliverables/FINAL.md')`，返回错误的 `runRoot: "<home>/runs/proj-a"`。

## 本该红的检查

- **断言缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 仅测试了回退能复制文本的旧预期，未对齐 `openspec/specs/cockpit/projection/spec.md` 的 symlink `FINAL` 拒绝一致性契约，也未测试嵌套 `/runs/` 祖先目录路径。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`/bizsim/final` 400/404/500 拒绝时不得谎报「已复制」并复制残缺 stub，且 `matchCaseDocPath` 正确匹配最内层 `runs/<slug>/`）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
