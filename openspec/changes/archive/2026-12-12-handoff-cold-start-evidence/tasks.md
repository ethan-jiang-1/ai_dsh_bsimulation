# Tasks

## 1. 冷启动 bootstrap

- [x] 1.1 `tests/checks/dev/bootstrap.test.ts`：先写五类计划断言（缺子模块 / 缺 vendor 依赖 / 暖树 / 单缺 pack / 单缺 vendor Web），对现有 `selectBootstrapSteps` 跑红
- [x] 1.2 `tools/dev/bootstrap.ts`：`BootstrapState` 增加 `submodule`/`vendorDeps`，步骤改完整 argv，按 submodule → vendored install → root install → pack build → vendor build → `verify:fast` 排序；执行器按 argv[0] 选程序
- [x] 1.3 `docs/engineering/dev-environment.md` + `AGENTS.md` Commands：写明 bootstrap 覆盖子模块与顺序；`README.md` 的 fresh-clone 句子对齐

## 2. 页面证据落物

- [x] 2.1 `tests/checks/release/page-evidence.test.ts`：先写缺失 / ok=false / 单项 check 失败 / 过期 / 未来时间 / 宿主基线不符 / 合法七类判定，跑红
- [x] 2.2 `checks/release/page-evidence.ts`：版本常量、canonical 路径、`pageEvidenceProblems`、只读 CLI（`--check [--evidence] [--max-age-days]`）
- [x] 2.3 `probes/e2e/dsh-page.ts`：summary 增加 `version`/`host`，写 canonical evidence；`docs` 指向生成命令
- [x] 2.4 `checks/release/handoff.ts` + `tools/release/handoff.ts`：verdict 消费证据（`pageEvidence` 输入、`evidence` fact、错误并入），`handoff.test.ts` 先红后绿
- [x] 2.5 `checks/release/preflight.ts`：增加 `page-evidence` 步骤；`docs/distribution/release.md` 更新 handoff 五事实与生成命令
- [x] 2.6 `checks/README.md` 登记新 verdict 模块；`docs/engineering/evaluation.md` 的 L1 证据落物与消费点

## 3. digest 复现

- [x] 3.1 `tests/checks/release/export-dist.test.ts`：先写 `--check` 判定（对齐 / sha 不符 / 字段不符 / 不写盘）的纯函数或 CLI 契约断言
- [x] 3.2 `tools/release/export-dist.ts`：`--check` 只打包到临时目录并与 tag 记录 + 工作树记录比对，不写 `_dist/`/tracked manifest
- [x] 3.3 `package.json` + `.github/workflows/release-canary.yml`：`release:page-evidence` 脚本；`keyless` 加 `export-dist -- --check`，`dsh-page` 加证据校验与上传；`canary-job-prerequisites.test.ts` 对齐

## 4. 收口

- [x] 4.1 `pnpm test:census` 登记新 suite；`README.md` 交接/复现句子对齐
- [x] 4.2 跑 `pnpm verify:fast`、`pnpm test:checks`、`pnpm test:docs`、`pnpm lint`、`pnpm typecheck`、`pnpm openspec:check`
- [x] 4.3 跑 `pnpm verify`（含 pack-install）、`pnpm export-dist -- --check`、真实 `pnpm test:page:dsh` + `pnpm release:page-evidence`
- [x] 4.4 独立子代理复核 + 归档（`pnpm openspec:archive ... --review agent --reviewer subagent:<id>`）

## 5. Sighting

- [x] 5.1 Real entry: 下一位 agent 在干净克隆跑 `pnpm bootstrap --check` 看到子模块步骤；在源码树跑 `pnpm test:page:dsh && pnpm handoff` 看到证据行
- [x] 5.2 Falsifier: 删掉 `readBootstrapState` 的子模块探测 → `bootstrap.test.ts` 红；短路 `pageEvidenceProblems` 的 `ok` 分支 → `page-evidence.test.ts` 红；把 `--check` 改成写 `_dist/` → `export-dist.test.ts` 红

## Delivery Record

- 外部行为: `pnpm bootstrap --check` 在缺子模块的树上首行是 `git submodule update --init --recursive`，且 vendored 依赖安装排在 root install 之前；`pnpm test:page:dsh` 写出 `runtime/reports/e2e/page-evidence.json`（version/mode/宿主基线/实测宿主版本/逐项 checks/时间戳），`pnpm release:page-evidence` 与 `pnpm handoff` 对缺失、失败、过期、基线不符分别拒绝；`pnpm export-dist -- --check` 在临时目录复现 tarball 并与 tag 记录逐字段比对，不写 `_dist/` 与 tracked manifest。
- 影响面: `tools/dev/bootstrap.ts`、`tests/checks/dev/bootstrap.test.ts`、`checks/release/page-evidence.ts`、`tests/checks/release/page-evidence.test.ts`、`checks/release/handoff.ts`、`tests/checks/release/handoff.test.ts`、`tools/release/handoff.ts`、`checks/release/preflight.ts`、`tools/release/export-dist.ts`、`checks/release/tag-artifact.ts`、`tests/checks/release/export-dist.test.ts`、`tests/checks/release/canary-job-prerequisites.test.ts`、`probes/e2e/dsh-page.ts`、`package.json`、`.github/workflows/release-canary.yml`、`checks/test/suite-census.json`、`checks/README.md`、`tests/checks/README.md`、`tools/dev/README.md`、`docs/distribution/release.md`、`docs/engineering/evaluation.md`、`docs/engineering/dev-environment.md`、`README.md`、`AGENTS.md`
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 失败类: 冷启动顺序 / 证据新鲜度 / 分发复现 / 文档指针
- 选层理由: 计划与判定都是纯函数，`checks` lane 的窄面测试能直接看见；比它更低的一层（无测试）对「顺序被改回」「阈值被短路」「--check 偷偷写盘」完全盲
- 台阶: n/a（非 pack 产品路径）
- 实际跑了什么: `pnpm test`（294 files / 2742 cases PASS；首轮在并行负载下 1 例证据回放超时，单独复跑与安静复跑均绿）；`pnpm test:checks`（96 files / 776 cases PASS）；`pnpm test:docs`（138 PASS）；`pnpm verify`（31 gates PASS，含 pack-artifact/pack-install，2026-12-12T14:53:19Z）；`pnpm verify:fast`（PASS）；`pnpm openspec:check`（PASS）；`pnpm test:census`；`pnpm exec tsc --noEmit -p tsconfig.scripts.json`；`pnpm test:client:whole`（43 PASS）；`pnpm export-dist -- --check`（PASS，sha256 `b079d4e1…` = tag 记录）；`pnpm test:page:dsh`（PASS，12 checks，写出 page-evidence 含 observed host version）；`pnpm release:page-evidence`（PASS）；`pnpm handoff`（缺证据时 exit 1 并点名文件与命令；采集后 READY，打印 evidence 行）；`pnpm dup`（0 新增克隆）
- 证据坐标: `runtime/reports/verify/2026-12-12T14-53-19-630Z.json`；`runtime/reports/test/junit.xml`（2742 pass）；`runtime/reports/test/docs.json`；`runtime/reports/e2e/page-evidence.json`（2026-12-12T14:35:45.435Z，baseline `dsh-v0.2.2-rc.5`，observed `0.2.2-rc.5`）；`pnpm export-dist -- --check` 终端输出（PASS / tag sha 一致）
- 先红检查: bootstrap 计划测试在实现前 6/6 红（旧计划无 submodule/vendored 步骤、命令无 `pnpm` 前缀）；另做四次反向注入：短路 `page-evidence` 的 `ok` 分支 → 2 failed，重命名 `--check` 的 PASS 串 → 1 failed，短路 handoff 的证据判定 → 3 failed，读回后全绿；复核后补的 missing-pin / missing-version / 9.9.9 mismatch / normalization / CLI version / handoff `vendorTag: null` 守卫均以断言覆盖
- 未执行的检查: `pnpm test:coverage`（本机两次尝试都超出运行窗口，产品覆盖率门禁与本次改动面无关）；`pnpm test:mutants`（改动不含 `packages/bizsim-pack/**`，未重录 baseline）

## Deviation Register

- none: 无偏差。`pnpm dup` 的唯一克隆位于未改动的 `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`，属既有状态。
