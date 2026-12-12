# Design

## Context

- Checked rejected: `R-001`（`vendor/dsh` 严格只读：本变更只让 bootstrap **初始化**子模块，从不编辑其内容）、`R-002`/`R-003`（单包、零运行态依赖：新增的只有仓内检查脚本，无第三方依赖）、`R-012`（tagged 版本不重切、`engines.dsh` 有上限：`--check` 只读比对，不重切）、`R-059`（不写 `~/.dsh`、不绑 3308：探针继续用随机端口与隔离 home）。
- 相关挂起项：`T-023`（L4 人走查）不在本变更范围内；`T-024`（registry 发布）不动。页面证据是 L1 的 controlled observation，不能被本变更升格为 L4。
- 触及面：deterministic software plane（bootstrap / release act / CI）与 model-visible agent plane 无关。

## Goals / Non-Goals

**Goals**

1. 冷克隆的第一条命令是真的：子模块缺失可被探测并修复，安装顺序与 CI 一致。
2. 真实页面证据成为可判定的物：schema 版本、宿主基线、时间戳、逐项断言；缺失/失败/过期/宿主不符都有具名错误。
3. release act（`handoff`/`preflight`）消费该证据；CI 产出并校验它。
4. tarball digest 可在干净树上只读复核，并进 CI。
5. 不新增 `GATE_LIST` 门禁，不让 `pnpm verify` 依赖本地 `runtime/`。

**Non-Goals**

- 不收集 L4 人走查，不改变 `T-023` 状态。
- 不改产品运行态代码、preset、skill、scaffold。
- 不做 registry 发布、market index 或 Windows 阻塞化。
- 不把页面证据做成"每次提交都跑"的门禁（需要 Chrome + 真宿主，成本与本机可用性都不允许）。

## Decisions

**D1 · bootstrap 是可测的纯计划 + 执行器。** `selectBootstrapSteps` 接受 `{ submodule, vendorDeps, nodeModules, packLib, vendorWeb }`，按 submodule → vendored install → root install → pack build → vendor build → `verify:fast` 排序。步骤携带完整 argv（`git submodule update --init --recursive`、`pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`、`pnpm install ...`、`pnpm build:pack`、`pnpm vendor:build`、`pnpm verify:fast`），执行器按 argv[0] 选择可执行文件。理由：顺序是 CI 已经证明的（`BUG-715`），bootstrap 只是把它写进同一条命令；纯函数让"冷克隆计划"有确定性测试，而不是再靠 fake-dsh 合成树。

**D2 · 证据是一份带版本的 JSON，判定是一个纯函数。** `checks/release/page-evidence.ts` 定义 `PAGE_EVIDENCE_VERSION = 1`、canonical 路径 `runtime/reports/e2e/page-evidence.json`、默认有效期 14 天。`pageEvidenceProblems(record, { baseline, now, maxAgeDays })` 检查：对象形状、`version`、`mode === 'dsh-page'`、`ok === true`、`checks` 全部为真且非空、`finishedAt` 可解析且不在未来、年龄（毫秒比较）、`host.baseline` 等于 `vendor/MANIFEST.json` 的 tag、`host.version` 是探针实际观察到的 CLI 版本并与 tag 归一化后相等。探针写同一份 schema；消费点只调用该函数，不复制字段名或阈值。

**D3 · 证据由 release act 消费，不由 `GATE_LIST` 消费。** `pnpm handoff` 与 `pnpm release:preflight` 读取证据并拒绝缺失/过期；`pnpm verify` 继续对干净克隆成立。理由：证据来自本地 `runtime/`，放进每提交门禁会让干净克隆必红或被迫用 `.skip` 弱化；release act 才是"声称可交付"的时点，且 `handoff` 已经承担 tarball 四元组裁决。CI 的 `dsh-page` job 产出并上传证据，`keyless` 不读它。

**D4 · `export-dist --check` 复用写盘路径的同一套计算，只去掉落盘。** 它执行 `build:pack`（只写 gitignored `lib/`）→ `pnpm pack --pack-destination <tmp>` → `artifactManifestFor` → 与 `git show <version>:checks/release/artifact-manifest.json` 及工作树 manifest 逐字段比对（复用 `taggedArtifactProblems`）。它不改 `_dist/`、不改 tracked manifest、不重切 tag。理由：与真实导出共享 `artifactManifestFor`/`taggedArtifactProblems`，不会出现"检查用的算法"和"导出用的算法"两套。

**D5 · 基线是钉定事实，观察值是探针实测，两者必须对得上。** `host.baseline` 取 `vendor/MANIFEST.json` 的 tag（`engines.dsh`、artifact manifest 已经引用它），`host.version` 记录探针实际运行的 `dsh --version`。判定要求归一化后相等（去掉外层 `dsh ` 前缀与 `v`），因此：复制 tag 不会让一次跑在别的宿主上的探针变成证据；`vendor/MANIFEST.json` 缺失时 release act 直接拒绝（fail closed），而不是跳过比较。

## Alternatives

- **README 状态块写证据时间戳**：生成块会随本地 `runtime/` 漂移，干净克隆与 CI 不可复现，且 `release-status` 测试会变成"本机有没有跑过探针"的函数。放弃。
- **把页面证据放进 `GATE_LIST`**：需要每个提交都有 Chrome 与真宿主，干净克隆/CI 必红；若用 skip 兜底则回到"从未见过红"的装饰门禁。放弃。
- **`export-dist --check` 只比对现有 `_dist` 文件**：无法证明干净树能复现，且 tarball 被 gitignore，干净克隆没有它。放弃。
- **保留 bootstrap 的 root-first 顺序，只补子模块**：装上子模块后仍会在测试树里制造两份 React（`BUG-715` 已记录）。放弃。
- Promote to openspec/rejected/: no (工具/证据接线，不改变产品契约，也不新增被拒绝的产品路线)

## Risks / Trade-offs

- **CI 变慢**：`keyless` 多一次 `pnpm pack`（约几秒），`dsh-page` 多一次 JSON 校验（毫秒级）。可接受。
- **过期阈值误伤发布**：14 天比一次发布周期短；若发布窗口更久，证据必须重跑——这正是"不能拿旧证据交付"的意图。阈值集中在 `page-evidence.ts`，调整是一处改动。
- **旧本地证据失效**：旧的 `dsh-page-report.json` 没有 `version`/`host`，会被判失败并提示重跑探针。属预期迁移，不写兼容层（避免两套形状）。
- **bootstrap 顺序改变**：只在 `vendor/dsh/node_modules` 缺失时插入 vendored install，暖树路径不变；`vendor:build` 内部的自动安装变成 no-op。
- **handoff 变严**：没有页面证据的源码树会被拒绝交接。这是 release gate 的本意；错误信息给出 `pnpm test:page:dsh` 生成命令。

## Migration Plan

- none：`_dist/`、`checks/release/artifact-manifest.json` 与已发布 tag 均不动；旧 `dsh-page-report.json` 不是 tracked 文件，重跑探针即迁移。

## Open Questions

<!-- 无 -->
