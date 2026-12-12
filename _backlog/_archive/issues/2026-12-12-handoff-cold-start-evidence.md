---
status: 已结
opened: 2026-12-12
type: Task
review: agent
reviewed: 2026-12-12
reviewer: subagent:reviewer
review_note: 独立复核 PASS (subagent:reviewer, HEAD 8e6bde10; behavior reviewed at 01c5e0d1, final delta docs/test only). AC1: tests/checks/dev/bootstrap.test.ts (10 tests; cold-clone plan inits the submodule and installs vendored deps before the root workspace); AC2: tests/checks/release/page-evidence.test.ts + runtime/reports/e2e/page-evidence.json (observed 0.2.2-rc.5); AC3: tests/checks/release/handoff.test.ts + `pnpm handoff` (BLOCKED without evidence, READY with it); AC4: tests/checks/release/export-dist.test.ts + `pnpm export-dist -- --check` (PASS, sha b079d4e1); AC5: runtime/reports/verify/2026-12-12T14-53-19-630Z.json (31 gates) + `pnpm test` 2742 pass. Residual: version normalization accepts only the dsh-prefix/v spellings; coverage and mutants were not re-run.
---

# Issue: Handoff: cold-clone bootstrap, page evidence, digest reproduction

## 问题与期望结果

L1 接手体检（视角 A，commit `01e150f9`）暴露三处"接手要猜一次"的缺口：

1. **冷启动**：`README.md:116` 承诺"fresh clone 跑 `pnpm bootstrap`"；`tools/dev/bootstrap.ts:34` 只探测 `node_modules`、pack `lib/`、vendor Web 三项，不探测 `vendor/dsh` 子模块。冷克隆直接 `pnpm install` 会因 `workspace:*` 解析失败，错误不点名子模块，修复线索只在 `AGENTS.md:32`。
2. **页面证据**：`probes/e2e/dsh-page.ts` 已把断言结果写成 `dsh-page-report.json`，但没有任何消费者；`README.md:125` 与 `docs/engineering/evaluation.md:19` 只能以散文声明"2026-12-12 有真实页面证据"。证据不成物、无新鲜度检查，release act 也不读它。
3. **分发复现**：`README.md:124` 声称"clean clone 用 `pnpm export-dist` 复现同一 digest"，但 `tools/release/export-dist.ts` 只有写盘路径，没有只读复核；CI 不验证这条声称。

期望结果：冷克隆一条命令可走通（含子模块）；页面证据落成机器可读 artefact 并被 release 裁决消费（缺失/过期/宿主不符即拒绝）；digest 复现有只读检查并进 CI。三者都不新增运行态依赖，不改 `vendor/dsh`，不把本地 `runtime/` 变成门禁输入。

## 当前情况

- `tools/dev/bootstrap.ts:34-50`：`BootstrapState` 只有 `nodeModules`/`packLib`/`vendorWeb`；步骤模型只能跑 `pnpm <script>`，无法表达 `git submodule update` 或 `pnpm --dir vendor/dsh install`。
- 顺序与 CI 相反：bootstrap 先 root install 再 `vendor:build`（其内部才装 vendor 依赖），CI 明确要求 vendored install 在前、root install 收尾（`BUG-715`），否则测试树出现两份 React。
- `probes/e2e/dsh-page.ts` 的 summary 无 `version`、无宿主基线；`tools/release/handoff.ts` 的 verdict 只覆盖 tarball 四元组。
- `checks/gates/release.ts` 在 `pnpm verify` 中运行且必须对干净克隆成立，因此**不能**把"本地 runtime 里的页面证据"放进这条门禁。

## 未决问题

none

## 下一步

1. 立卡转 `待落地`，`pnpm openspec:new handoff-cold-start-evidence --issue 2026-12-12-handoff-cold-start-evidence --domain platform --no-spec`。
2. 先写窄面测试（bootstrap 计划、page-evidence 判定、export-dist check 判定），再改实现。
3. 全套门禁（`verify`/`verify:fast`/`test:checks`/`test:docs`/`lint`/`typecheck`/`openspec:check`/`test:census`）跑绿；跑一次真实页面探针与 `export-dist --check` 取得 O 证据。
4. 独立子代理复核后归档。

## 方案与取舍

- **先查禁区/挂起条件**：`pnpm openspec:rejected --domain platform` 与 `openspec/triggers.md`。命中但都不冲突：`R-001`（`vendor/dsh` 严格只读——本卡只让 bootstrap **初始化**子模块，不编辑其内容）、`R-002`/`R-003`（单包、零运行态依赖——新增的只有仓内检查脚本）、`T-019`/`T-024`（Windows/registry 未动）。
- **方案 A（采纳）**：把"冷启动计划"变成可测的纯函数（`selectBootstrapSteps` 接受 `submodule` 与 vendor 依赖状态），bootstrap 负责执行；页面证据落 `runtime/reports/e2e/page-evidence.json`，由 `checks/release/page-evidence.ts` 判定（缺失/失败/过期/宿主基线不符），`pnpm handoff` 与 `pnpm release:preflight` 消费；`export-dist -- --check` 只打包到临时目录并与 tag 记录比对，不写 `_dist/` 与 tracked manifest。
- **方案 B（放弃）**：把这些都放进 `GATE_LIST`。会让 `pnpm verify` 依赖本地 `runtime/` 或需要每轮打包；干净克隆必红，且每新增门禁还要维护 `gate-red-proofs.json`。证据新鲜度属于 release act 的裁决，不是每提交的 L0 门禁。
- **方案 C（放弃）**：让 README 状态块引用本地证据时间戳。生成块会随本地文件漂移，干净克隆与 CI 不可复现；改为 README/ evaluation 指向"生成命令 + 消费点"，状态块继续只由版本/tag 生成。
- 不做：不改 `vendor/dsh`；不动 `packages/bizsim-pack` 运行态代码；不新增 `GATE_LIST` 门禁；不引入第三方依赖。

## 验收标准

- **AC1**：`selectBootstrapSteps` 在 `submodule: false` 时把 `git submodule update --init --recursive` 作为第一步，并在 vendor 依赖缺失时先于 root install 安装 vendored 依赖；`pnpm bootstrap --check` 在缺子模块的树上打印具名步骤。坐标：`tests/checks/dev/bootstrap.test.ts`。
- **AC2**：页面证据必须是 `version: 1`、`mode: dsh-page`、`ok: true`、所有 checks 为真、`finishedAt` 在有效期内、宿主基线等于 `vendor/MANIFEST.json` 的 tag；缺失/失败/过期/基线不符各自产生具名错误。坐标：`tests/checks/release/page-evidence.test.ts` + `pnpm release:page-evidence`。
- **AC3**：`pnpm handoff` 读取页面证据并把上述错误纳入 verdict（`ok=false` 时非零退出），成功时打印证据时间与宿主基线。坐标：`tests/checks/release/handoff.test.ts`。
- **AC4**：`pnpm export-dist -- --check` 只打包到临时目录，逐字段比对 tag 记录（name/version/tarball/bytes/sha256/baseline），不写 `_dist/` 或 `checks/release/artifact-manifest.json`；CI `keyless` 在 `build:pack` 后执行它。坐标：`tests/checks/release/export-dist.test.ts` + 工作流断言测试。
- **AC5**：`pnpm verify`/`verify:fast`/`test:checks`/`test:docs`/`lint`/`typecheck`/`openspec:check`/`test:census` 全绿；`docs-links`/`doc-maps`/`surface` 不因新文件变红。

## Change map

- change_count: 1
- changes: handoff-cold-start-evidence
- carried_by: none
- why_this_many: 三处缺口共享同一不变量（"交接物必须可被下一位 agent 无猜测地复跑"）与同一组消费者（bootstrap / release act / CI），拆开会产生三个互相引用的变更工厂，单件可完整评审与验证。
- not_split_because: bootstrap 的冷启动事实与 release 证据链在 handoff 上汇合；拆开后 `handoff` 的页面证据消费会横跨两件变更的评审边界。
- landing_order: 1) handoff-cold-start-evidence

## 落地关联

- change: `handoff-cold-start-evidence` (archived 2026-12-12)
