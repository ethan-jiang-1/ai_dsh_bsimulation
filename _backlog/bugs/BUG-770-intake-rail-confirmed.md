---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
---

# BUG-770: The process rail says a brand-new case's intake is confirmed while the frame gate fails

## 症状

一个刚 `bsim init`（phase `intake`，GOAL.md 仍是模板）的案件：

~~~text
process rail: 立项 | 进行中 | 问题、边界与成功标准已确认
decisions/DECISIONS.md: 只有表头（无 frame_run 行）
frame/GOAL.md: 仍是模板（Fill every section / <what decision this run serves…> / SM-1 空）
bsim check <case> --gate frame -> FAIL frame … "no frame_run decision at intake"
                                  … "RUN.md decision question is missing or pending H0 confirmation"
~~~

`buildProcessDetail` 返回 `summary.key = "intakeConfirmed"`、`artifacts: [{id:"frame",present:true}]`；同一页的 dock 却写「立项待确认」。契约：过程 rail 的摘要必须与阶段状态一致（`run/state` 的 H0 以 `frame_run confirm` 为准）。

## 根因

`packages/bizsim-pack/src/cockpit/process.ts` 的 `summaryOf` 对 intake 用 `present('frame') ? intakeConfirmed : intakePending`，而 `present` 只检查 `frame/GOAL.md` 是否存在（`phaseArtifacts` 的 `artifactPresent`）；`bsim init` 无条件写该模板文件。其他阶段摘要都基于 `phase.state`/已记录决定。边界：`frame_run` 已确认的 intake/framed 案件仍显示已确认；其他阶段摘要不变。

## 复现

~~~sh
node --import tsx/esm -e "
import { buildProcessDetail } from './packages/bizsim-pack/src/cockpit/process.ts'
import { readState } from './packages/bizsim-pack/src/lib/state.ts'
const d = buildProcessDetail(process.argv[1], readState(process.argv[1]))
console.log(d.phases.find(p => p.id === 'intake').summary)
" <fresh-intake-case>
# { key: 'intakeConfirmed' }
node packages/bizsim-pack/scripts/bsim/cli.mjs check <fresh-intake-case> --gate frame  # FAIL
~~~

## 本该红的检查

gate-space：process 摘要的「已确认」谓词；BUG-747 的回归只覆盖 review route 的 skipped 判定。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-763（checks.md 伪造 PASS）、BUG-759（pack 少传 state）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.ts` :: `a fresh intake case reports intakePending until frame_run confirm`
- 边界: 已确认 frame 的 intake/framed 案件仍 intakeConfirmed。

## 修复关联

`packages/bizsim-pack/src/cockpit/process.ts`（`summaryOf`/`phaseArtifacts`）、`tests/lib/cockpit/cockpit-process.spec.ts`。
