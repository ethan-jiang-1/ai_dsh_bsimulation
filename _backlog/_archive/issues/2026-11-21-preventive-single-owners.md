---
status: 已结
opened: 2026-11-21
type: Task
review: agent
reviewed: 2026-11-21
reviewer: subagent:f18bac7a-bd11-4ad3-9bf3-edd97a660389
review_note: AC1: packages/bizsim-pack/scripts/bsim/args.mjs + cli.mjs declarative flag schemas, tests/cli/commands-errors.e2e.mjs, M15 (archived cli-declarative-boundaries). AC2: packages/bizsim-pack/src/lib/pack-id.mjs shippedFiles shared with checks/terms.mjs, tests/lib/case/pack-id.spec.mjs + tests/lib/case/shipped-surface.e2e.mjs (pnpm pack --dry-run), M16. AC3: packages/bizsim-pack/src/lib/document.mjs combined scan, tests/lib/gates/grammar-combinatorial.spec.mjs + tests/contracts/carrier-consistency.spec.mjs, M17. AC4: checks/gates/document-only.mjs scans src/cockpit (ALLOW {}), projection.mjs/process.mjs shared grammar + md.mjs validationVerdict, pendingHitl from ledger.mjs, tests/lib/cockpit/cockpit-process.spec.mjs (human_review_required intact), M19. AC5: routes.mjs finalRoute assertContainedPath, tests/lib/cockpit/cockpit.e2e.mjs (symlinked deliverables parent refused code symlink-final), M18. AC6: src/client/async-guard.mjs shared by store.mjs/settings.mjs, tests/contracts/cockpit-async-interleaving.spec.mjs, M20. AC7: checks/mutants/run.mjs M15..M20, node checks/mutants/run.mjs 20/20 killed. AC8: pnpm verify 21 gates + pnpm test 1548 + pnpm test:coverage + pnpm openspec:check, _backlog/methods/bug-fix.md + docs/testing.md exploratory-exit, subagent:03a855de (2/3) + subagent:f18bac7a (3/3).
---

# Issue: 确定性源头预防与跨消费者单一拥有者契约

> 来源研究：[2026-11-21-preventive-quality](../../research/2026-11-21-preventive-quality/README.md)（[复发链审计](../../research/2026-11-21-preventive-quality/2026-11-21-bsim-recurrence-audit.md) + [预防蓝图](../../research/2026-11-21-preventive-quality/2026-11-21-prevention-blueprint.md)）；关联后续卡：[2026-11-21-keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md)（本卡优先落地）。

## 问题与期望结果

`2026-11-16..19` 在已有治理棘轮、产物文法（`CHARTER.md` §12）和 `prove-red` 之后，仍连续出现 100 张探索缺陷卡（`BUG-084..183`）。对 HEAD `50a8749` 的源码审阅与只读内存探针证明，反复补洞的根源不是“测试条数不够”，而是四处可指认的**事实副本与每入口手工义务**：

1. **CLI 参数与路径边界分散（链 R1）**：`packages/bizsim-pack/scripts/bsim/args.mjs` 维护全局 `BOOLEAN_FLAGS` 与各命令 `allowFlags` 分离；14 个命令仍在直接读取未校验的 `flags.*`（实测 `--events` 缺失吃掉位置参数，无值 `--port`/`--out`/`--to`/`--workspace`/`--tail` 在多条命令中退化为 `1`/`"true"` 或静默回退）。
2. **模型载体、文法边界与打包表面脱节（链 R2/R5/R6/R7）**：`packages/bizsim-pack/src/lib/pack-id.mjs` 与 `checks/terms.mjs` 复制了两份已经分叉的 `shippedFiles`；`presets/` / `scaffold/` 与 `state.mjs` / `src/lib/gates/` 靠事后正则抽查；`packages/bizsim-pack/src/lib/document.mjs` 在注释内围栏与行内代码 `` `<!--` `` 上仍有文法交互漏洞；`checks/mutants/run.mjs` 冻结在 2026-11-14 的 14 条，缺少消费者接线负控。
3. **Cockpit 整体绕开 `src/lib/` 既有拥有者（链 R2/R3/R4）**：`checks/gates/document-only.mjs` 仅扫描 `packages/bizsim-pack/src/lib`，放过了 `packages/bizsim-pack/src/cockpit/` 中的 11 处原始 `.split('|')`/正则/直接写入；`validation_verdict` 存在三套实现（`process.mjs` 截断 `human_review_required`）；`projection.mjs` 的 `pendingHitl` 与 `ledger.mjs` 的 `DECISION_PHASES` 发生阶段漂移（`framed`/`candidates` vs `basis`/`reviewed`）；`routes.mjs` 的 `finalRoute` 只查叶子 `lstatSync` 而未调 `assertContainedPath`；客户端 `src/client/store.mjs`（`useProcess`）与 `src/client/settings.mjs`（`resetSettings`）未共用最新胜出/代际异步控制器。

**期望结果**：按“先删事实副本、把正确性放回所有调用者必经操作、再用随成员自动扩张的动态契约矩阵 + 消费者接线 mutant 锁死”的原则，将上述全部确定性复发链收敛为单一拥有者，并给探索测试建立明确退出闭环（不新建门禁层、不新建总账、不靠纯散文准入清单替代代码所有权）。

## 当前情况

- 已完成一手调研与 HEAD `50a8749` 只读探针复算，见 [2026-11-21-bsim-recurrence-audit.md](../../research/2026-11-21-preventive-quality/2026-11-21-bsim-recurrence-audit.md)。
- 尚未创建任何 OpenSpec change，尚未修改产品代码、测试或文档。
- 活跃探索卡 [2026-11-17-exploratory-tree-move.md](../../issues/2026-11-17-exploratory-tree-move.md) 已滚动至 1860 行，待本卡启动落地时同步明确其收口/退出边界。

## 未决问题

以下三项兼容/行为收紧在进入对应 change 的 `proposal.md` 实施前需保持明示（不悄悄混称纯重构）：

1. **无值 flag 统一报错（Change 1/3）**：`start`/`export`/`archive`/`doctor`/`lifecycle`/`ledger` 等命令对无值 `--port`/`--out`/`--to`/`--workspace`/`--tail`/`--profile` 统一按 usage error 拒绝，不再隐式转为 `1`/`"true"` 或静默回退；`trace --events` 正式声明为布尔 flag。
2. **`pendingHitl` 与状态写方对齐（Change 3/3）**：`cockpit/projection.mjs` 的 `pendingHitl` 改为读取 `ledger.mjs` 权威阶段（`basis_authorize` 在 `basis`，`candidate_selection` 在 `reviewed`），同步更新 `openspec/specs/cockpit/spec.md` 与固化了旧映射的 `tests/lib/cockpit/cockpit.e2e.mjs`。
3. **审查级别**：Change 2/3 触及 `seam: gate` / `pack-id` 打包面，Change 3/3 触及 `checks/gates/document-only.mjs`，按 `_backlog/AGENTS.md` 归档前须走 `review: user` 或独立只读子代理 `reviewer: subagent:<id>`，不得作者自审。

## 下一步

1. 用户确认本卡范围、3 个 change 的落地顺序与上述兼容取舍；
2. 按 `1/3 → 2/3 → 3/3` 次序逐个调用 `pnpm openspec:new <change> --issue 2026-11-21-preventive-single-owners --count 3 --this-change <n>/3` 开单、实施、验证、独立审查并归档；
3. 本卡全部 3 个 change 归档关闭后，再转入 [2026-11-21-keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md) 的可行性尖峰实验。

## 方案与取舍

采用**单一 Issue + 3 个按 OpenSpec 能力边界切分的有界 Change**（满足 `checks/gates/openspec.mjs` 单 change 最多 2 个 capability、最多 4 条 delta requirement 的门禁硬约束，也满足 [issues-to-openspec.md](../../methods/issues-to-openspec.md) 的 `N ≤ 3` 原则）：

1. **`cli-declarative-boundaries`（1/3，能力：`deployment` + `run-protocol`）**：
   - 将 `packages/bizsim-pack/scripts/bsim/args.mjs` 升级为声明式命令参数规格（显式声明 `boolean` / `string` / `integer` 与路径角色 `workspace` / `runDir` / `outFile`），删除全局手维护 `BOOLEAN_FLAGS` 与 14 个命令中的零散强转。
   - 新增从 `cli.mjs` 注册表自动枚举全部命令与 flag 的动态边界矩阵测试（覆盖无值 flag、布尔后接位置参数、未知 flag、runDir 冒充 workspace、symlink 输出）及 CLI 接线 mutant。
2. **`carrier-grammar-surface-contracts`（2/3，能力：`run-gates` + `distribution`）**：
   - 抽取单一 `shippedFiles` 拥有者给 `packages/bizsim-pack/src/lib/pack-id.mjs` 与 `checks/terms.mjs` 共用，并与 `pnpm pack --dry-run` 建立三方差分矩阵（覆盖 dotfile、裸目录、`!` 排除、新增成员）。
   - 修复 `packages/bizsim-pack/src/lib/document.mjs` 注释内围栏与行内代码 `` `<!--` `` 交互，补充组合文法性质测试（fence × comment × inline code × heading × escaped pipe）。
   - 从机器权威表（`PHASES`、`TRANSITIONS`、`GATES`、`FINAL_SECTIONS`、`scaffold/templates/run/`）自动派生 `presets/` / `scaffold/` 的阶段可达性、必填节与模板存在性契约，替代零散事后正则。
   - 在 `checks/mutants/run.mjs` 补充上述接线与文法 mutant，并在 `_backlog/methods/bug-fix.md` / `docs/testing.md` 补录极简的“删了哪份副本/义务”自检与探索退出边界（不新增门禁或台账）。
3. **`cockpit-single-owner`（3/3，能力：`cockpit`）**：
   - 扩展 `checks/gates/document-only.mjs` 扫描 `packages/bizsim-pack/src/cockpit/`，删除 `projection.mjs` / `process.mjs` 的手写 `.split('|')`、原始 `validation_verdict` 正则与私有 `PHASES`/`PHASE_GATES`/`pendingHitl` 副本，改共享 `src/lib/` 解码与权威常量（**D 策略：共享解码事实，保留 cockpit 只读不抛错 vs gate fail-closed 各自失败政策**）。
   - `packages/bizsim-pack/src/cockpit/routes.mjs`（`finalRoute`）改用 `assertContainedPath(run, 'deliverables/FINAL.md', { rejectSymlinks: true })`，封堵父目录 symlink 绕过。
   - `packages/bizsim-pack/src/client/` 抽出单一最新胜出/代际异步资源控制器，统一 `useProjection`、`useProcess`、`useCases` 与 `settings.mjs`（含 `resetSettings` generation 守卫），配套受控 Promise 交错并发套件与 `cockpit` 接线 mutant。

**明确不做**：不新建第 22 个仓库门禁或缺陷/守卫总账；不引入第三方 CLI/Schema/前端状态库；不把 Markdown 产物改成 JSON 双写；不包含 `dsh-llm-replay`（归 [2026-11-21-keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md)）。

## 验收标准

- **AC1（CLI 声明式单一拥有者）**：`packages/bizsim-pack/scripts/bsim/args.mjs` 取消全局手维护 `BOOLEAN_FLAGS`，全部 `cli.mjs` 注册命令声明 flag 类型与路径角色；动态枚举矩阵对全部命令的“无值 flag / 布尔后接位置参数 / 未知 flag / 错位路径角色”全部按预期拒绝，合法基例全绿。
- **AC2（`shippedFiles` 三消费面一致）**：`pack-id.mjs` 与 `checks/terms.mjs` 共用同一 `shippedFiles` 实现，无第二份 `globToRegExp`/`walkPack`；动态矩阵覆盖 dotfile、裸目录、`!` 排除与新增成员，并与 `pnpm pack --dry-run` 对照一致。
- **AC3（文法组合与模型载体派生契约）**：`document.mjs` 正确处理注释内围栏与行内代码 `` `<!--` ``，通过组合文法性质测试；跨载体合约测试从机器权威表自动证明每个非终态阶段在 `presets/` skills 中可达、每项 gate 必填节与引用模板在 shipped 载体中有对应声明。
- **AC4（Cockpit 纳入 `document-only` 与单一事实源）**：`checks/gates/document-only.mjs` 覆盖 `packages/bizsim-pack/src/cockpit/` 且 `pnpm verify` 通过；`projection.mjs` 与 `process.mjs` 删除所有手写表格/verdict 扫描与私有 `PHASES`/`PHASE_GATES`/`pendingHitl` 副本，`human_review_required` 不再被截断，`pendingHitl` 与 `ledger.mjs` 阶段一致且只读不抛错。
- **AC5（`/bizsim/final` 父目录 symlink 包含）**：`routes.mjs` 的 `finalRoute` 调用 `assertContainedPath(..., { rejectSymlinks: true })`；叶子 symlink 与父目录 `deliverables` symlink 均被拒绝且不泄露外部内容。
- **AC6（客户端异步控制器与可控并发）**：`useProjection`、`useProcess`、`useCases`、`settings.mjs` 共用统一序号/代际控制器；受控 Promise 交错套件验证“旧响应晚到不覆盖新值”“`reset` 后在途响应不污染状态”“刷新失败保留上次有效值”在四个消费面全部通过。
- **AC7（消费者接线负控有效）**：`checks/mutants/run.mjs` 新增覆盖 CLI 解析、shared `shippedFiles`、cockpit 产物读取、`finalRoute` 包含与客户端序号守卫的接线 mutant，`pnpm test:mutants` 全部 `KILLED`。
- **AC8（全量门禁与探索退出闭环）**：每个 change 落地时均通过 `pnpm verify`、`pnpm test`、`pnpm openspec:check` 与独立审查（`gate`/`protocol`/`state` 触面走独立 `subagent:<id>` 或 `user`）；方法入口补录“删了哪份副本/义务”与探索退出原则，不新增常驻台账。

## Change map

- change_count: 3
- changes: `cli-declarative-boundaries`, `carrier-grammar-surface-contracts`, `cockpit-single-owner`
- why_this_many: 按 OpenSpec 能力边界与单 change 门禁上限（`checks/gates/openspec.mjs` 限制每 change 最多 2 个 capability、4 条 delta requirement）切分为 3 个独立可落地、可审查的垂直切片：1) `deployment`+`run-protocol`（CLI 声明式边界）；2) `run-gates`+`distribution`（文法/载体/`shippedFiles`）；3) `cockpit`（host 路由/投影/客户端异步控制器）。
- not_split_because: 同一能力内不按文件、函数或测试类型再切分；例如 `cockpit` 的路由、投影、过程文档与客户端异步控制器同属一个 `cockpit` 能力且共用同一套只读契约，合在 1 个 change 内一次审完。
- landing_order: `cli-declarative-boundaries` (1/3) → `carrier-grammar-surface-contracts` (2/3) → `cockpit-single-owner` (3/3)

## 落地关联

- change: `cli-declarative-boundaries` (archived 2026-11-21)
- change: `carrier-grammar-surface-contracts` (archived 2026-11-21)
- change: `cockpit-single-owner` (archived 2026-11-21)
