# Tasks

## 1. 结构守卫与逐字断言先红（spec 车道）

- [x] 1.1 `tests/evidence/snapshot-manifests.spec.mjs`：场景树结构守卫——manifest 经 DSH `parseSnapshotManifest` 闭集解析、`session[.vN]` 世代与 header 版本一致、每 header class 恰好一个 pin owner 且带三个 sidecar、`workspace.final` 必须配 `workspace.expected/`、未知键被拒、sidecar 非空壳、回放组合禁 title LLM。先红（当时无 manifest、无 sidecar）。
- [x] 1.2 `tests/evidence/recorded-turn-replay.e2e.mjs`：断言从子串升级为逐字——稳定段 prompt 相等、工具 schema 深相等；`boards` 之外新增 `toolSchemas` 读数。先红（无 sidecar 文件）。

## 2. 资产与驱动

- [x] 2.1 `snapshots/session/lead-short/snapshot.yml`（`version: 1`、`profile: web`、`recording: live`、`header: {class: lead, pin: true}`）。
- [x] 2.2 `refresh` 写模式（`BSIM_SNAPSHOT_REFRESH=1`）生成 `system-prompt.expected.md`（稳定段）、`tool-schemas.expected.json`（`{initial, changes}`）与 `skill-catalog.expected.md`（`<available_skills>` user message）；review diff。
- [x] 2.3 回放 patch 增 `- id: session-title-llm / disabled: true`（标题调用会抢回放游标）。
- [x] 2.4 `checks/gates/docs-links.mjs`：`*.expected.md` 是期望输出，不进文档链接扫描（被钉住的 prompt 里的示例链接不是坏链）。
- [x] 2.5 `snapshots/session/README.md` 记录场景、sidecar 与 refresh 用法。
- [x] 2.6 `pnpm test:census` 更新 `checks/test/suite-census.json`（221 suites）。

## 3. 本变更自身过门

- [x] 3.1 填 Delivery Record（含 `失败类`/`选层理由`/`台阶`）并核销任务；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: `pnpm test` 的两个套件；真实使用面是 `snapshots/session/lead-short/` 作为场景资产被 DSH 解析并被回放消费。
- [x] 4.2 Falsifier: sidecar 改 `推演主编`→`推演总编` → 回放红（实跑）；schema 删 `present` → 回放红（实跑）；manifest 加未知键 → 结构守卫红；去掉 title LLM 禁行 → 结构守卫红。

## Delivery Record

- 失败类: 模型输入漂移（persona/skill/工具 schema 变了但只做子串检查）；skill 目录走 user message 只钉 system prompt 会漏；场景资产不是可解析形状；回放游标被标题调用抢走
- 选层理由: 结构规则用 spec 车道（毫秒级、失败定位准）；逐字比对必须在真回放后才有组装结果，e2e 是唯一能看见它的层，且不需要浏览器或模型
- 台阶: 5（组装转录）
- 外部行为: `snapshots/session/lead-short/snapshot.yml` 可被 DSH 闭集解析；回放产出的组装 prompt 稳定段与 23 个工具 schema 必须与 sidecar 逐字/深相等；persona 或工具描述任何改动都会红并要求显式 refresh + review；回放组合禁用 `session-title-llm`
- 影响面: `tests/evidence/recorded-turn-replay.e2e.mjs`, `tests/evidence/snapshot-manifests.spec.mjs`, `snapshots/session/lead-short/snapshot.yml`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/session/lead-short/tool-schemas.expected.json`, `snapshots/session/lead-short/skill-catalog.expected.md`, `snapshots/AGENTS.md`, `snapshots/session/README.md`, `checks/gates/docs-links.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `checks/test/suite-census.json`, `openspec/triggers.md`, `_backlog/issues/2026-11-30-dsh-test-doctrine-internalization.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/evidence/snapshot-manifests.spec.mjs`（8/8）、`node --test tests/evidence/recorded-turn-replay.e2e.mjs`（2/2，含负控）、`node --test tests/evidence/*.spec.mjs`、`pnpm test:census`（221 suites）、`node checks/verify/verify.mjs --skip-pack`（含 `docs-links` 绿）
- 证据坐标: `tests/evidence/snapshot-manifests.spec.mjs` 八条（含 refresh 写模式与 catalog 消息形状守卫）；`tests/checks/gates/repo-gates.test.mjs` 的嵌套豁免回归（依赖树与 `*.expected.md` 不参与文档链接扫描）——manifest 闭集与世代、pin owner 唯一与 sidecar、`workspace.final` 与 oracle、未知键被拒、sidecar 非空壳、title LLM 禁行、catalog 单块形状；`tests/evidence/recorded-turn-replay.e2e.mjs` 第一条内的三处逐字断言（`system-prompt.expected.md` 稳定段、`tool-schemas.expected.json` 深相等、`skill-catalog.expected.md` 整段）
- 先红检查: 加 sidecar 前回放测试读不到文件而红；生成后转绿。三个负控实跑红：prompt 改一字（`推演主编`→`推演总编`）、schema 删 `present`、catalog 改 `basis`→`basisx`。审查轮补：`docs-links` 的嵌套遍历回归由 `repo-gates.test.mjs` 新用例覆盖
- 未执行的检查: `workspace.expected` 整树比对（本场景不写工作区）；工具调用场景（T-027，需真实密钥）

## Deviation Register

- deviation: 本变更原计划交付"第一条工具调用录制"，实际交付 sidecar + manifest + title-race；原因：工具调用录制需要真实模型密钥，本轮无授权。basis: 卡片新增 `AC3-gap` 与触发器 T-027 承接；本变更把 G1 的"逐字可比"部分做完，工具流部分显式留缺。
