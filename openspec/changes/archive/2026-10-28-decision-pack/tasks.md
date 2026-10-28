# Tasks

## 1. 契约测试（red first）

- [x] 1.1 新增 `tests/lib/core/pack.test.mjs`：就绪案件输出七个首页块 + 四个附录块 + 页脚
- [x] 1.2 断言 stdout/`--out` 不写案件（哈希不变）
- [x] 1.3 断言 legacy 与 not_ready 的显式降级、缺失字段 `未提供`
- [x] 1.4 跑测试确认 red（模块不存在），实现后 5 pass

## 2. 实现

- [x] 2.1 新增 `src/lib/pack.mjs`：`renderDecisionPack(runDir)` 返回 `{ markdown, degraded, errors }`
- [x] 2.2 新增 `scripts/bsim/commands/pack.mjs`：`bsim pack <runDir> [--out <file>] [--json]`
- [x] 2.3 `scripts/bsim/cli.mjs` 注册命令；`reference/OPERATIONS.md` 与 `docs/design/50` 命令清单加一行
- [x] 2.4 跑 1.x 转绿（5 pass）

## 3. 文档

- [x] 3.1 `docs/design/50-run-state.md` 命令清单加 `bsim pack`；`src/README.md` 与 `tests/lib/README.md` 映射跟随
- [x] 3.2 归档时写入 2 条 requirement 到 `openspec/specs/decision-brief/spec.md`，更新 `docs/spec-trace.md`（`pnpm openspec:archive` 合并；spec-trace 在合并后补）

## 4. 验证

- [x] 4.1 跑 `pnpm test`（687 pass）、`pnpm verify`（13 gates PASS）、`pnpm openspec:check`（PASS）
- [x] 4.2 对 `runs/case-haitai-ai-cost` 渲染一次，抽查首页七块、附录四块、页脚结构与旧案件英文正文
- [x] 4.3 更新 Delivery Record（只写实际跑过的）

## Delivery Record

- 外部行为: 新增只读命令 `bsim pack <runDir> [--out] [--json]`，从 brief 与证据渲染一页纸 + 附录 + provenance 页脚；legacy/not_ready 显式降级；不写案件
- 影响面: 新增 `src/lib/pack.mjs` 与 `scripts/bsim/commands/pack.mjs`，注册到 CLI；文档命令清单与源码/测试映射；无状态/schema/gate 变更
- 实际跑了什么: `node --test tests/lib/core/pack.test.mjs`（5 pass）；`pnpm test`（687 pass）；`pnpm verify`（13 gates PASS，pack-artifact 在 git add 后）；`pnpm openspec:check`（PASS）；`bsim pack runs/case-haitai-ai-cost` 真实渲染并抽查首页与附录
- 未执行的检查: 打印/PDF 预览、三人走查；旧案件的正文语言仍为英文（由 C1 的真实 run 覆盖）

## Deviation Register

- none: 尚无偏差
