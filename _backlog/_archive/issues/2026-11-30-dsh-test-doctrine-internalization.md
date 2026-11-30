---
status: 已结
opened: 2026-11-30
type: Task
review: agent
reviewed: 2026-11-30
reviewer: subagent:d20b9f50-e353-44b6-8072-8bd44ab26c81
review_note: approved by subagent:d20b9f50 after 22ebe179 REJECT and cf375315 REJECT-on-docs; blockers fixed before approval; the per-change history was squashed into dd3351dd for review
---

# Issue: 内化 DSH 测试教义：五级证据台阶、失败类决策流与组装转录（补 G1–G7）

## 问题与期望结果

**问题。** 本仓是 DSH 插件开发仓，DSH 的测试策略（`vendor/dsh/docs/testing.md` + `vendor/dsh/packages/AGENTS.md` + 15 篇消化专题）是反复敲打后的成熟经验。对照之下，车道文法、HMR-safety、负控/prove-red、verify-the-world、mutant 基线、可见跳过、hermetic home、test-support 7 包用 6 包——骨架已对齐；但三处血肉缺位，且 DSH 的"决策流"没有机械投影进我们的交付账本，导致今后加测试资产时仍靠人记得规矩：

- **G1 台阶五（组装转录）缺位**：唯一录制 `snapshots/session/lead-short/session.v4.jsonl` 共 23 个事件、零 `tool/call`，prompt 是 "Reply with exactly … Do not read files, call tools"。它证明 preset 装配到达模型，证明不了任何 BizSim 工具流。对组装后请求只做两处子串匹配（`tests/evidence/recorded-turn-replay.e2e.mjs:222-223`）+ 5 个工具名；完整 system prompt 与工具 schema 无逐字钉住，仓内无 sidecar、无 `snapshot.yml`、无 `workspace.expected/`。DSH 政策原文（`vendor/dsh/docs/testing.md` L55）："Every non-trivial model-, protocol-, or human-visible change adds or updates a keyless recorded-session scenario in the same PR"。
- **G2 host `apply()` 无真 Loader 入口的行为证据**：两处真 Loader 启动都不覆盖 host 行为——replay 测试断言全来自 preset/replay/header（`apply()` 坏掉不会红）；`pack-install` 门只证"行组合 + 端口开 + 启动页含 client"。唯一证行为的是 `tests/lib/host/dsh-agent-loop-host.spec.mjs` 的手搭 `ctx.plugin(bizsimHost, …)`；DSH 原文 "Hand-built `ctx.plugin(...)` suites are insufficient"。
- **G3 host 入口无 `name`/`inject`/`Config`、无导出守卫**：`packages/bizsim-pack/src/index.js` 只导出 `apply` + `sessionDirectoryOf`；cordis `fiber.ts:50-51` `if (!runtime.Config) return config`——无 `Config` 则任何配置原样放行，`cordis.patch.yml` 拼错键名静默通过，违反 DSH "Misconfiguration fails loud"。导出守卫（`'default' in mod`、`unwrapExports` round-trip）只对 client 做（`tests/contracts/client-modules.spec.mjs:88-98`）；host 若有人加 `export default`，`tests/` 无一处会红（postmortem 0001 形态）。
- **G4 决策流未机械投影**：DSH 决策流三问（失败类是什么？最低能看见它的层、为什么不是更低一层？引入回归时哪条断言会红？）在 `openspec/schemas/bizsim/templates/tasks.md` Delivery Record 里只有后一问（`先红检查`），前两问无处可写，`checks/gates/openspec.mjs:59-61` 也不查。
- **G5 分布无登记**：最近一次 `pnpm test`：spec 98 文件/94.9s，e2e 55 文件/273.2s（**62.3% 墙钟**），checks 63/67.2s，entry 1/3.0s。DSH 第 15 篇"分布自检"第 2 问（每条昂贵用例能一句话说出 unit 为何看不见）在仓内无载体。
- **G6 手搭替代原生**：replay 驱动手写 `spawn(process.execPath, ['--import','tsx/esm', SOURCE_CLI])` + `waitForToken`（DSH："Do not hand-write `--import tsx` for these subprocesses"；原生 `runLoaderSmoke`/`resolveExampleLaunch` 未用）；录制脚本"是否全部走到"既无 `assertConsumed()` 也无 DSH 原生的整份归一化日志比对。
- **G7 规则的家缺两处**：无 `snapshots/` 根的 AGENTS.md（DSH 把场景树指令放在资产旁）；`packages/bizsim-pack/README.md` 无 `## Known Limitations and Deferred Work`（DSH `verify-package-readme-limitations` 门：每个包自白"这些 mock 证明不了什么"）。

**附带发现**：`lead-short` 录制时标题 LLM 开着（事件含 `session/title-llm-request`），只有 1 条回放条目；DSH 在所有回放组合禁 `session-title-llm`（`vendor/dsh/snapshots/session/text-turn/cordis.snapshot.yml` L11-12，理由见 `vendor/dsh/.agents/notes/implemented/testing/2026-07-24-web-gui-browser-e2e-lane.md` L19），我们的 replay patch 未禁——DSH 已踩过并绕开的竞态。

**期望结果。** DSH 的测试经验内化为本仓自己的资产，今后新增测试资产/选策略时被机械守卫逼着遵循：
1. `docs/engineering/testing.md` 成为本仓的五级证据台阶 SSOT（台阶 × 失败类 × 资产路径 × 显式缺口），投影进 OpenSpec 任务模板与门禁；
2. host 插件按 DSH function-plugin 契约导出 `name`/`inject`/`Config`，配置错键在 load 时失败；有导出守卫与真 Loader 组合测试（Config 两脸）；
3. 第一条**工具调用**录制场景落地：`snapshot.yml`（闭集 schema）+ `session.v4.jsonl` + 请求 sidecar（`system-prompt.expected.md` / `tool-schemas.expected.json`）+ `workspace.expected/` + 归一化日志比对；replay patch 禁 `session-title-llm`；
4. `snapshots/` 根的 AGENTS.md 与 pack README Known Limitations 把规矩写在资产旁。

## 当前情况

- 研究已完成（本轮）：DSH 15 篇专题 + `vendor/dsh` 源码核验（`vendor/dsh/docs/testing.md`、`vendor/dsh/packages/AGENTS.md`、`vendor/dsh/packages/test-support/` 七包 README 的 Known Limitations、`snapshots/session/fs-write|skill-load|text-turn` 场景、`headless.snapshot.ts` 驱动、`session-snapshot/src/{manifest,normalize,suite}.ts`、`loader-smoke/src/index.ts`、`cordis/src/fiber.ts`）。
- 已确认可直接复用的 DSH 纯函数（从 vendored `lib/index.js`，`node:test` 下已验证可用）：`parseSnapshotManifest`（14 键闭集）、`scrubSystemPrompts`/`scrubToolSchemas`/`formatSystemPromptSnapshot`/`formatToolSchemasSnapshot`/`restorePinnedToolSchemas`、`normalizeSessionSnapshots` + `redactSessionSnapshotIds`、`captureExpectedWorkspaceSnapshot` + `.empty`、`assertSessionFixtureVersion`。套件工厂 `defineAcpSnapshotSuite` 是 ACP 专用、headless 驱动是 DSH 仓本地 1456 行——**不可复用，需薄本地驱动**（现有 replay 测试 238 行已覆盖前半段）。
- `runLoaderSmoke` 对本仓适用（被测对象 = vendored DSH CLI + 插入的 pack），但 `bootProductionProfile` 是 DSH 仓私有不导出。
- Change B 的 capability owner：`host-boundary`（"The host half …" 系列需求，L48–L266）。
- 依赖顺序：无前置；三变更可独立落地，按 A → B → C。

## 未决问题

无。唯一需要人的事项（本卡不阻塞）：**live 录制**（真实模型跑工具调用）需要密钥，本轮以 `recording: authored` 场景落地结构；live 版本由 owner 后续按 `snapshots/session/lead-short/README.md` 的刷新纪律补录。

## 下一步

按 `## Change map` 顺序 `pnpm openspec:new` 三个变更，逐个红测试先行的落地、填 Delivery Record、`pnpm openspec:archive <change> --issue 2026-11-30-dsh-test-doctrine-internalization --close --review …`（Change A 触及 `checks/gates/` → 需独立 `reviewer: subagent:<id>`）。

## 方案与取舍

### Change A — 内化文档与契约（`skip_specs: true`，1 个 tooling/docs 变更）

1. `docs/engineering/testing.md` 增两节：
   - **Evidence ladder for the pack**：五级台阶（导出形态守卫 / 行为 spec / 注册生命周期 / REAL composition / 组装转录）× 抓什么失败 × 本仓资产路径 × 显式 `缺口:` 行。空缺可见，不许静默。
   - **Pick the lane by failure class**：失败类 → 最低可见层 → 为什么不是更低一层 → 负控形态。沿用现有 "Which evidence for which change" 表的风格。
   - "Visible skip" 规则补一句：豁免/跳过/前置条件探针必须与用例同一判据（DSH 12 篇）。
2. `openspec/schemas/bizsim/templates/tasks.md` Delivery Record 增 `失败类:` `选层理由:` `台阶:`；`openspec/schemas/bizsim/schema.yaml` 同步说明；`checks/gates/openspec.mjs` `DELIVERY_FIELDS` 增三字段。
3. `tests/checks/test/lane-ssot.test.mjs` 扩：testing.md 必须列全五级台阶名；每级要么有资产路径要么有 `缺口:`；模板与门禁字段一致。
4. 新建 `snapshots/` 根的 AGENTS.md：只放 session-driven 场景；`snapshot.yml` 闭集 schema；`session[.vN].jsonl` 世代规则；sidecar 每 header class 一个 owner；`workspace.final` + `workspace.expected/` 刷新只读；非 session 期望留 owner。`snapshots/README.md` 改为指向。
5. `packages/bizsim-pack/README.md` 增 `## Known Limitations and Deferred Work`：脚本化 `bash` 证明不了真 CLI；replay 证明不了当前模型选择；`pack-install` 证明不了回合；`dom-replay` 证明不了 DSH chrome；手搭 lifecycle bench 维护自己的 slot 表。小 gate `checks/gates/` 下的 readme-limitations.mjs（标题逐字存在 + ≥1 顶层 bullet）注册进 `pnpm verify`，负控在 `tests/checks/gates/` 下的 readme-limitations.test.mjs。
6. `docs/engineering/dev-loop.md` 记一句 DSH 原则"不重复已通过的检查；CI 拥有全量"（我们 pre-push 全量是仓小的取舍，写明）。

### Change B — host 插件契约与真 Loader 组合（`host-boundary` delta）

1. `packages/bizsim-pack/src/index.js`：增 `export const name = 'bizsim-host'`、`export const Config = Schema.object({ hostLog, credentials, defaultWorkspace })`（schemastery，经 `@deepseek-ai/cordis` 再导出，与 DSH 包同款）；`inject` 不声明（依赖全可选，走 `ctx.inject`/`ctx.get`），在 JSDoc 写明原因。
2. `tests/contracts/` 下新建 host-exports.spec.mjs：照抄 `vendor/dsh/packages/lsp/tool-lsp/tests/load-path.spec.ts`——`'default' in mod === false`、`Loader.prototype.unwrapExports` round-trip、`name`、`typeof Config`、`typeof apply`。
3. `tests/contracts/` 下新建 dsh-loader-composition.spec.mjs：照抄 `vendor/dsh/packages/todo/tool-todo/tests/loader-composition.spec.ts` 骨架——`ctx.plugin(Loader)` + 白名单 `ctx.loader.internal.import` + `cordis:include` 读临时 `cordis.yml`；断言 Config 两脸：`defaultWorkspace.directoryName` → 用户可见 workspace 目录名（`tests/lib/host/host-default-workspace.spec.mjs` 已有行为的 Loader 级复现）；`hostLog.logDir` → durable `bizsim-host.jsonl` 路径；**错键/错类型 → load 时 throw**（负控）。
4. `docs/reference/spec-trace.md` 增一行；`openspec/specs/host-boundary/spec.md` 增需求 "The host half declares its Cordis plugin contract so misconfiguration fails at load"。

### Change C — 第一条工具调用录制场景（`skip_specs: true`，测试资产 + 驱动）

1. `tests/evidence/recorded-turn-replay.e2e.mjs` 的 replay patch 增 `- id: session-title-llm / disabled: true`（先做，独立可验）。
2. `snapshots/session/` 下新场景目录（`recording: authored`）：snapshot.yml（`version: 1`、`profile: web`、`recording: authored`、`header: {class: lead, pin: true}`、`workspace.final: true`）+ `session.v4.jsonl`（header + user 任务 + 2 个 `assistant/message`：bash `./bin/bsim init …` 的 tool-call 流 → 最终文本；投影：去 seq/time、`{{system}}`/`{{tools}}`/`{{cwd}}`/`{{session:N}}`）+ `system-prompt.expected.md` + `tool-schemas.expected.json` + `workspace.expected/runs/case-<slug>/…`。
3. 驱动 `tests/helpers/` 下 snapshot-driver.mjs（include 模式外的共享 fixture，不注册用例）：从现有 replay 测试抽出"建临时 home → 装 pack → 写 patch → 启动 → 回合 → 收割"；改用 `runLoaderSmoke`/`resolveExampleLaunch`；回放后做三比对——`normalizeSessionSnapshots` 整份日志、sidecar（`formatSystemPromptSnapshot`/`restorePinnedToolSchemas`）、`captureExpectedWorkspaceSnapshot`；`parseSnapshotManifest` 读 `snapshot.yml`。
4. `tests/evidence/` 下新建 snapshot-scenarios.e2e.mjs：遍历 `snapshots/session/` 下每个带 snapshot.yml 的场景，每场景一个用例；负控：篡改 sidecar 一字 → 红；篡改 `workspace.expected` → 红。
5. `snapshots/session/README.md`、`snapshots/` 根的 AGENTS.md（A 已建）登记场景；`tests/README.md`、`pnpm test:census`。

**取舍。**
- 不采用 per-file 100% 覆盖（对 `.mjs` 直发仓成本过高；现有 per-file `maxUncovered` + 分支地板 + `baseline-guard` 判据等价）。
- 不采用 DSH 的 pre-push 只跑 typecheck（仓小，全量 pre-push ~8 min 可接受；在 dev-loop 写明是有意取舍）。
- Change C 用 `authored` 而非 `live`：本轮无密钥授权；DSH 明确 `recording: authored` 是合法形态且 record 永不重录；回放本就不证明当前模型选择（DSH 10 篇）。live 版本留 owner 后补。
- 不引入 vitest 车道：session-snapshot 纯函数在 `node:test` 下已验证可用；只有 `defineAcpSnapshotSuite` 需要 vitest，本仓不用它。
- 不迁移 `dsh-plugin-lifecycle.spec.mjs` 到 `SlotTestRuntime`（现有手搭 bench 工作正常，收益低于成本；记入 Known Limitations）。

## 验收标准

- **AC1（Change A · 教义内化）**：`docs/engineering/testing.md` 含五级台阶表与失败类选层表；`openspec/schemas/bizsim/templates/tasks.md` Delivery Record 含 `失败类`/`选层理由`/`台阶`，`checks/gates/openspec.mjs` 缺字段即红（负控）；`tests/checks/test/lane-ssot.test.mjs` 扩展守卫先红后绿；`snapshots/` 根的 AGENTS.md 存在；pack README 含 `## Known Limitations and Deferred Work` 且新 gate 负控红。
- **AC2（Change B · host 契约）**：`packages/bizsim-pack/src/index.js` 导出 `name`/`Config`；host-exports.spec.mjs 对 host 做 `'default' in` + `unwrapExports` round-trip；dsh-loader-composition.spec.mjs 经真 Loader 断言 Config 两脸；错键配置 load 时 throw（负控红）；`spec-trace.md` 与 `host-boundary` spec 同步。
- **AC3（Change C · 组装转录）**：`snapshots/session/lead-short/` 取得 `snapshot.yml`（经 DSH `parseSnapshotManifest` 闭集解析）与请求 sidecar（`system-prompt.expected.md` + `tool-schemas.expected.json`），一条真 Loader 回放把**组装后的完整 system prompt 与工具 schema** 逐字比对到 sidecar；`snapshots/session/` 下每个场景的 snapshot.yml 有结构守卫（每场景必备文件、世代命名、pin owner 唯一）；replay patch 禁 `session-title-llm` 并有守卫；负控（sidecar 改一字、schema 少一项）各红。
- **AC3-gap（不计入本卡）**：第一条**工具调用**录制（模型调 `bash` → 真 `bsim` 写盘 → `workspace.expected` 整树比对）需要真实模型密钥；本卡只交付 sidecar/manifest/title-race 三项，工具调用场景由触发器 T-027 承接。
- **AC4（全量门禁）**：`pnpm verify`（含 `host-boundary`、`vendor`、新 docs gate）、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check` 全绿，0 skip。
- **AC5（收口）**：三变更按序归档，本卡 `已结` 并逐项核销 `AC1..AC5`；`docs/reference/decisions.md` 记一条 D-*（DSH 测试教义内化：五级台阶 SSOT + 失败类账本）。

## Change map
- change_count: 3
- changes: 2026-11-30-dsh-test-doctrine-internalization, 2026-11-30-host-plugin-contract-and-loader-composition, 2026-11-30-recorded-tool-call-scenario
- why_this_many: three independent landing boundaries — A is docs/contract only (skip_specs) and makes the doctrine mechanical; B changes host-boundary product behavior (Config schema → misconfig fails loud) and needs its own delta + review; C is a test asset + driver (skip_specs) that depends on A's `snapshots/` 根的 AGENTS.md rules but not on B
- not_split_because: within each change the parts share one contract — A's guards exist only to project A's SSOT; B's export guard and Loader composition both prove the same plugin contract; C's scenario, sidecar, and driver are one recorded-transcript asset
- landing_order: A → B → C (A first so B and C's Delivery Records can use the new fields; C after A's `snapshots/` 根的 AGENTS.md)

## 落地关联

- change: `2026-11-30-dsh-test-doctrine-internalization` (archived 2026-11-30)
- change: `2026-11-30-host-plugin-contract-and-loader-composition` (archived 2026-11-30)
- change: `2026-11-30-recorded-tool-call-scenario` (archived 2026-11-30)
- AC1: `docs/engineering/testing.md` 五级台阶表 + `checks/gates/readme-limitations.mjs` + `tests/checks/test/lane-ssot.test.mjs` / `tests/checks/gates/readme-limitations.test.mjs` / `tests/checks/gates/openspec-flow.test.mjs`（rev-3 三字段）；`pnpm verify` 21 门、`pnpm test` 218 files / 1932 cases；实跑反例：删台阶行 → `does not name rung "组装转录"`，改标题 → `missing the canonical`
- AC2: `packages/bizsim-pack/src/index.js` 导出 `name`/`Config`；`tests/contracts/host-exports.spec.mjs`（3 条）、`tests/contracts/dsh-loader-composition.spec.mjs`（5 条，含两类错配置在加载期 reject）；`openspec/specs/host-boundary/spec.md` 增 3 条需求 + `docs/reference/spec-trace.md` 3 行；`pnpm verify` 23 门、`pnpm test` 220 files / 1946 cases、`pnpm test:mutants` 54/54
- AC3: `snapshots/session/lead-short/snapshot.yml`（DSH `parseSnapshotManifest` 通过）+ 三个 sidecar（`system-prompt.expected.md` / `tool-schemas.expected.json` / `skill-catalog.expected.md`）+ 逐字比对；`tests/evidence/snapshot-manifests.spec.mjs` 8 条、`tests/evidence/recorded-turn-replay.e2e.mjs` 2 条；`session-title-llm` 禁行有守卫；三个负控（prompt 一字、schema 删工具、catalog 改 skill 名）实跑红
- AC4: `pnpm verify` 23 gates PASS、`pnpm test` 221 files / 1958 cases 0 fail / 0 skip、`pnpm test:coverage` 既有门保持、`pnpm openspec:check` PASS
- AC5: 三个变更按 A→B→C 归档（逐变更历史在 `dd3351dd` 中压成一个提交，归档目录与 INDEX/STATUS 均已更新）；独立审查 7 轮（A: 694a209b/bf1bee1e/664999a4/5de3b76e；C: 22ebe179/cf375315/d20b9f50）；`docs/reference/decisions.md` 记 D149
