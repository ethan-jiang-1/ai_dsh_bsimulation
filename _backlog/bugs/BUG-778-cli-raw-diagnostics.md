---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
---

# BUG-778: CLI surfaces raw errno and JSON.parse text without naming the artifact

## 症状

~~~text
bsim status package.json          -> bsim: ENOTDIR: not a directory, open '<abs>/package.json/.bsim.lock.tmp-29314-…'
bsim status <case>/state.json     -> 同上（内部 lock temp 路径）
printf '{"run_id":"case-demo","phase":' > state.json
bsim status <case>                -> bsim: Unexpected end of JSON input
bsim import /tmp/no-such.tar …    -> bsim: ENOENT: no such file or directory, open '/tmp/no-such.tar'
bsim import <a-directory> …       -> bsim: EISDIR: illegal operation on a directory, read
bsim research plan <case> --file <bad.json> -> bsim: Unexpected end of JSON input
~~~

契约：`run/lifecycle`/`run/protocol` 要求显式命名 artifact/archive，而不是裸 ENOENT/EISDIR；零字节 state 已经会命名（`state.json is empty`），截断 JSON 却没有。

## 根因

`packages/bizsim-pack/src/lib/state.ts` 的 `readState` 直接 `JSON.parse`，绕过 `read.ts` 的 `parseJsonObject`（后者命名 artifact）；`withLock` 只映射 `ENOENT`/归档拒绝，`ENOTDIR` 从 `publishExclusiveToken(lock)` 逃逸；`case-tar.ts`/`case-export.ts` 与 `scripts/bsim/commands/research.ts` 直接读外部文件/JSON，未包装。边界：真实的失败仍 exit 2；零字节/缺失的既有文案不变。

## 复现

~~~sh
bsim status package.json
# 或复制一个案件并截断 state.json，再 bsim status/digest/calc
~~~

## 本该红的检查

contract-space：CLI 诊断的 artifact 命名；BUG-744/665 只覆盖 gate 读路径。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-752（fence 的写入判定）、BUG-770（process 摘要）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/cli/commands-errors.spec.ts` :: `status/digest/import/research name the artifact and class instead of raw errno or JSON text`
- 边界: 零字节 state 的既有 `state.json is empty`、缺失 run dir 的既有文案不变。

## 修复关联

`packages/bizsim-pack/src/lib/state.ts`、`packages/bizsim-pack/src/lib/case-tar.ts`、`packages/bizsim-pack/src/lib/case-export.ts`、`packages/bizsim-pack/scripts/bsim/commands/research.ts`、`tests/cli/commands-errors.spec.ts`。
