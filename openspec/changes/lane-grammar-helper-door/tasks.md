# Tasks

## 1. 车道门的注册

- [x] 1.1 先在 `tests/checks/test/suite-discovery.test.mjs` 补两条边界断言（spec 经 `bootAndReplay()` → `calls bootAndReplay()`；e2e 经它 → `null`），在 HEAD 上看 live-tree 断言红（两条 `does not spawn the product`）。
- [x] 1.2 `checks/test/lanes.mjs` 的 `SPAWN_DOOR` 注册 `bootAndReplay`，注释说明"门的注册表跟随驱动它的产品"。
- [x] 1.3 文档不是一个新规则：注释与卡片的 boundary 已足够；不加 `D-*` 行（process-only，无产品决策）。

## 2. Sighting

- [x] 2.1 Real entry: 维护者跑 `pnpm test`，`node checks/test/run.mjs --lane e2e` 从退出 2（文法拒绝启动）变为 56 个文件 / 542 例跑完，exit 0。
- [x] 2.2 Falsifier: 从 `SPAWN_DOOR` 去掉 `bootAndReplay`，`node --test tests/checks/test/suite-discovery.test.mjs` 的 `every suite file lands in a lane, and no spec suite spawns` 立刻红；恢复后绿。`pnpm backlog:prove-red BUG-323` 用反向补丁复现同一红。

## Delivery Record

- 外部行为: `node checks/test/run.mjs` 不再在启动前以 exit 2 拒绝运行；两个 keyless 回放 e2e 重新按其真实行为归入 e2e 车道（经 `bootAndReplay()` 真启动 vendored Host）。spec 车道规则不变：调用同一门的 spec 仍判违规。
- 影响面: `checks/test/lanes.mjs`, `tests/checks/test/suite-discovery.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 车道文法与共享驱动脱节（e2e 被误判为 in-process，整个测试入口拒绝启动）；门的注册表被误用为"白名单"而放过 spec。
- 选层理由: 分类是纯静态文件谓词，`tests/checks/**/*.test.mjs` 毫秒级可见且失败直接点名文件与原因；更低一层（单套件直跑）看不到 runner 的启动前置。
- 台阶: n/a（仓侧测试入口，不在 pack 的 1–5 台阶内）
- 实际跑了什么: `node --test tests/checks/test/suite-discovery.test.mjs`（先红：`every suite file lands in a lane, and no spec suite spawns` not ok，两条 `does not spawn the product` → 修后 12/12）；`node checks/test/run.mjs --lane e2e`（修前 exit 2 文法拒绝启动 → 修后 56 文件 / 542 例，exit 0）；`node checks/test/run.mjs --lane spec --lane checks`（exit 0）；`node checks/verify/verify.mjs --skip-pack`（21 门 PASS）；`pnpm backlog:prove-red BUG-323`（RED → GREEN）
- 证据坐标: `tests/checks/test/suite-discovery.test.mjs` 第 4 条（spec 门的 probe）与第 5 条（e2e 门的 probe）、第 6 条（live tree）；`checks/test/lanes.mjs` 的 `SPAWN_DOOR`；`checks/test/run.mjs` 的启动前置
- 先红检查: HEAD 上 `node --test --test-name-pattern="every suite file lands in a lane" tests/checks/test/suite-discovery.test.mjs` → not ok（两条 `does not spawn the product`）；`node checks/test/run.mjs --lane e2e` → exit 2。补门后两条转绿。
- 未执行的检查: `pnpm verify` 的 pack 两门（本变更不触 pack，未重跑）；`pnpm test --all` 全量（e2e/spec/checks 三个受影响车道已分别跑过）

## Deviation Register

- none: 单行注册 + 两条边界断言，范围与卡片一致。
