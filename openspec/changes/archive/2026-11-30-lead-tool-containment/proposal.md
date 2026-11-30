# Proposal: lead-tool-containment

## Why

2026-11-30 的真实评估里，用户附上的 BP 是一张来源清单（`SRC-001` 指向工作区不存在的相对路径）。
Lead 没有停下来问路径，而是把宿主 home 翻了 76 秒：`grep -rl "海泰" ~/Documents ~/…`（22s）、
`cd ~ && find . -maxdepth 6 …`（54s），然后把工作区外 `~/ai_tool_bsimulation/` 的私有 BP 读进会话——
扫过用户与本案无关的其他业务文档。行为侧：`start` 技能第 1 步没有"材料缺失"分支，第一次提问的选项
没有请求自由文本（回答只回 `{"selected":[…]}`、不带路径），persona 的"禁扫目录树"只点名案件目录树。
检测侧：`trace-log.mjs` 的 `SOURCE_FISHING_RE` 把宿主 home 扫描完全放过（22s/54s 两条命令零 warn），
同一正则又把 `node_modules/dsh-bizsim-pack`（产品自带模板/技能，技能本来就要求读）误报为摸源码树
（该场 9 条 false positive 淹没 `probe:trajectory` 的账本）；诊断侧 `trajectory-diagnose.mjs`
复用同一正则，同病。源卡：`_backlog/bugs/BUG-326-lead-fishes-host-home-for-missing-bp.md`。

## 可观察断言

- 入口: 空 workspace 的 Lead 会话收到"清单式 BP"；`probe:trajectory` / `bsim` 诊断读取运行后的会话日志。
- 看到: 修复后 persona 明确"搜索/读取只在工作区、附件库与人类显式给出的路径内"，`start` 技能在材料缺失时列出缺项并向人要文件/路径（请求自由文本输入）而不扫文件系统；运行时观察与事后诊断都会给"宿主 home 树内、已知根之外"的搜索命令记 `host-home-fishing` smell，且读产品自带包内文件不再记 `source-tree-fishing`。
- 反例: 反向补丁（删技能分支与 persona 句、检测器谓词回退）→ `tests/lib/evidence/trajectory-diagnose.spec.mjs :: a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean` 红。

## What Changes

- `packages/bizsim-pack/presets/lead/preset.patch.yml`：启动路由行的禁令扩为"搜索/读取只在项目 workspace、附件库与人类显式给出的路径内；材料缺失时问人要路径，不扫宿主文件树"。
- `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`：第 1 步后新增材料缺失分支——清单引用的正文不在工作区/附件时，列出缺项，在 H0 卡请用户提供文件或显式路径（选项请求自由文本输入），不得搜索文件系统。
- `packages/bizsim-pack/src/host/trace-log.mjs`：新增导出谓词 `isSourceTreeFishing`（掩去 `node_modules/dsh-bizsim-pack` 再测 `SOURCE_FISHING_RE`）与 `isHomeFishingBash(command, {homeRoot, allowedRoots})`（含 find/grep/rg 且带 home 树内、已知根之外的绝对路径）；观察器按会话 cwd/run/包根/DSH_HOME 传入 allowedRoots，新 smell `host-home-fishing`。
- `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`：`detectSessionSmells` 改用共享谓词（同一规则不再有两份拷贝），会话对象捕获 `cwd` 作 allowedRoot，`diagnoseRun`/`diagnoseExportZip` 贯穿 homeRoot/allowedRoots。
- deltas：`agent/orchestration` ADDED（Lead 搜索/读取的边界 + 缺材料先问）；`run/evidence` MODIFIED（诊断的 smell 类命名：host-home 搜索入账、包内文件读取不入账）。
- 测试：`tests/lib/evidence/trajectory-diagnose.spec.mjs` 新用例（三条现场式命令入账 + 仅附件/工作区干净 + 包内读取不再误报）；`tests/lib/host/host-trace-log.spec.mjs` 运行时观察路径的对应用例；`tests/contracts/presets.spec.mjs` start 技能缺材料分支的结构断言；快照 sidecar/`assembled.json` 同步刷新。
- 明确不做：不禁人类显式给出的绝对路径读取；不动 `bsim` CLI 豁免；不尝试在工具层硬封 `bash`（沙箱属宿主）；不改 `run/gates`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: Lead 的搜索/读取被约束在工作区、附件库与人类显式路径内；`start` 技能缺材料先问人。
- `run/evidence`: 轨迹诊断的 smell 集合点名 host-home 搜索（入账）与包内自带文件读取（不入账）。

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/contracts/presets.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: 工作区内搜索、附件读取、人类显式路径、`bsim` CLI 全部照旧；既有 `source-tree-fishing` 用例对 `vendor/dsh` 与其他 `node_modules` 仍然成立；诊断报告新增一种 smell 类，消费方（probe CLI/`--strict`）向后兼容。
- Acceptance: 新用例先红后绿；`pnpm backlog:prove-red BUG-326-…` 红→绿；`pnpm verify` + `pnpm test` 绿。

## Decomposition

- source_issue: `BUG-326-lead-fishes-host-home-for-missing-bp`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — the Lead's tool calls stay inside the workspace, the attachment store, and human-given paths; the detector is that rule's should-have-been-red face
- not_split_because: 行为规则（persona/技能）与它的检测面（smell 类）是同一条契约的两半；拆开要么规则无红面、要么检测器盯一条不存在的规则
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/trace-log.mjs`（谓词的唯一 owner，诊断与观察共用）
- seam: skill
- bounded question: Lead 的 bash 搜索/读取边界由谁声明、由谁检测？
- adjacent contracts: `run/evidence` 的只读诊断契约（新 smell 类必须零写入）；`agent/orchestration` 的字节预算（lead patchBytes ≈5650/6200）；宿主沙箱策略（不越权替宿主封路径）。
- evidence seam: `tests/lib/evidence/trajectory-diagnose.spec.mjs`（录制回合的确定性回放）
- not in scope: 宿主工具沙箱强化、BUG-325 的提问路由、BUG-328 的语言边界。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/trace-log.mjs`
- discovery entry: BUG-326 卡 → fix change；空 workspace 的 Lead 会话 + `probe:trajectory`
- earliest capture layer: `pnpm test:spec` 的 trajectory-diagnose（spec 车道，录制事件流的 in-process 诊断）
