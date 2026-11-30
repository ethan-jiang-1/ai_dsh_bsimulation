# Proposal: authored-tool-call-scenario

## Why

本仓的产品是"BP 进 → 推演出"，全靠工具调用；而 `snapshots/session/` 唯一的录制 `lead-short` 零 `tool/call`，证明不了任何 BizSim 工具流被组装转录钉住。DSH 政策要求每个非平凡的模型可见变更在同 PR 带一条 keyless recorded-session 场景；DSH 自己的 `skill-load` 证明 `recording: authored`（手写 `tool/call` + `stream`）与 live 录制走同一条回放路径。上一张卡把工具调用场景留给 T-027 并以"需要密钥"为由不做——那理由只对 live 成立。源卡：`_backlog/issues/2026-11-30-authored-tool-call-scenario.md`。

## 可观察断言

- 入口: `pnpm test`（`tests/evidence/snapshot-scenarios.e2e.mjs`、`tests/evidence/snapshot-manifests.spec.mjs`、`tests/evidence/recorded-turn-replay.e2e.mjs`）。
- 看到: 一条 authored 场景 `lead-bsim-init` 在真 Loader 上 keyless 回放：Lead 发一次 `bash` tool-call 跑真 `bsim init`，`runs/case-auth-test/state.json` 真落盘，归一化后的整树与 `workspace.expected/` 相等；借用的 `lead` class sidecar 逐字相等。
- 反例: 改 `workspace.expected` 一字 → 整树比对红；改录制 tool-call 的 slug → 落在不同目录 → 红。

## What Changes

- `snapshots/session/lead-bsim-init/`：`snapshot.yml`（`recording: authored`，借 `lead-short` 的 sidecar，`workspace.final: true`）、`session.v4.jsonl`（一次 `bash` tool-call 的 8 成员 stream + 实测 `tool/result` + 收尾文本）、`workspace/sample.md`（场景本地 BP seed）、`workspace.expected/`（归一化整树，不含 `runs/.gitignore`）。
- `tests/helpers/snapshot-replay.mjs`：从 `recorded-turn-replay.e2e.mjs` 抽出的真 Loader 回放驱动，参数化 fixture / seed，用户任务从 fixture 读。
- `tests/evidence/snapshot-scenarios.e2e.mjs`：遍历 `snapshots/session/` 每个带 manifest 的场景；`assertConsumed` 的可观察代理；借 sidecar 比对；`workspace.final` 归一化整树比对 + `.gitignore` 内联断言；两个负控。
- `snapshots/session/README.md`、`snapshots/AGENTS.md`、`tests/README.md` 登记；`openspec/triggers.md` T-027 行更新。
- 明确不做：不重演 `start` skill 的 5 步编排；不引入 vitest / `defineAcpSnapshotSuite`；不改 `recorded-turn-replay.e2e.mjs` 的断言；不做 live 录制（T-027）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `snapshots/session/lead-bsim-init/`, `tests/helpers/snapshot-replay.mjs`, `tests/evidence/snapshot-scenarios.e2e.mjs`, `tests/evidence/recorded-turn-replay.e2e.mjs`
- Compatibility: 无产品兼容面。pack 不动。
- Acceptance: 卡片 AC1–AC5；全部 L0 deterministic。

## Decomposition

- source_issue: `2026-11-30-authored-tool-call-scenario`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one tests/assets-only landing — fixture, oracle, shared driver, and iterating e2e are one "first tool-calling scenario" asset.
- not_split_because: each part exists only so the others can run.
- landing_order: single change.

## Change Focus

- primary owner: `snapshots/session/lead-bsim-init/`
- seam: config
- bounded question: 今天的装配 + 今天的 `bsim`，在这条已知的 Lead → bash → init 轨迹上，是否仍产出已知的世界？
- adjacent contracts: `snapshots/AGENTS.md`（workspace oracle 节）、`tests/evidence/recorded-turn-replay.e2e.mjs`（驱动抽取来源）
- evidence seam: `tests/evidence/snapshot-scenarios.e2e.mjs`
- not in scope: live 录制、skill 编排重演、产品代码
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `snapshots/session/lead-bsim-init/README.md`
- discovery entry: `snapshots/session/README.md`
- earliest capture layer: `tests/evidence/snapshot-manifests.spec.mjs`
