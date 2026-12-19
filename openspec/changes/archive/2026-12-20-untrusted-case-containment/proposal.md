# Proposal: 2026-12-20-untrusted-case-containment

## Why

Round 1 动态审计发现 3 个同一 Case 边界契约的绕过：内部符号链接加 `..` 让词法路径与 canonical target 不一致并读出 Case 外的 `TOP_SECRET`；`importCase` 保留导入归档的 0o755 可执行垫片并接着抽出 `session.v4.jsonl`；`restoreCase` 在篡改的 `state.json.run_id` / sidecar basename 下恢复到工作区外，`readTar` 又把 NFC/NFD 同形条目标称两个不同文件。共同规则是：**Case/归档边界必须以 canonical 路径与可信条目集为准，不能让外部路径、可执行位、会话日志或归一化冲突穿过边界。**

## 可观察断言

- 入口: `caseFiles` / `readTextResult`、`importCase`、`restoreCase`、`readTar`（及对应 `bsim` CLI）。
- 看到: 符号链接 + dotdot 的读取/list 被拒或视作缺失；导入后 shim 无执行位且 session log 未抽出；篡改的 restore 被拒绝并留在 archive；NFC/NFD 冲突条目被拒。
- 反例: 把 `assertContainedPath` 的 returned target 改回词法 `resolvedTarget`、恢复导入的 0o755 / 日志写出、或撤掉 restore basename 校验 / NFC lower key，命名回归会先红。

## What Changes

- `assertContainedPath` 返回 canonical target，所有通过 `caseFiles` 的 read/list/exists/stat 路径都走同一 canonical（symlink-aware）根。
- `importCase` 对所有导入文件统一 0o644，并跳过 DSH session log 条目（不信任导入 archive 的可执行或日志证据）。
- `restoreCase` 只接受单一、无路径分隔符且不是 `.`/`..` 的 original basename；workdir 从 archive 的真实路径推导，不随受污染 run_id 漂移。
- `readTar` 的重复键按 Unicode NFC 归一化再比较，拒绝 NFC/NFD collision。
- 明确不做：bounded parser 修复（见 `2026-12-20-bounded-untrusted-parsing`）、路径规范化 API 重设计。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/src/lib/case-archive.ts`, `packages/bizsim-pack/src/lib/case-tar.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- Compatibility: 合法 case read/list、导入导出、restore 与 tar 正常输入保持行为。
- Acceptance: 3 条 containment 回归与既有 case/archive/path 套件。

## Decomposition

- source_issue: `BUG-821-symlink-dotdot-containment-read-escape`
- change_count: 1
- this_change: none
- carried_issues: `BUG-822-import-case-untrusted-shim-executable`, `BUG-829-restore-case-escape-and-nfd-tar-collision`
- why_this_many: One contained-boundary contract: case/archive trust must be derived from canonical paths and validated entry names, not lexical path text or caller-supplied identity.
- not_split_because: All three enforce the same case boundary (read/import/restore/tar) and share the same file-containment test lane.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/paths.ts`
- seam: state
- bounded question: Does every path crossing the case/archive boundary resolve to a canonical, validated target before use?
- adjacent contracts: `run/lifecycle`
- evidence seam: `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- not in scope: parser resource budgets and edits to run state semantics
- triggered policies: `openspec/rejected/run.md`, `openspec/rejected/platform.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/paths.ts`
- discovery entry: `openspec/specs/run/lifecycle/spec.md`
- earliest capture layer: `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
