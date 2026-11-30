# Tasks

## 1. 投影守卫先红（spec 车道，`tests/checks/**/*.test.mjs`）

- [x] 1.1 `tests/checks/test/lane-ssot.test.mjs`：增三条用例——`testing.md` 列全五级台阶名（导出形态守卫 / 行为 spec / 注册生命周期 / REAL composition / 组装转录）；每级行要么有存在的资产路径要么有 `缺口:`；`tasks.md` 模板含 `失败类`/`选层理由`/`台阶` 且与 `checks/gates/openspec.mjs` 导出的字段表一致。先红（当前无台阶表、无字段）。
- [x] 1.2 `tests/checks/gates/` 下新建 readme-limitations.test.mjs：pack README Known Limitations 负控——临时去掉标题 → gate 红；标题在但 0 bullet → gate 红；恢复 → 绿。
- [x] 1.3 `tests/checks/openspec/openspec-config.test.mjs`（或同目录最近族）：rev 3 变更缺 `选层理由:` → `openspec` 门红；rev 2 变更不要求新字段 → 绿。

## 2. SSOT 与投影

- [x] 2.1 `docs/engineering/testing.md`：新增 "Evidence ladder for the pack" 与 "Pick the lane by failure class" 两节；"Visible skip" 补探针同源句；"Kill-rate baseline" 旁补 "Distribution check"。
- [x] 2.2 `openspec/schemas/bizsim/templates/tasks.md` Delivery Record 增三字段；`openspec/schemas/bizsim/schema.yaml` 同步说明；`checks/gates/openspec.mjs` 导出 `LADDER_FIELDS` 并在 rev ≥ 3 校验；`tools/openspec/new-change.mjs` 写 `x-schema-rev: 3`。
- [x] 2.3 新建 `checks/gates/` 下的 readme-limitations.mjs（标题逐字 + ≥1 顶层 bullet），注册进 `checks/gates/index.mjs`。
- [x] 2.4 `packages/bizsim-pack/README.md`：增 `## Known Limitations and Deferred Work`（脚本化 bash 证明不了真 CLI；replay 证明不了当前模型选择；`pack-install` 证明不了回合；`dom-replay` 证明不了 DSH chrome；手搭 lifecycle bench 维护自己的 slot 表）。
- [x] 2.5 新建 `snapshots/` 根的 AGENTS.md；`snapshots/README.md` 改为指向；`snapshots/session/README.md` 不动（C 变更登记场景）。
- [x] 2.6 `checks/test/run.mjs`：结尾摘要按 lane 打印test time 秒数与占比（只打印）；`docs/engineering/dev-loop.md` "Local gate tiers" 记 pre-push 全量取舍；`docs/reference/decisions.md` 增一条 D-*。
- [x] 2.7 `pnpm test:census` 更新 `checks/test/suite-census.json`（1.1–1.3 增用例）。

## 3. 本变更自身过门

- [x] 3.1 `.openspec.yaml` 改 `x-schema-rev: 3`；本 `tasks.md` Delivery Record 填三字段；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: `pnpm verify` 的 `openspec` 门对本卡后续变更 B/C 的 tasks.md（生成时为 rev 3 模板）要求三字段，删一行即红；`pnpm test` 的 `tests/checks/test/lane-ssot.test.mjs` 对 `docs/engineering/testing.md` 台阶表逐行核路径。
- [x] 4.2 Falsifier: 删 `tasks.md` 模板 `选层理由:` 一行 → 1.1 / 1.3 红；删 `testing.md` 组装转录行 → 1.1 红；删 pack README 标题 → 1.2 红；恢复后全绿。

## Delivery Record

- 失败类: 规则漂移（SSOT 与投影不一致）；空缺静默（台阶无资产却无 缺口 标记）；自白缺失（pack README 无 Known Limitations）
- 选层理由: 证据全是仓内文本/JSON 与门禁谓词的一致性，`node:test` 进程内毫秒级即可观察；不引入子进程、Loader 或浏览器。`spec` 车道已在跑这些文件，故不新建 `e2e`
- 台阶: 2（行为 spec：政策测试层 `tests/checks/**/*.test.mjs`）
- 外部行为: `pnpm openspec:new` 渲染出含 `失败类`/`选层理由`/`台阶` 的 Delivery Record；`pnpm verify` 对 rev ≥ 3 缺字段红、对 pack README 缺 Known Limitations 红；`pnpm test` 对 `docs/engineering/testing.md` 台阶表缺行/缺资产红，并在结尾打印 lane test time 占比；`snapshots/AGENTS.md` 存在
- 影响面: `snapshots/AGENTS.md`, `docs/engineering/testing.md`, `docs/engineering/dev-loop.md`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `openspec/schemas/bizsim/templates/tasks.md`, `openspec/schemas/bizsim/schema.yaml`, `checks/gates/openspec.mjs`, `checks/gates/readme-limitations.mjs`, `checks/gates/index.mjs`, `checks/README.md`, `checks/test/lanes.mjs`, `checks/test/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `tools/backlog/card.mjs`, `tools/openspec/new-change.mjs`, `tests/checks/test/lane-ssot.test.mjs`, `tests/checks/gates/readme-limitations.test.mjs`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/README.md`, `snapshots/README.md`, `packages/bizsim-pack/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify`（23 gates PASS，含 `readme-limitations`、`openspec`、`pack-artifact`、`pack-install`）、`pnpm test`（218 files / 1932 cases，0 fail / 0 skip，55s）、`pnpm openspec:check`（PASS）、`pnpm test:census`（218 suites）、`node checks/verify/verify.mjs --skip-pack`（21 gates PASS）、`pnpm export-dist`（重切 artifact record）；独立审查两轮：`subagent:694a209b-e469-4639-ac2c-ea465848b20f` REJECT（2 blocker + 9 should-fix）→ 修复；`subagent:bf1bee1e-ca5c-4a93-b76a-93b3f19f8b25` 复验再 REJECT（1 blocker：fence 长度不敏感 → 一处可假通过、一处可假失败）→ 修 fence 文法后复验；第三轮 `subagent:664999a4-6927-4bc8-b823-a62c7a0514fe` 指出 reopen 后基线取最新 add 导致影响面对账看到空 diff，改为取最早 add 并补回归
- 证据坐标: `tests/checks/gates/openspec-flow.test.mjs` 的 reopen 基线回归（归档→重开两次 add，必须仍看见原始 diff）；`tests/checks/test/lane-ssot.test.mjs` 三条新用例（台阶名、逐级资产/缺口、模板三字段）；`tests/checks/gates/readme-limitations.test.mjs` 十条（正例、缺节、变体标题、空节、缺 README、白名单、fence 内的假小节、HTML 注释内的假小节、唯一 bullet 被注释、空理由白名单、长 fence 遮挡与四反引号示例闭合）；`tests/checks/gates/openspec-flow.test.mjs` 四条 rev-3 用例（缺字段、rev 2 不受影响、全填通过+占位红、`n/a` 合法+TBD 红）；`pnpm verify` 的 `readme-limitations` 门对真实 pack README 取 FAIL→PASS；`pnpm test` 结尾新增 `test time by lane` 行
- 先红检查: 实现前 `node --test` 三套件 3/3 红（`lane-ssot` 因 `LADDER_FIELDS` 未导出而模块加载失败、`readme-limitations` 模块不存在、`openspec-flow` 无 rev-3 断言）；模板加字段前 `lane-ssot` 报 `missing "失败类"`；pack README 加节前 `pnpm verify` 报 `FAIL readme-limitations`；审查后补的实跑反例：删 `testing.md` 组装转录行 → `does not name rung "组装转录"`；标题改成 `## Known limits` → `missing the canonical ...`；两者恢复后绿
- 未执行的检查: `pnpm test:coverage` 不作为本变更证据（覆盖率门槛针对 `packages/bizsim-pack/**`，本变更只改 README 与仓内工具）；`pnpm test:mutants` 在 pre-push 全量跑，不在本变更的窄证据内

## Deviation Register

- none: 范围与卡一致
