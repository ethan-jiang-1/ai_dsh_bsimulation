---
status: 已结
opened: 2026-12-07
type: Task
review: agent
reviewed: 2026-12-07
reviewer: agent:owner
review_note: AC1: tools/dev/gui.sh --inspector + tests/checks/dev/gui-permission-mode.test.mjs (12/12 PASS); AC2: tests/contracts/dsh-whole-client.vitest.ts (27/27 PASS, 8-locale/slots/access/fast-check); AC3: tests/lib/host/dsh-agent-loop-host.spec.mjs (10/10) + tests/evidence/llm-fault-recovery.e2e.mjs + tests/evidence/replay-hang-interrupt.e2e.mjs + tests/helpers/snapshot-replay.mjs; AC4: probes/e2e/dom-replay.mjs (pnpm test:page PASS) + probes/e2e/report.mjs + tests/checks/e2e/probe-report.test.mjs + tests/contracts/tool-parity.spec.mjs; AC5: packages/bizsim-pack/src/client/** + client/client.js + tests/contracts/client-route-resolution.spec.mjs + pnpm verify --strict-warnings (23/23) + pnpm test:coverage host+client (2439/2439) + pnpm test:mutants (61/61)
---

# Issue: 落地 DSH 0.2.2 侦探式 QA/开发观测工具链与客户端相对路由反代修复

> 研究来源：[2026-12-07-dsh-0-2-2-tooling-and-observability](../research/2026-12-07-dsh-0-2-2-tooling-and-observability/README.md)（收敛落地稿：[2026-12-07-minimal-smooth-landing-plan.md](../research/2026-12-07-dsh-0-2-2-tooling-and-observability/2026-12-07-minimal-smooth-landing-plan.md)）

## 问题与期望结果

升级 `vendor/dsh` 至 `dsh-v0.2.2-rc.5` 后，对照本仓 608 例历史逃逸缺陷（尤其 `BUG-480..BUG-617` 端到端逃逸样本），暴露出四类高杠杆缺口：
1. 开发期缺少实时透视镜（实时 KV-Cache 命中率、TTFT、`Session log` 准星拾取、Host LLM fetch 抓包与 Cordis 树），而 DSH 0.2.2 已预构建好 `inspector-profile`；
2. 整端客户端测试（`dsh-whole-client.vitest.ts`）尚未启用 DSH 0.2.2 全 8 语种 `LOCALE_IDS` 净面扫查、关键槽位闭集占位快照、`TestClientOptions.access` 权限拒绝态与 `fast-check` 状态机乱序属性测试；
3. 宿主/回放层尚未启用 DSH 0.2.2 新增 `@deepseek-ai/dsh-tool-testkit`、`@deepseek-ai/dsh-llm-mock-server` 真传输断流对抗、`dsh-llm-replay` 的 `childFiles` / `replay.override.json` (`hang` + `readyFile`)、KV-Cache `expectPrefixExtension` 与双序挂载 `shutdown-drain`，且 `tests/helpers/snapshot-replay.mjs` 存在 `freePort()` TOCTOU 竞态；
4. `probes/e2e/` 缺 `elementFromPoint` 顶层遮挡探针、390px 极限内容压测、`web boot: warning` 控制台绊线与 `tool-parity` 模型可见工具面闭集守卫；且 `packages/bizsim-pack/src/client/` 存在 **17 处根绝对路由 `fetch('/bizsim/...')`**，在 DSH 0.2.2 `dsh web --public-url .../ui/` 前缀剥离反代部署下全线 404。

期望结果：以零新 npm 依赖、零修改 `vendor/dsh`、零污染生产包的最小顺滑改动，将上述四块能力分别落地到 `tools/`、`tests/`、`probes/` 与 `packages/bizsim-pack/src/client/`，全部通过仓库全套验证门禁并清结归档。

## 当前情况

- `vendor/dsh` 已钉于 `dsh-v0.2.2-rc.5`（`9c2670d3bc`），`bash tools/dev/vendor-build.sh` 已产出 `inspector-profile`/`inspector`/`session-inspector`/`client-ui-stats`、`tool-testkit`、`llm-mock-server`、`llm-replay`、`client-runtime`、`remote-mock`、`session-snapshot`、`loader-smoke`、`agent-loop-testkit` 全部 `lib/` 产物，且 `vendor/dsh/node_modules/fast-check` 现成可用。
- 本仓根目录未安装 Playwright，浏览器验证沿用零重依赖原生 Chrome CDP（`ws`）。

## 未决问题

- 无未决产品决策；用户已作为 owner 显式授权按研究结论立卡落地并在完成后归档 Issue 与研究题。

## 下一步

1. 先落变更 1（`dsh-022-dev-tooling-and-detective-tests`，`skip_specs: true`，仅改 `tools/`、`tests/`、`probes/`、`docs/`），全绿后提交并归档；
2. 再落变更 2（`cockpit-relative-routes-and-proxy-guard`，`--conforms-to`，改 `packages/bizsim-pack/src/client/**` 与构建产物 `client/client.js` + 静态路由守卫与前缀反代测试），完成 `test:census`、`export-dist`、`test:mutants --record-baseline` 收口后归档并关闭本卡及研究题。

## 方案与取舍

已排查 `openspec/rejected/`（`platform` / `cockpit` / `repo`）与 `openspec/triggers.md`：
- `R-001`：`vendor/dsh` 严格只读，零改动；仅从仓库维护侧（`tools/`、`tests/`、`probes/`）合法消费已构建包，发布包 `packages/bizsim-pack/` 零 `vendor/dsh` 导入。
- `R-003` / `R-059`：`inspector-profile` 仅作为 `tools/dev/gui.sh --inspector` 本地开发 opt-in 叠加层，绝不写入 `packages/bizsim-pack/cordis.patch.yml` 或引入生产依赖；不注册 `ctx.sessionTelemetry` 单例。
- `R-006`：不写自定义 `SessionEvent`，保持 `bizsim-host.jsonl` 与 `logs/present.jsonl`。
- `R-046` / `R-051` / `R-052` / `R-053` / `R-054`：保持 `pnpm test` 无 Chrome 浏览器、`tools/probes/checks` 动词分离、四车道后缀不重叠与基线只严不松；不硬搬 Playwright，只吸收其纯 DOM/JS 探针逻辑进现有 Chrome CDP 脚本。
- `openspec/triggers.md`：本工作不触发 `T-019`/`T-023`/`T-027` 等挂起项。

## 验收标准

- **AC1（开发观测叠加层）**：`tools/dev/gui.sh --inspector` 可校验并透传 `--patch <vendor/dsh/.../inspector-profile/cordis.patch.yml>`，不触碰生产包，由 `tests/checks/dev/` 单元回归锁定。
- **AC2（整端客户端 0.2.2 满血守卫）**：`tests/contracts/dsh-whole-client.vitest.ts` 覆盖 DSH 0.2.2 全 8 语 `LOCALE_IDS` 净面扫查、关键槽位闭集占位快照、`TestClientOptions.access` 拒绝态、以及基于 `fast-check` 的确定性 Cockpit 状态机乱序属性测试，`pnpm test:client:whole` 全绿。
- **AC3（无 Key 宿主管道 / 故障对抗 / 多角色与半空中断回放）**：`tests/lib/host/dsh-agent-loop-host.spec.mjs` 接入 `@deepseek-ai/dsh-tool-testkit`、`expectPrefixExtension` KV-Cache 前缀守卫与双序挂载 `shutdown-drain`；新增 `tests/evidence/llm-fault-recovery.e2e.mjs` 接入 `@deepseek-ai/dsh-llm-mock-server` 验证真实 HTTP/SSE 断流恢复与 `bsim trace`/`probe:trajectory` 归因；`tests/helpers/snapshot-replay.mjs` 消除 `freePort()` 竞态改用 `--port 0` 并支持 `childFiles` + `overrideFile` (`hang` + `readyFile`)，由 `tests/evidence/replay-hang-interrupt.e2e.mjs` 确定性验证零 `sleep` 半空中断。
- **AC4（浏览器探针增强与模型工具面闭集）**：`probes/e2e/dom-replay.mjs` 新增 `elementFromPoint` 顶层遮挡探针与 390px 极限内容压测并保持 `pnpm test:page` 全绿；`probes/e2e/{dsh-page,page-replay,journey,session}.mjs` 控制台绊线补入 `web boot: warning` 与失败现场摘要；新增 `tests/contracts/tool-parity.spec.mjs` 锁定 5 角色真实 `toolSet` 闭集。
- **AC5（客户端文档相对路由与反代守卫）**：`packages/bizsim-pack/src/client/**` 全部 17 处根绝对 `/bizsim/...` 改为文档相对 `bizsim/...` 并重编 `client/client.js`，新增 `tests/contracts/client-route-resolution.spec.mjs`（AST 静态守卫 + 前缀剥离反代实测），并通过 `pnpm verify --strict-warnings`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:page`、`pnpm test:mutants` 与干净 `export-dist` / `test:mutants --record-baseline` 收口。

## Change map

- change_count: 2
- changes: dsh-022-dev-tooling-and-detective-tests, cockpit-relative-routes-and-proxy-guard
- why_this_many: 变更 1 纯改仓库 `tools/`、`tests/`、`probes/` 与工程文档（`skip_specs: true`，零改动发包代码）；变更 2 修改发包产物 `packages/bizsim-pack/src/client/**` 与 `client/client.js` 契约路由（需 `--conforms-to` 回归证明及 `export-dist` + `test:mutants --record-baseline` 洁净树收口），二者位于独立 OpenSpec 边界且可独立验证归档。
- not_split_because: 变更 1 内的四项均为同一仓级 DSH 0.2.2 侦探测试/观测基础设施面，不拆成文件级变更工厂（遵守 R-049）；变更 2 为单一客户端相对路由契约修复。
- landing_order: 1) dsh-022-dev-tooling-and-detective-tests -> 2) cockpit-relative-routes-and-proxy-guard

## 落地关联

- change: `dsh-022-dev-tooling-and-detective-tests` (archived 2026-12-07)
- change: `cockpit-relative-routes-and-proxy-guard` (archived 2026-12-07)
