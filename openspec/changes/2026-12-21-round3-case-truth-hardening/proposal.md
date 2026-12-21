# Proposal: 2026-12-21-round3-case-truth-hardening

## Why

Round 3 动态猎虫新报 29 张卡（BUG-892..927；P0×1、P1×22、P2×6），共享一条不变量：

> **case truth 必须与 authored truth 一致、fail closed、失败无残留**：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 的派生与判定等于权威状态。

这是 Round 2「case truth = bounded / contained / single-owned / fail closed」的同一不变量在 Round 3 剩余 owner 子族上的延续（Round 2 用同一 shape 把 33 张卡放进一个 change）：

- **client 投影（892–896）**：settings 保存中发起的读回退已保存值；`resumePendingCaseInChat` 用假 `inputActions` 服务导致草稿永不插入；`projectionFingerprint` 漏 `process.steps`；`superseded` 终局 run 被当 running；`syncStale` 下 accept-pack 仍可点并 POST。
- **host 服务（897–901）**：session-link 的 `linked` Set 永不清、stale-owner 重链被 listener 拒；retry breaker 豁免漏 `bizsim_check`；config `env` 值类型未校验；credentials refs 只认两空格缩进。
- **CLI / deployment（902–907）**：`BSIM_CASES` 被 init/setup 忽略；doctor 放过 `casesRoot`；doctor --data hint 缺 `--profile`；`adopt --move` 无视 writer lock；`uninstall --legacy-rows` 部分写；`trace --write` / failing `check` 绕过 agent_pack 守卫。
- **state / protocol（908–909）**：rerun 读不到 session log 时 `max_seq:null` 放行旧 present；agent-run `bsim rerun` 抹掉 human `review_route stop`。
- **grammar / gates（917–922）**：research record 写出自己 gate 拒绝的 Sources 行；FINAL 只在 Evidence map 里解析引用；Evidence map placeholder 漏判；单位混币/缩放被接受；validated 下删除 candidate PEV-C lane 仍过 PEV；`bsim pack` 对 stale-digest brief 报 degraded:false。
- **dev tooling（923–927）**：`openspec:archive` link-only 改写归档卡 `fix:`；`run-silent --timeout` 留孤儿；`mutants --changed-since` rename 漏选；`coverage:gate --update` 删 120 条 per-file ledger；`checks/test/run.ts` 多 `--lane` 过滤失效。

## 可观察断言

- 入口: `bsim init` / `setup` / `doctor` / `adopt` / `uninstall` / `trace` / `check` / `rerun` / `research` / `pack` / `runGate` / cockpit projection / client store / host session-link / retry-breaker；`pnpm openspec:archive` / `run-silent.sh` / `pnpm test:mutants` / `coverage:gate` / `checks/test/run.ts`
- 看到: 29 条永久回归通过；派生视图/判定等于权威状态；陈旧证据失效；拒绝的命令不留副作用
- 反例: 回退任一卡的修复 hunk → 该卡永久回归变红（`pnpm backlog:prove-red <card>` RED→GREEN）

## What Changes

- **client（892–896）**：settings 读 epoch 守卫；`resumePendingCaseInChat` 用真实 composer 机制；fingerprint 含 `process.steps`；stage-spine/situation 看 `run.status`；stale 时 accept-pack 禁用。
- **host（897–901）**：linked Set 在 bind/takeover 后清理；session-link 给 stale owner 例外；breaker 豁免 read-only typed tools；Config 校验 env 值类型；credentials 扫描与 provider 对齐缩进。
- **CLI（902–907）**：`BSIM_CASES` 全写入口拒绝；doctor 检查 `casesRoot`；doctor --data hint 带 `--profile`；adopt --move 用 writer lock；uninstall 先校验/回滚；trace/check 接 `assertAgentPack`。
- **state（908–909）**：`max_seq:null` 仍按 `invalidated_at` fail closed；`review_route stop` 阻断 agent rerun。
- **grammar/gates（917–922）**：research escape/refuse comment 与 CRLF；checkFinal 全节解析引用；Evidence map placeholder 拒绝；单位闭词表；PEV candidate lane 全 phase 检查；pack 与 brief gate 同谓词。
- **dev tooling（923–927）**：archive link-only 拒归档卡；run-silent timeout 杀整个 process group；mutants --changed-since 禁 rename 检测；coverage --update 对部分 lcov fail closed + baseline-guard 报删条目；runner 多 lane 只跑所选 lane。
- 明确不做：不改 `vendor/dsh`；不新增 spec 条款（全部 `x-conforms-to` 既有 requirement）；不做 drive-by 重构；不碰其他 cluster 的卡。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/{settings,store,studio-store,stage-spine,situation,viewer-lock}.ts`, `src/client/decision/dossier-sections.tsx`, `src/host/{session-link,retry-breaker,credentials,workspace}.ts`, `src/index.ts`, `src/lib/{publish,present-receipt,decisions,research}.ts`, `src/lib/gates/{final,brief,scenario,pev}.ts`, `src/lib/pack.ts`, `src/shared/what-if.ts`, `scripts/bsim/commands/{lifecycle,setup,doctor,adopt,uninstall,ledger,check,rerun}.ts`, `src/lib/trace.ts`, `tools/openspec/archive-change.ts`, `tools/backlog/move.ts`, `tools/dev/run-silent.sh`, `checks/mutants/run.ts`, `checks/verify/coverage.ts`, `checks/quality/baseline-guard.ts`, `checks/test/run.ts`; tests across `tests/contracts`, `tests/lib`, `tests/cli`, `tests/checks`
- Compatibility: 不改 API 形状；派生视图更准确；stale 时动作禁用；陈旧证据 fail closed；失败无残留
- Acceptance: 29 条永久回归（design.md Bug cluster 表）；`pnpm test:spec`、`pnpm test:e2e`、`pnpm verify:closeout` 全绿；29 张卡各自 `prove-red` RED→GREEN

## Decomposition

- source_issue: `BUG-908-rerun-watermark-null-publish`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-892-settings-stale-read-reverts-saved-pace`, `BUG-893-resume-pending-draft-inputactions-missing`, `BUG-894-projection-fingerprint-omits-process-steps`, `BUG-895-superseded-run-stage-running`, `BUG-896-sync-stale-accept-pack-enabled`, `BUG-897-session-link-linked-set-never-cleared`, `BUG-898-session-link-stale-owner-relink-refused`, `BUG-899-retry-breaker-readonly-exempt-list`, `BUG-900-config-default-workspace-env-types`, `BUG-901-credentials-refs-four-space-indent`, `BUG-902-bsim-cases-ignored-by-init-setup`, `BUG-903-doctor-passes-casesroot-setup-record`, `BUG-904-doctor-data-hint-missing-profile`, `BUG-905-adopt-move-ignores-writer-lock`, `BUG-906-uninstall-legacy-rows-partial-write`, `BUG-907-trace-check-agent-pack-mismatch-write`, `BUG-909-rerun-erases-review-route-stop`, `BUG-917-research-record-comment-crlf-sources`, `BUG-918-final-key-judgments-unresolved-refs`, `BUG-919-final-evidence-map-placeholder-passes`, `BUG-920-unit-predicate-mixed-scale-bypass`, `BUG-921-pev-validated-missing-candidate-lane`, `BUG-922-pack-degraded-false-stale-brief-digest`, `BUG-923-archive-link-rewrites-archived-card-fix`, `BUG-924-run-silent-timeout-orphan-children`, `BUG-925-mutants-changed-since-rename-miss`, `BUG-926-coverage-update-partial-ledger-delete`, `BUG-927-runner-multilane-filter-ignored`
- why_this_many: 用户要求 change 数压到最少；29 张卡共享「case truth 与 authored truth 一致、fail closed、失败无残留」这一不变量（与 Round 2 同一 shape，含仓库工具链 truth），6 个 owner 子族各自有独立回归。
- not_split_because: 与 Round 2 相同的一次 landing 先例；拆成 6 个 change 会把 proposal/design/tasks/review/archive 成本乘 6，与用户要求相反。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/publish.ts`
- seam: gate
- bounded question: 29 张卡的 client/host/CLI/state/gates/tooling 派生与判定是否都等于当前 authored truth、fail closed 且失败无残留？
- adjacent contracts: `openspec/specs/cockpit/projection/spec.md`, `cockpit/ui/spec.md`, `platform/host-boundary/spec.md`, `platform/deployment/spec.md`, `run/lifecycle/spec.md`, `run/evidence/spec.md`, `run/protocol/spec.md`, `run/gates/spec.md`, `artifacts/basis/spec.md`, `artifacts/decision-brief/spec.md`, `artifacts/scenarios/spec.md`
- evidence seam: `tests/lib/run/state-sequence-invariants.spec.ts`; 各子族的 round3 回归
- not in scope: `vendor/dsh`；新 spec 条款；Round 3 其他 cluster（shell guard / parser）；drive-by refactor
- triggered policies: `openspec/rejected/run.md` R-019/R-020/R-021/R-022/R-023/R-024/R-026/R-029/R-031, `openspec/rejected/platform.md` R-001/R-009/R-013, `openspec/rejected/cockpit.md`, `openspec/rejected/repo.md` R-030/R-054 (checked; no route revived)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/publish.ts`
- discovery entry: `tests/lib/run/state-sequence-invariants.spec.ts`
- earliest capture layer: `tests/lib/run/state-sequence-invariants.spec.ts`
