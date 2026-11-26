---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-298: not_ready 缺失 FINAL.md 时仍渲染可点击链接并弹出文件不存在错误页

## 症状

当案件尚处于 `not_ready`（例如刚立项还缺 `brief`、连 `deliverables/FINAL.md` 都尚未生成）时：

- `Brief`（及预览面板）中的提示框 `简报还没准备好: 还缺 brief` 下方依然直接展示了一个蓝色的可点击 **`FINAL`** 链接；
- 用户出于好奇点击这个 `FINAL` 后，右侧直接分屏打开一个空文档 Tab：`FINAL.md` → 居中提示 **`文件不存在，可能已被移动或删除`**，体验像是产品链接坏掉了。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/brief.mjs` 的 `briefNotReady` 直接无条件渲染了 `FinalLink`，而未判断当前案件是否真的存在可读产物 `p.final && p.final.exists`；点击后 `openCaseDocument` 无条件调用宿主 `openResource` 去打开不存在的 `deliverables/FINAL.md`，触发 DSH 文档浏览器的文件缺失错误占位页。
- **Adjacent boundaries**: 当处于 `not_ready` 但历史/提前已生成可读 `deliverables/FINAL.md`（或处于 `legacy` 模式且 `FINAL.md` 真实存在）时，链接仍应保持可用；只有缺失或受 symlink containment 阻断时才不该引导点击一个必然报错的空链。
- **Falsifiable observation**: 对无 `deliverables/FINAL.md` 的 `case-notready` 查看简报与预览，修复前点击 `FINAL` 弹出「文件不存在」空页（`runtime/e2e/audit-r2/wave2a/06-notready-final-click.png`）；修复后不再呈现死链接或仅在 `p.final?.exists` 时提供可点预览。

## 复现

1. 打开无 `deliverables/FINAL.md` 的 `not_ready` 案件（如刚 `init` 完的新案）。
2. 在右侧 `BizSim` 简报中点击蓝色 `FINAL` 链接。
3. 实机截图：`runtime/e2e/audit-r2/wave2a/06-notready-final-click.png`。

## 本该红的检查

- 既有测试只测了 `briefNotReady` 输出包含 `brief.final` 文案，没有对“缺失 `FINAL.md` 文件时点击该入口在真实宿主上的反馈”做端到端可见性校验。

## 修复编组

- 编组: cluster
- 共同契约: 客户端 `FinalLink` / `EvidenceFooter` / `DeliverableTurnCard` 与投影 `final`/`errors` 必须对缺失文件与符号链接拒止保持一致的门禁，未验证通过的受阻路径不得送入宿主 `openResource('dsh-resource://file/...')`。
- 同组: BUG-292

## 修好判据

- 当 `FINAL.md` 不存在（`!p.final?.exists`）时，`briefNotReady` / `EvidenceFooter` 不再给出误导性死链（或明确标注尚未产出），不再触发「文件不存在」分屏报错框。
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `briefNotReady omits FinalLink when deliverables FINAL.md does not exist`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`briefNotReady`）
- `packages/bizsim-pack/src/client/primitives.mjs`（`FinalLink`、`EvidenceFooter`）
