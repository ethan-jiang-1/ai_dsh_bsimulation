# Proposal: 2026-12-20-protocol-evidence-integrity

## Why

Round 1 的 C7 候选簇把协议证据的写入口与读入口逐一对照后证明：同一份当前状态被写进 gate 时，发布回执、研究审批、条件式推荐、compass、来源 digest、运行设置、重试上限与 PEV 账本各自留下一条路径可以越过已经写明的契约。六类输入都能在旧实现上看到成功的过时状态或错误证据：rerun 之后旧 present 回执仍能发布；`research_approve reject` 或 block 之后仍视为已批准；H2 后 `conditional_go` 的 pending critical guard 不阻断 brief/final；问题正文以 `- phase:` 开头污染 compass；表格转义、列重排、局部设置更新和单数 candidate 路径造成 digest/约束漂移；DSH v4 把 tool arguments 序列化为 JSON 字符串后 PEV anti-tamper 看不到 shell/write 事实。

## 可观察断言

- 入口: `bsim publish` / `bsim rerun`、`bsim research approve|reject|record`、`bsim decide review_route|block_disposition`、`writeBrief` → `checkBrief` → `checkFinal`、`deriveCompass`、`checkSources`/`basisDigest`、`writeRunSettings`、`candidate_selection select`、`runGate('pev')`
- 看到: 过时回执或无整数 `seq` 的回执不能发布；最新 research 决定与 block 状态会撤销旧批准；pending critical guard 在 brief writer、brief gate、final gate 同样红；问题正文不成为 compass 控制字段，pending review route 已反映在 `CURRENT.md`；来源表格的转义 URL 与列重排不改变 digest；空 `pace_text` 不会把 custom pace 降为 auto、耗尽重试的单数 candidate 路径同样被拒；v4 字符串 arguments 中的 Lead 写/ bash 事实参与 PEV。
- 反例: 删掉任一对应修复点，会让 `tests/lib/run/round1-protocol-evidence.spec.ts` 的六条命名回归之一变红。

## What Changes

- **发布与审批证据**：rerun 在校验 receipt 路径（拒绝 symlink）后记录当前 session 的 `session_id`/`max_seq` 水位、删除旧 present receipt 并写 `logs/present.invalidated.json`；`publishRun` 对同一 linked session 接受晚于该时间且（已知水位时）晚于 seq 的 receipt，或 seq 高于水位的新 session-log `deliverables/presented` 事件；重链到新 session 时水位不跨 session 比较，仍可由后时间戳 receipt 或新 session 日志证明；receipt-only 路径同时要求整数 seq。`researchApprovalOf` 识别后续 `research_approve reject` 以及 `blocked`/`superseded` 状态，web egress、record、approve 共用同一判定。
- **当前决定驱动下游**：`adoptionGuardsRejection` 同时接入 `writeBrief`、brief gate、final gate，畸形 guard 容器返回 gate/writer 错误而不是抛出；`deriveCompass` 叠加 pending `review_route`/`candidate_disposition`；compass 控制字段忽略 Question section；quick_review 在 `checkReview` 拒绝 `review_route candidates`。
- **来源、设置与 PEV 同源**：`checkSources` 比较前解码 Markdown 的 `\|`；v2 digest 按表头定位 `source_id` 而不是列位置；部分 run-settings 更新不把已记录自定义 pace 降为 auto（`locale: null` 继续保留既有 locale，属既定 `preserve locale` 契约）；单候选 `select` 走同一 `retryExhausted` 上限；PEV gate 对 v4 JSON-string `arguments` 使用和普通对象同一的 shellCommandText/write target 解析，并读取 bash `workdir`。
- 明确不做：不改 state schema 或 phase 机；不改 `locale: null` 的既有契约；不扩展 PEV 的新工具名；不改发布 receipt 的外部形状。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/gates/review.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/README.md`
- Compatibility: 既有合法 run、合法 receipt、合法研究与设置输入保持；只拒绝此前错误放过的过时/撤销/未满足 guard 输入；`locale: null` 的既有契约未改。
- Acceptance: `tests/lib/run/round1-protocol-evidence.spec.ts` 6 条命名回归；既有 publish/research/run-settings/navigation/gates 套件保持绿色。

## Decomposition

- source_issue: `BUG-839-publish-run-stale-receipt-and-null-seq`
- change_count: 1
- this_change: none
- carried_issues: `BUG-840-research-approval-ignores-revocation-block`, `BUG-841-conditional-go-critical-guard-bypass`, `BUG-842-question-phase-line-and-compass-drift`, `BUG-843-source-pipe-digest-settings-retry-bypasses`, `BUG-844-pev-lead-v4-string-arguments-tamper-blind`
- why_this_many: 同一 C7 契约：published status、研究许可、brief/final gate、compass 与 PEV 都必须读同一份当前状态与当前证据，不能用过时或错位副本。
- not_split_because: 发布、审批、brief、compass 与 PEV 共用 state/ledger/decision 读取器；拆开会把同一“当前事实”判定复制多份并在写入口与读入口之间再次漂移。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/publish.ts`
- seam: gate
- bounded question: 每个入口是否在有当前状态/当前证据时才接受，且 writer 与 gate 共用同一判定？
- adjacent contracts: `run/evidence`, `run/protocol`, `run/gates`, `artifacts/decision-brief`, `artifacts/basis`
- evidence seam: `tests/lib/run/round1-protocol-evidence.spec.ts`
- not in scope: 数字内核（F）与 CLI/deployment/trace（G）
- triggered policies: `openspec/rejected/run.md`, `openspec/rejected/artifacts.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/publish.ts`
- discovery entry: `openspec/specs/run/evidence/spec.md`
- earliest capture layer: `tests/lib/run/round1-protocol-evidence.spec.ts`
