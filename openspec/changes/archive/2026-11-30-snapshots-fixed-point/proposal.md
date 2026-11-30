# Proposal: snapshots-fixed-point

## Why

`snapshots/AGENTS.md`（2026-11-30 从 DSH 移植）把场景树规则写对了，但资产没跟上：唯一录制 `lead-short/session.v4.jsonl` 内联 6366 字 system prompt 与 23 个工具 schema（26KB）、10 个原始 UUID、3 个 telemetry 事件——不是规则声称的 `{{system}}`/`{{tools}}` 不动点，而结构守卫从不检查这一点；测读取器的合成夹具 `lead-l1.v1.jsonl` 住在证据树里且文件名 `.v1` 与 header `version: 4` 不一致；`visual/` 是两张无人断言、无文档引用的 2026-10-22 过期截图。DSH 自己的 250 个场景无一例外是不动点。规则与资产之间的这道缝，就是漂移藏身之处。源卡：`_backlog/issues/2026-11-30-snapshots-fixed-point.md`。

## 可观察断言

- 入口: `pnpm test`（`tests/evidence/snapshot-manifests.spec.mjs`、`tests/evidence/recorded-turn-replay.e2e.mjs`、`tests/lib/evidence/replay.spec.mjs`、`tests/contracts/session-trace.spec.mjs`）与 `pnpm verify`（`hygiene`、`docs-links`）。
- 看到: `snapshots/session/lead-short/session.v4.jsonl` 经 DSH `scrubSessionSnapshot` 幂等、无 prompt/schema 正文、无原始 UUID、无 telemetry 事件，`assistant/message` 字节不变，真 Loader 回放两条用例仍绿；`snapshots/session/` 下只有带 `snapshot.yml` 的场景目录；`tests/fixtures/session/lead-l1.v4.jsonl` 文件名与 header 一致；`snapshots/visual/` 下无 PNG 且 README 写明门槛。
- 反例: 往 fixture 的 `system/message` 塞回一段真 prompt → 不动点守卫红；把 `lead-l1` 移回 `snapshots/session/` 根 → 读取器测试找不到文件而红；往 `snapshots/visual/` 放一张 PNG → 没有测试红，但 README 声明它是空目录、`hygiene` 允许名单仍放行（这是有意的：门槛是文档纪律，不是门禁）。

## What Changes

- `snapshots/session/lead-short/session.v4.jsonl`：用 DSH 纯函数 `scrubSessionSnapshot → tokenizeSessionFixtureCwd → redactSessionSnapshotIds` 投影到不动点；删 `session/title-llm-request` ×1、`session-log-deepseek/delivery-accepted` ×2；`assistant/message` 去掉 `message.id` 后字节不变。
- `tests/evidence/snapshot-manifests.spec.mjs`：新增用例——每个场景每个 `session[.vN].jsonl` 必须 `scrubSessionSnapshot(raw) === raw` 且 `redactSessionSnapshotIds([raw])[0] === raw`。
- 读取器合成夹具 `lead-l1` 从证据树搬到 `tests/fixtures/session/lead-l1.v4.jsonl`（`git mv`，文件名对齐 header 的 version 4）；改 `tests/lib/evidence/replay.spec.mjs`、`tests/contracts/session-trace.spec.mjs`、`docs/engineering/repo-hygiene.md`、`tests/checks/gates/repo-gates.test.mjs`。
- `snapshots/visual/`：删两张 2026-10-22 的过期截图；README 改为"页面契约变更时的冻结处"并写明入门门槛。
- `snapshots/AGENTS.md`、`snapshots/README.md`：补"fixture 是不动点，套件断言幂等"；如实声明 `surface/` 与 `visual/` 是本仓有意的伞形偏离 DSH 的 owner-local 原则。`docs/engineering/surfaces.md` 的 "Never move" 加合成夹具例外半句。
- 明确不做：不重录模型流；不改 sidecar；不改回放驱动；不搬 `surface/`；不删 `visual/` 目录；不做 authored 工具调用场景（另开卡）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `snapshots/session/lead-short/session.v4.jsonl`, `tests/evidence/snapshot-manifests.spec.mjs`, `tests/fixtures/session/lead-l1.v4.jsonl`, `snapshots/visual/README.md`, `snapshots/AGENTS.md`, `snapshots/README.md`
- Compatibility: 无产品兼容面。fixture 的回放脚本（`assistant/message`）字节不变，`llm-replay` 只读 Assistant settlements，删 telemetry 事件对回放零影响。
- Acceptance: 卡片 AC1–AC6；全部 L0 deterministic。

## Decomposition

- source_issue: `2026-11-30-snapshots-fixed-point`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one tests/tooling/docs-only landing — the fixture projection, its guard, two relocations, and the rule text are one "make the tree match its own rules" diff with no product behavior and no spec delta.
- not_split_because: every part exists to make `snapshots/AGENTS.md` true of the assets it governs; splitting the guard from the projection leaves either a red guard or an unguarded asset at some commit.
- landing_order: single change.

## Change Focus

- primary owner: `snapshots/`（场景树）与 `tests/evidence/snapshot-manifests.spec.mjs`（守卫）
- seam: config
- bounded question: `snapshots/AGENTS.md` 写下的规则，是否对它治理的每一个资产都成立？
- adjacent contracts: `snapshots/session/lead-short/README.md`（投影规则）、`docs/engineering/repo-hygiene.md`（图片与夹具允许目录）、`docs/engineering/surfaces.md`（Never-move 名单）
- evidence seam: `tests/evidence/snapshot-manifests.spec.mjs`（毫秒级不动点守卫）+ `tests/evidence/recorded-turn-replay.e2e.mjs`（真 Loader 回放证明投影没动脚本）
- not in scope: 模型流重录、sidecar、回放驱动、`surface/`、`visual/` 目录本身、authored 工具调用场景
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `snapshots/AGENTS.md`
- discovery entry: `snapshots/README.md`
- earliest capture layer: `tests/evidence/snapshot-manifests.spec.mjs`
