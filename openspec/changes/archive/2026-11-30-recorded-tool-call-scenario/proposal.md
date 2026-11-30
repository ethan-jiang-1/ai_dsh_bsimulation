# Proposal: 2026-11-30-recorded-tool-call-scenario

## Why

`snapshots/session/lead-short/` 有一条真录制回放，但组装转录这一级只被"看起来对"的证据守着：没有 `snapshot.yml`（场景资产是裸 JSONL）、没有请求 sidecar（对组装后的 system prompt 只做 `/推演主编/` 子串与 5 个工具名的存在断言，23 个工具的 schema 一个字节都没钉）、回放组合里没有禁 `session-title-llm`（DSH 在所有回放组合禁它，因为它的 fire-and-forget 标题调用会抢会话的回放游标）。DSH 的台阶五要求的是"模型输入逐字可比、可比部分不靠子串"——`assembled.json` 钉的是 YAML 声明，不是到达模型的请求。源卡：`_backlog/issues/2026-11-30-dsh-test-doctrine-internalization.md`（G1）。

## 可观察断言

- 入口: `pnpm test`（`tests/evidence/recorded-turn-replay.e2e.mjs`、`tests/evidence/snapshot-manifests.spec.mjs`）。
- 看到: `snapshots/session/lead-short/snapshot.yml` 经 DSH `parseSnapshotManifest` 闭集解析；回放跑出的**组装后 system prompt 稳定段**与 `system-prompt.expected.md` 逐字相等、**23 个工具 schema** 与 `tool-schemas.expected.json` 深相等；回放 patch 禁用 `session-title-llm`；场景树结构守卫对每个场景核 manifest、世代命名、pin owner 唯一与 sidecar 存在。
- 反例: sidecar 里改一个字（`推演主编`→`推演总编`）→ 回放测试红；从 schema 文件删掉 `present` → 回放测试红；manifest 加一个未知键 → 结构守卫红；回放 patch 去掉 `session-title-llm` 的禁行 → 结构守卫红。

## What Changes

- `tests/evidence/recorded-turn-replay.e2e.mjs`：回放 patch 增 `- id: session-title-llm / disabled: true`；断言从子串升级为**逐字**——组装 prompt 的稳定段等于 sidecar，完整工具 schema 数组深等于 sidecar；新增显式写模式 `BSIM_SNAPSHOT_REFRESH=1`（DSH `refresh` 语义：录制流仍有效时按今天的组装重写 sidecar，人工 review diff，CI 永不设置）。
- `snapshots/session/lead-short/snapshot.yml`：`version: 1`、`profile: web`、`recording: live`、`header: {class: lead, pin: true}`。
- `snapshots/session/lead-short/` 的三个请求 sidecar：`system-prompt.expected.md` 钉组装 prompt 的稳定段（harness 前言、persona、workspace 指令、工具使用规则），尾部 DSH 运行时上下文（checkout 路径、GUI URL）是环境绑定事实，DSH 自己的归一化也把它排除；`tool-schemas.expected.json` 钉全部工具 schema；`skill-catalog.expected.md` 钉 `<available_skills>` —— skill 目录走 **user message**，不在 system prompt 里，只钉 prompt 会漏掉所有 skill 描述。
- 新增 `tests/evidence/snapshot-manifests.spec.mjs`：场景树结构守卫（manifest 闭集、`session[.vN]` 世代与 header 一致、每 header class 恰好一个 pin owner 且带 sidecar、`workspace.final` 必须配 `workspace.expected/`、未知键被拒、sidecar 不是空壳、回放组合禁 title LLM）。
- `checks/gates/docs-links.mjs`：`*.expected.md` 是期望输出而非文档，不进文档链接扫描（否则被钉住的 prompt 里引用的路径会被当成坏链）。
- `snapshots/session/README.md` 记录场景、sidecar 与 refresh 用法。
- 明确不做：不重录模型流；不改 preset/persona/skill；不做工具调用场景（需要真实密钥，由 T-027 承接）；不引入 vitest 车道。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: test assets and their guard only; `skip_specs: true`.

## Impact

- Owner files: `tests/evidence/recorded-turn-replay.e2e.mjs`, `tests/evidence/snapshot-manifests.spec.mjs`, `snapshots/session/lead-short/snapshot.yml`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/session/lead-short/tool-schemas.expected.json`, `snapshots/session/README.md`, `checks/gates/docs-links.mjs`, `checks/test/suite-census.json`
- Compatibility: 回放测试现在是逐字断言，persona/skill/工具描述的任何改动都会红并要求 refresh + review——这是有意的收紧。`BSIM_SNAPSHOT_REFRESH` 只在本地显式使用时写文件。
- Acceptance: 四个负控各自红、恢复后绿；`pnpm verify`（含 `docs-links`）与 `pnpm test` 绿。

## Decomposition

- source_issue: `2026-11-30-dsh-test-doctrine-internalization`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: three independent landing boundaries — A is docs/contract only; B changes host-boundary product behavior; C is a test asset plus its structural guard
- not_split_because: C's manifest, sidecars, and verbatim comparison are one recorded-transcript asset — the manifest declares the scenario, the sidecars carry what the comparison pins, and the guard keeps the tree honest
- landing_order: A → B → C

## Change Focus

- primary owner: `snapshots/session/lead-short/`
- seam: protocol
- bounded question: 如何让"模型到底收到了什么"成为逐字可比、可负控的断言，而不是子串与存在性检查？
- adjacent contracts: `tests/evidence/recorded-turn-replay.e2e.mjs`（驱动）、`checks/gates/docs-links.mjs`（扫描面）、`snapshots/AGENTS.md`（树规则）、`docs/engineering/testing.md` 台阶五
- evidence seam: `tests/evidence/snapshot-manifests.spec.mjs`（结构）、`tests/evidence/recorded-turn-replay.e2e.mjs`（行为）
- not in scope: 模型流重录、preset/persona 改动、工具调用场景（T-027）、vitest 车道、`workspace.expected`
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `snapshots/session/lead-short/snapshot.yml`
- discovery entry: `snapshots/AGENTS.md` → 场景树规则；`snapshots/session/README.md` → 本场景
- earliest capture layer: `pnpm test` 的 `tests/evidence/snapshot-manifests.spec.mjs`（毫秒级结构）与 `recorded-turn-replay.e2e.mjs`（~7s 真回放）
