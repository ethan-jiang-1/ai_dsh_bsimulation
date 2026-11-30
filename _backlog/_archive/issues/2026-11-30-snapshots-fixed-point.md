---
status: 已结
opened: 2026-11-30
type: Task
review: agent
reviewed: 2026-11-30
reviewer: subagent:fe029114-150b-4e19-be21-7a38af40090b
review_note: independent review round 1 REJECT (tool guard compared a non-existent data.message.replayState path; docs overstated it) → fixed to data-minus-message.id with a data.stream negative control → round 2 APPROVE; all five claims PASS
---

# Issue: snapshots 树归位：fixture 不动点、合成夹具归 tests、visual 相册清退

## 问题与期望结果

**问题。** 对照 `vendor/dsh/snapshots/AGENTS.md`（场景树所有权规则）与 `vendor/dsh/docs/testing.md`（快照台阶政策）逐桶体检 `snapshots/`，规则层（`snapshots/AGENTS.md`）是忠实移植，但资产层有四处漂移：

1. **`lead-short/session.v4.jsonl` 不是归一化不动点，违反本仓自己写的规则。** `snapshots/AGENTS.md` L39–40 明文"the `system/message` body is `{{system}}` and `request/header` carries `{{tools}}`"，实测 fixture 内联 6366 字完整 system prompt 与 23 个工具 schema（26KB），含 10 个原始 UUID、2 个 `prompt-<时间戳>` rpcId，且带着录制当天 title-LLM 开着留下的 `session/title-llm-request` ×1、`session-log-deepseek/delivery-accepted` ×2。DSH 自己的 `tool-call-turn`（live）与 `skill-load`（authored）都是 `{{system}}`/`{{tools}}`/`{{cwd}}`、0 个原始 UUID、0 个 telemetry 事件。后果：prompt 存了两份（fixture 里 11-13 的旧版无人读、sidecar 里 11-30 的新版），fixture 还把 DSH 自家 18 个工具的 schema **格式**钉死——DSH 一升级格式，回放因与 BizSim 无关的原因坏掉。
2. **守卫看不见这个漂移。** `tests/evidence/snapshot-manifests.spec.mjs` 查 manifest 闭集、世代命名、pin owner、sidecar 存在，**不查 fixture 是否为不动点**。DSH 原生有 `scrubSessionSnapshot` 守卫。
3. **`lead-l1.v1.jsonl` 放错树。** 它是测**读取器**的合成夹具（`tests/lib/evidence/replay.spec.mjs`、`tests/contracts/session-trace.spec.mjs`），README 自称"not a recorded user session"；文件名 `.v1` 但 header `version: 4`、带 `seq` 包络，违反"文件名与 header 一致"。本仓 `snapshots/AGENTS.md` L5–7 说"an expectation that a recorded session does not drive belongs under `tests/`, not here"。守卫扫不到它（只扫带 `snapshot.yml` 的目录）。
4. **`visual/` 不是快照，是相册。** 两张 2026-10-22 的 PNG，端口已废（3110→3132）、探针已废、`vendor-build.sh` 之前拍的；README 自认"not a regression gate"；无任何测试断言它们；无任何 live 文档引用它们。真正的页面门是 `probes/e2e/dom-replay.mjs`，写去 `runtime/e2e/`。11-03 那轮清理已因同样理由删过两张孤儿 PNG。

**期望结果。** `snapshots/` 名实相符：`session/` 只放回放输入与期望输出，且每个 fixture 都是不动点并被守卫逼着保持；合成夹具回 `tests/fixtures/`；`visual/` 清退过期相册、保留为"页面契约变更时的冻结处"并写明入门门槛；规则文档把"伞形结构是有意偏离 DSH"与"不动点由套件断言"写明。不改任何产品行为、不改回放脚本、不改 sidecar。

## 当前情况

- 研究已完成（本轮 2026-11-30）：读 `vendor/dsh/snapshots/AGENTS.md`、`vendor/dsh/docs/testing.md`、`vendor/dsh/packages/test-support/session-snapshot/README.md` + `vendor/dsh/packages/test-support/session-snapshot/src/manifest.ts`、`vendor/dsh/packages/test-support/llm-replay/README.md`、`vendor/dsh/packages/test-support/loader-smoke/README.md`；比对 DSH 场景 `text-turn`/`fs-write`/`skill-load`/`tool-call-turn`/`subagent-multi` 与 `web/background-job-list`（authored 借用 session）；DSH 规模 250 场景（session 150 / web 64 / sdk 27 / acp 9），本仓 1 个。
- **干跑已证**：DSH 纯函数 `scrubSystemPrompts → scrubToolSchemas → redactSessionSnapshotIds`（从 `vendor/dsh/packages/test-support/session-snapshot/lib/index.js`）直接作用于现 fixture：47441 → 20762 字节，`{{system}}`/`{{tools}}` 到位，UUID → `{{rpc:1}}`/`{{message:7}}`；残留 2 个 UUID 落在将删的 telemetry 事件里。`assistant/message`（回放脚本）不动。
- `lead-l1.v1.jsonl` 的消费者：`tests/lib/evidence/replay.spec.mjs` L9、`tests/contracts/session-trace.spec.mjs` L7、`docs/engineering/repo-hygiene.md` L18、`tests/checks/gates/repo-gates.test.mjs` L452/L469（hygiene 允许名单的正例）。
- `visual/*.png` 的引用：仅 `tests/checks/gates/repo-gates.test.mjs` L453/L470（hygiene 允许名单）、`docs/engineering/repo-hygiene.md` L18/L33/L99（图片允许目录）、`checks/gates/hygiene.mjs` L84（错误文案）、`docs/architecture/traces-and-feedback.md` L119（"页面契约变更时放这里"）。
- `docs/engineering/surfaces.md` L154 "Never move: `snapshots/` 是历史" 与搬 `lead-l1` 有张力；读法：该条保护**录制证据**不被改写，`lead-l1` 是合成夹具，`git mv` 保历史不违反；owner 2026-11-30 已确认。
- 依赖：无前置。本卡是 `2026-11-30-dsh-test-doctrine-internalization` 的直接后续（那张卡把规则写进了 AGENTS.md，本卡把资产对齐到规则）。

## 未决问题

无。

## 下一步

`node tools/backlog/move.mjs 2026-11-30-snapshots-fixed-point --status 待落地` → `node tools/openspec/new-change.mjs snapshots-fixed-point --issue 2026-11-30-snapshots-fixed-point --no-spec` → 按方案落地 → `pnpm verify` + 受影响 lane → 填 Delivery Record → `pnpm openspec:archive snapshots-fixed-point --issue 2026-11-30-snapshots-fixed-point --close --review skipped --skip-specs`。另开一张 `推敲中` 卡承接 authored 工具调用场景（T-027 之下的无钥台阶）。

## 方案与取舍

一个 `skip_specs: true` 的 tests/tooling/docs 变更（不触 `packages/bizsim-pack/src/`，无行为 delta）：

1. **fixture 投影到不动点**：对 `lead-short/session.v4.jsonl` 跑 DSH 的 `scrubSystemPrompts → scrubToolSchemas → redactSessionSnapshotIds`，删 3 个 telemetry 事件（`session/title-llm-request`、`session-log-deepseek/delivery-accepted` ×2；回放组合本就禁 title-llm，llm-replay 只读 Assistant settlements，删它们对回放零影响）。`assistant/message` 一字不动。`lead-short/README.md` 的 "Fixture shape" 节改写为真实投影规则。
2. **守卫**：`snapshot-manifests.spec.mjs` 新增用例——每个场景的每个 `session[.vN].jsonl` 必须 `scrubSessionSnapshot(raw) === raw`（幂等 = 不动点），且无原始 UUID、无绝对路径；负控：往 `system/message` 塞回一段真 prompt → 红。
3. **`lead-l1` 归位**：`git mv snapshots/session/lead-l1.v1.jsonl tests/fixtures/session/lead-l1.v4.jsonl`（文件名改成与 header 一致）；改 2 个测试的路径、`repo-hygiene.md` L18、`repo-gates.test.mjs` L452/L469；`pnpm test:census`。
4. **`visual/` 清退**：删 2 张 PNG；README 改为"页面契约变更时的冻结处"，入门门槛 = 页面契约变了 + diff 人审 + 同 session/ 的 refresh 纪律；`repo-gates.test.mjs` 的 PNG 允许名单正例换成目录级断言或改为 `_backlog/` 图片正例；`repo-hygiene.md` L18 把 `snapshots/visual/` 下的图片从"合成夹具"行移到"研究图表"行。
5. **规则文档**：`snapshots/AGENTS.md` 补"fixture 是不动点，套件断言 `scrub(x) === x`"一句，并把开头"Anything else stays with its owner"改为如实说明 `surface/` 与 `visual/` 是本仓有意的伞形偏离 DSH 的 owner-local 原则；`snapshots/README.md` 的 "Three buckets" 同步。
6. **`surfaces.md` L154** 加半句：`snapshots/session/` 的合成夹具（非录制证据）随 owner 搬。

**取舍。**
- 不重录 `lead-short`：录制流（`assistant/message`）仍有效，DSH `refresh` 语义允许在流有效时重写非流部分；重录需密钥且无必要。
- 不把 `lead-short` 改名 `session.v4.jsonl` 之外的东西：世代规则不变。
- 不搬 `surface/`：它是 DSH `test:expected` 层的合法资产，本仓伞形结构是有意设计，`surface/README.md` 已诚实；搬动会牵动 `pack-install` 门与 `profile-smoke`，收益低于成本。
- 不删 `visual/` 目录：`traces-and-feedback.md` L119 已声明它是未来页面契约证据的家；只清过期内容。
- 不在守卫里断言 `{{cwd}}`：`lead-short` 的 header 已是 `{{cwd}}`，但 DSH 的 `tokenizeSessionFixtureCwd` 是 refresh 路径的事；守卫只断言"无绝对路径"即可，不逼 token。
- 不在本卡做 authored 工具调用场景：它是新资产 + 可能的驱动改动，另开卡。

## 验收标准

- **AC1（不动点）**：`snapshots/session/lead-short/session.v4.jsonl` 经 `scrubSessionSnapshot` 幂等（`scrub(x) === x`），无 `{{system}}`/`{{tools}}` 之外的 prompt/schema 正文，无原始 UUID，无 `session/title-llm-request`、无 `session-log-deepseek/*` 事件；`assistant/message` 与改前字节相同；`tests/evidence/recorded-turn-replay.e2e.mjs` 两条用例仍绿（真 Loader 回放 + 负控）。
- **AC2（守卫先红后绿）**：`snapshot-manifests.spec.mjs` 新增不动点用例；负控实跑——临时往 fixture 的 `system/message` 塞回一段 prompt → 红，恢复 → 绿。
- **AC3（归位）**：`tests/fixtures/session/lead-l1.v4.jsonl` 存在且 header `version: 4` 与文件名一致；`snapshots/session/` 下无 `lead-l1*`；2 个读取器测试改路径后绿；`repo-hygiene.md`、`repo-gates.test.mjs`、`suite-census.json` 同步；`git diff -M` 显示 rename。
- **AC4（visual 清退）**：`snapshots/visual/` 下无 PNG；README 写明门槛；`repo-gates.test.mjs` hygiene 用例仍绿；`repo-hygiene.md` 图片允许目录描述与实际一致。
- **AC5（规则如实）**：`snapshots/AGENTS.md` 含"fixed point + 套件断言幂等"规则与"伞形结构是有意偏离"声明；`surfaces.md` L154 含合成夹具例外半句；`pnpm verify`（含 `docs-links`、`doc-maps`、`hygiene`）全绿。
- **AC6（收口）**：变更按 `skip_specs` 归档；本卡 `已结` 并逐项核销 `AC1..AC6`；另开 `推敲中` 卡"authored 工具调用场景"并在 T-027 行注明它是其无钥下台阶。

## Change map
- change_count: 1
- changes: snapshots-fixed-point
- why_this_many: one tests/tooling/docs-only landing boundary — the fixture projection, its guard, the two relocations, and the rule text are one coherent "make the tree match its own rules" diff with no product behavior and no spec delta.
- not_split_because: every part exists to make `snapshots/AGENTS.md` true of the assets it governs; splitting the guard from the projection would leave either a red guard or an unguarded asset at some commit.
- landing_order: single change.

## 落地关联

- change: `snapshots-fixed-point` (archived 2026-11-30)
- AC1: `snapshots/session/lead-short/session.v4.jsonl` 经 `node tools/evidence/project-session.mjs --check` 报 fixed point；`tests/evidence/recorded-turn-replay.e2e.mjs` 2/2（真 Loader，keyless）。偏差：仅 `message.id` 变为 `{{message:6}}`，`data` 其余字节相同（见变更 Deviation Register）
- AC2: `tests/evidence/snapshot-manifests.spec.mjs` 第 2–3 条；先红 `scrubSessionSnapshot is not idempotent` → 投影后 10/10；内联 prompt 负控实跑红。偏差：守卫为两条幂等判据，不断言 UUID/路径（见 Deviation Register）
- AC3: `tests/fixtures/session/lead-l1.v4.jsonl`；`git status` `R` rename；`tests/lib/evidence/replay.spec.mjs`、`tests/contracts/session-trace.spec.mjs`、`checks/test/suite-census.json`、`tests/README.md` 同步
- AC4: `snapshots/visual/README.md` 写明三条门槛；两张 PNG 已 `git rm`；`tests/checks/gates/repo-gates.test.mjs` hygiene 用例 46/46
- AC5: `snapshots/AGENTS.md` 含 fixed-point 节与伞形声明；`docs/engineering/surfaces.md` Never-move 例外；`node checks/verify/verify.mjs --skip-pack` 21 门 PASS；spec lane 891 例 / checks lane 529 例 exit 0
- AC6: 变更归档；`openspec/triggers.md` T-027 行注明下台阶；`_backlog/issues/2026-11-30-authored-tool-call-scenario.md` 已开（owner 要求随后一并落地归档）
