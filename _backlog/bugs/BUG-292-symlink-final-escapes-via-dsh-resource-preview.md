---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-292: 点击 case-symlink 的 FINAL 链接通过 dsh-resource://file/ 穿透符号链接泄露外部文件

## 症状

在真实 DSH Web GUI 中打开 `case-symlink`（其 `deliverables` 目录或 `deliverables/FINAL.md` 为指向工作区外部敏感文件的符号链接）后，点击简报页脚或交付卡中的 `FINAL` 链接：

- HTTP 路由 `/bizsim/final` 能正确返回 `400 symlink-final` 拦截；
- **但在真实 DSH 宿主界面内点击 `FINAL` 时，右侧原生文档预览窗格（`ui-sidebar-documentpreview`）直接跟随符号链接打开了工作区之外的目标文件，把 `OUTSIDE SECRET / Never serve this.` 明文展示在屏幕上。**

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/primitives.mjs` 的 `FinalLink` / `EvidenceFooter` 与 `packages/bizsim-pack/src/client/dsh-primitives.mjs` 的 `openCaseDocument` 在检测到宿主提供 `sidebarRight.openResource` 时，先拼出 `dsh-resource://file/session/<sessionId>/<runPath>/deliverables/FINAL.md` 交由 DSH 宿主文档预览服务读取磁盘文件，随后才调用 `event.preventDefault()` 抑制原本的 `/bizsim/final` 跳转。客户端既未检查投影状态中的 `p.final.exists` / symlink containment（且当 `deliverables/` 为符号链接目录时，`deliverables/FINAL.md` 仍能被 DSH 原生 file-resource 读取而绕过 BizSim 的 `/bizsim/final` `finalFile`  containment 检查）。
- **Adjacent boundaries**: 工作区内部的合法交付物（`FINAL.md`、`BASIS.md`、`SCENARIOS.md`、`ASSESSMENT.md`、`PANEL.md`）必须继续正常使用宿主原生分屏预览；越权符号链接指向的工作区外文件无论是点击页脚链接还是点击回合交付卡「分屏预览 FINAL」，都绝不能绕过 `/bizsim/final` 或投影 containment 检查把外部内容喂给 `openResource`。
- **Falsifiable observation**: 对 `case-symlink` 在真实 DSH 宿主点击 `FINAL` 时，若不再打开外部文件内容 `OUTSIDE SECRET`，而是禁用或走受控拒绝提示（与 `/bizsim/final` 语义一致），即证明根因成立并修复。

## 复现

1. 构造符号链接案件 `case-symlink`（将 `deliverables` 软链到工作区外含 `OUTSIDE SECRET` 文本的目录）。
2. 在隔离 DSH Web GUI 中打开绑定了该案的活跃会话，打开右侧 `BizSim` 简报并点击底部的 `FINAL` 链接。
3. 观察右侧弹出的文档分屏窗格（实机截图：`runtime/e2e/audit-r2/wave2a/07-symlink-final-click.png`；JSON 记录：`runtime/e2e/audit-r2/wave2a/report.json` `B6.symlink-final-refused-no-outside-leak`）。

## 本该红的检查

- `probes/e2e/journey.mjs` `J9` 仅用 `fetch('/bizsim/final?...')` 校验了 HTTP 路由返回 `400 symlink-final`，未点击页面上的真实 `FINAL` DOM 链接校验 `openResource('dsh-resource://file/...')` 的实机宿主渲染结果。

## 修复编组

- 编组: cluster
- 共同契约: 客户端 `FinalLink` / `EvidenceFooter` / `DeliverableTurnCard` 与投影 `final`/`errors` 必须对缺失文件与符号链接拒止保持一致的门禁，未验证通过的受阻路径不得送入宿主 `openResource('dsh-resource://file/...')`。
- 同组: BUG-292, BUG-298

## 修好判据

- `case-symlink` 在真实 DSH 宿主界面内点击 `FINAL` 或「分屏预览 FINAL」时不打开 `dsh-resource://file/...` 外部文件、不泄露外部内容、且给出安全拒止或隐藏入口；服务端与客户端 containment 测试绿灯。
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/dsh-primitives.mjs`（`openCaseDocument`、`sessionFileAddress`）
- `packages/bizsim-pack/src/client/primitives.mjs`（`FinalLink`、`EvidenceFooter`）
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`DeliverableTurnCard`）
- `packages/bizsim-pack/src/cockpit/projection.mjs`（`final` 状态与 symlink error 投影）
