---
status: 已结
opened: 2026-11-23
type: Task
review: agent
reviewed: 2026-11-23
reviewer: subagent:f879ad2b-7458-4868-8b91-fce679865c4d
review_note: AC1: checks/gates/document-only.mjs + tests/checks/gates/document-only.test.mjs#L78-L215; AC2: packages/bizsim-pack/src/lib/write.mjs#L100-L107 + tests/lib/gates/artifact-gates.spec.mjs; AC3: packages/bizsim-pack/src/lib/case-ops.mjs + tests/cli/commands-errors.e2e.mjs; AC4: tests/helpers/adversarial.mjs + tests/cli/adversarial-matrix.e2e.mjs + BUG-226; AC5: tests/cli/adversarial-matrix.e2e.mjs + tests/lib/gates/adversarial-matrix.spec.mjs; AC6: checks/mutants/run.mjs#M21-M29 (29/29 KILLED); AC7: _backlog/methods/bug-fix.md#L394 + 21/21 verify gates + subagents 7a51a1ac,c28b139d,f879ad2b APPROVE
---

# Issue: 领域 AST Linter、案例 I/O 不可绕过边界与跨命令混沌矩阵

> 来源研究：[2026-11-23-preventive-coding-and-detection](../../research/2026-11-23-preventive-coding-and-detection/README.md)（[尸检与现状](../../research/2026-11-23-preventive-coding-and-detection/2026-11-23-post-single-owner-autopsy.md) + [预防编程实践](../../research/2026-11-23-preventive-coding-and-detection/coding-practices-prevention.md) + [非 E2E 找 Bug](../../research/2026-11-23-preventive-coding-and-detection/bug-finding-methods-beyond-e2e.md) + [自研领域 Linter](../../research/2026-11-23-preventive-coding-and-detection/custom-domain-linter.md)）；关联次发卡：[2026-11-23-result-types-strict-null-and-reachability](../../issues/2026-11-23-result-types-strict-null-and-reachability.md)（本卡优先落地验效）。

## 问题与期望结果

[2026-11-21-preventive-single-owners](./2026-11-21-preventive-single-owners.md) 落地后，在 `2026-11-21..23` 仍通过多轮 E2E 与代码扫查暴露了 **42 张真实缺陷（`BUG-184..225`，15 P1 + 27 P2）**。其中最集中的复发源是**案例/推演集 I/O 仍可绕过（16/42 张，8 P1）**与**兄弟操作各自手写导致不对称漏网（BUG-215..225）**：

1. **门禁是白名单+整文件豁免，默认放行漏网**：`checks/gates/document-only.mjs` 仅以正则扫描 `src/lib` 与 `src/cockpit`，`raw case read` 靠手写 5 项白名单、`raw file write` 整文件豁免 8 个存储文件；对 HEAD `2199c714` 的只读扫描证实现存未收口裸读/写：`src/lib/research.mjs`（6 处裸读）、`scripts/bsim/commands/calc.mjs`（2 处裸读）、`scripts/bsim/commands/rerun.mjs`（裸 `mkdirSync`/`renameSync`/`cpSync`）、`scripts/bsim/commands/runs.mjs`（裸写 `INDEX.md`）、`src/cockpit/new-case.mjs:129`（裸读 `state.json`）及 `scripts/bsim/commands/adopt.mjs`。同时 `write.mjs#appendContained` 尚未统一内置 `O_NOFOLLOW` 防 swap 窗口。
2. **兄弟操作各自拼装安全与身份逻辑**：`archive`/`restore`/`adopt`/`migrate-case`/`import` 与 `pack`/`export` 各自手写源/目标路径检查、回滚与身份剥离，导致“修了 `export` 忘 `pack`（BUG-215）、修了 `archive` 忘 `restore`（BUG-225）、修了 `migrate-case` 忘 `import`（BUG-221）”；破坏性 CLI 命令也缺声明式禁止环境默认回退的统一约束（BUG-207）。
3. **找虫仍过度依赖手工 E2E，缺自动枚举敌对输入矩阵**：203 个测试文件多为样本驱动，每次改一个入口才发现相邻命令未测 symlink/越界/损坏输入/环境回退；且测试树缺少硬编码 dev 端口（`3132`/`3080`）的静态守卫（BUG-189）与跨模块同名谓词重复检测（BUG-202）。

**期望结果**：在不新增第三方依赖、不新建第 22 个仓库门禁的前提下，形成**“上钳口（自研 TS-AST 领域 Linter，案例域 Default-Deny + 行级理由豁免）+ 中骨架（兄弟操作高阶骨架消除调用者义务）+ 下钳口（自动枚举全量命令/门禁/路由的混沌 FS 与敌对输入矩阵 + 接线 mutant）”**的闭环防线，在 commit 前毫秒至秒级自动拦截整类缺陷。

## 当前情况

- 已完成 `BUG-184..225` 42 卡 MECE 尸检与 HEAD `2199c714` 只读定标（明确全部 41 个含 `fs.*` 文件的三域划分：案例/推演集域 vs DSH Home/部署域 vs Pack 元数据域），见 [2026-11-23-post-single-owner-autopsy.md](../../research/2026-11-23-preventive-coding-and-detection/2026-11-23-post-single-owner-autopsy.md) 与 [custom-domain-linter.md](../../research/2026-11-23-preventive-coding-and-detection/custom-domain-linter.md)。
- 尚未创建任何 OpenSpec change，尚未修改产品代码、门禁、测试或文档。

## 未决问题

1. **审查级别**：Change 1/3 触及 `checks/gates/document-only.mjs`（`seam: gate`）与案例读/写内核，Change 2/3 触及 `run-protocol`/`deployment` 案例移动与破坏性 CLI 边界，按 `_backlog/AGENTS.md` 归档前均须走独立只读子代理 `reviewer: subagent:<id>` 或 `review: user`，不得作者自审。
2. **行级豁免边界**：`case-archive.mjs`/`case-export.mjs`/`case-adopt.mjs`/`init.mjs` 中确需底层 `fs` 操作（如原子 rename、tar 解包、目录创建）的行，优先下沉至统一操作骨架或 `write.mjs`/`read.mjs` 内核；确须保留在模块内的底层原语必须使用带理由的行级豁免注释 `// bizsim-lint-allow <rule>: <reason>`，不再保留整文件豁免。

## 下一步

1. 按 `1/3 → 2/3 → 3/3` 次序串行开单、实施、验证、独立审查并归档：
   `pnpm openspec:new <change> --issue 2026-11-23-domain-linter-and-chaos-matrix --count 3 --this-change <n>/3`
2. 全部 3 个 change 归档关闭本卡后，复盘实际拦截效果，再决定是否细化并推进次发卡 [2026-11-23-result-types-strict-null-and-reachability](../../issues/2026-11-23-result-types-strict-null-and-reachability.md)。

## 方案与取舍

采用**单一 Issue + 3 个按 OpenSpec 能力边界切分的有界 Change**（严格满足单 change 最多 2 个 capability、4 条 delta requirement 及 [issues-to-openspec.md](../../methods/issues-to-openspec.md) 的 `N ≤ 3` 约束）：

1. **`case-io-domain-linter`（1/3，能力：`run-gates` + `run-protocol`）**：
   - 升级 `checks/gates/document-only.mjs` 为基于已有 `typescript 6.0.3` AST 的**领域 Linter**（零新依赖，不新建门禁），支持行级理由豁免 `// bizsim-lint-allow <rule>: <reason>`（同时拒绝无理由豁免与过期僵尸豁免），移除 `STORAGE_CHANNEL_FILES` 整文件豁免与 5 文件 `raw case read` 手工白名单。
   - 落地 6 条高 ROI 静态规则：`no-raw-case-fs`（仅锁案例/推演集域，按三域清晰区分，不误伤 `setup`/`doctor`/`env`/`session-log` 等 DSH Home 部署域）、`no-md-structure-rederive`（真 AST 升级）、`no-exists-before-write-toctou`、`no-duplicate-exported-predicate`、`no-ambient-default-in-destructive-cli`、`no-hardcoded-dev-port-in-tests`；并在 `tests/checks/gates/` 为每条规则补齐正反红绿用例。
   - 收口当前 HEAD 已核实的案例域裸 `fs` 敞口：`src/lib/research.mjs`、`scripts/bsim/commands/calc.mjs`、`scripts/bsim/commands/rerun.mjs`、`scripts/bsim/commands/runs.mjs`（`index` 写 `INDEX.md`）、`src/cockpit/new-case.mjs:129`；将 `O_NOFOLLOW` + `fstatSync(fd).isFile()` 下沉至 `src/lib/write.mjs#appendContained` 供所有追加日志共享。
2. **`case-operation-skeletons`（2/3，能力：`run-protocol` + `deployment`）**：
   - 在 `src/lib/` 抽出三个共享高阶操作骨架，消除兄弟命令各自手写安全与身份检查的义务：
     - `withCaseMove`（统一 `archive`、`restore`、`adopt`、`migrate-case`、`import` 的源真实目录、目标父链真实目录、非空校验、失败回滚与无 symlink 审计）；
     - `withExternalCaseOutput`（统一 `pack`、`export` 的 `assertOutputOutsideCase`、父链真实化、`--force` 与原子暂存）；
     - `transferCaseIdentity`（统一 `import` 与 `migrate-case` 剥离外来 `session_id` 并写入 `migrated_from`）。
   - 在 `scripts/bsim/args.mjs` / 命令定义中为破坏性命令（`clean`、`uninstall`、`purge`、`archive`、`restore`）显式声明 `destructive: true`（禁止隐式环境回退），与 `no-ambient-default-in-destructive-cli` Linter 规则联动锁死。
   - 在 `_backlog/methods/bug-fix.md` 极简补录“触面触发式对抗盲审清单”（FS 四面/吞错/CLI 默认/状态可达/遗留现场五项触发核对，不新建台账或门禁）。
3. **`adversarial-fs-matrix`（3/3，`skip_specs: true` / `--no-spec`，纯测试与接线负控变更）**：
   - 构建一套共享的**敌对世界夹具库**（7 类 symlink 位置、案外 canary 文件、越界目标、截断/`null`/非对象 JSON、同名目录替代文件、破坏性命令缺失/多余参数 + 预设 `DSH_HOME`/`BSIM_WORKSPACE` 环境）。
   - 落地两个自动枚举测试套件（随 `COMMANDS`/`GATES`/Cockpit 路由新增成员自动扩张，无需手工登记）：
     - 全量 CLI 命令混沌矩阵（断言案外 canary 字节哈希完好、破坏性命令绝不触碰环境默认 home、失败不留半残目录）；
     - 全量门禁 + Cockpit 只读路由 + 兄弟操作对称差分矩阵（验证同一批好/坏/symlink 语料下各消费者与兄弟命令判定一致、不抛未捕获异常）。
   - 在 `checks/mutants/run.mjs` 补充覆盖领域 Linter 接线、操作骨架（`withCaseMove`/`withExternalCaseOutput`/`appendContained` `O_NOFOLLOW`）与混沌矩阵的负控 mutant，验证全部 `KILLED`。
   - **严格边界**：本 change 不触碰 `packages/bizsim-pack/src/`（遵守 `CHARTER.md §7` 对 `skip_specs: true` 的硬禁令）；若混沌矩阵在执行中捕获到新的运行时逃逸缺陷，按 `_backlog/methods/bug-fix.md` 另开独立 `BUG-*` 卡走先红后绿闭环，绝不夹带进本 change。

**明确不做**：不引入 ESLint/Biome/Zod/第三方 CLI 框架；不迁移 `.mjs` 到 `.ts`；不把 DSH Home/部署域（`setup`/`doctor`/`env`/`session-log`）强塞进 `caseFiles`；不新建第 22 个仓库门禁；不包含 `ReadResult`/34 处宽 `catch`/`strictNullChecks` 棘轮/文法 Fuzz（分别归次发卡与第三波储备）。

## 验收标准

- **AC1（TS-AST 领域 Linter 与行级豁免）**：`checks/gates/document-only.mjs` 升级为基于已有 `typescript` AST 的领域 Linter，移除 `STORAGE_CHANNEL_FILES` 整文件豁免与 5 文件 `raw case read` 手工白名单，支持 `// bizsim-lint-allow <rule>: <reason>` 并拒绝无理由及过期豁免；6 条定制规则均有 `tests/checks/gates/` 正反红绿单测且 `pnpm verify` 全绿。
- **AC2（案例域现存裸 `fs` 收口与 `O_NOFOLLOW` 下沉）**：`research.mjs`、`calc.mjs`、`rerun.mjs`、`runs.mjs`、`new-case.mjs` 全部通过 `caseFiles`/`writeAtomic`/`assertRealPath` 读写且通过 `no-raw-case-fs`；`write.mjs#appendContained` 使用 `O_NOFOLLOW` + `fstatSync(fd).isFile()` 消除追加 swap 窗口；DSH Home/部署域边界清晰不误伤。
- **AC3（兄弟操作高阶骨架落地）**：`archive`/`restore`/`adopt`/`migrate-case`/`import` 共用 `withCaseMove`；`pack`/`export` 共用 `withExternalCaseOutput`；`import`/`migrate-case` 共用 `transferCaseIdentity`；破坏性命令显式声明 `destructive: true` 且通过 `no-ambient-default-in-destructive-cli`。
- **AC4（自动枚举全量命令混沌 FS 与敌对输入矩阵）**：套件从 `cli.mjs` `COMMANDS` 自动枚举全部注册命令，施加 symlink/越界/损坏输入/参数歧义 + 环境默认 canary 矩阵，验证案外与 `$DSH_HOME` canary 零污染、非法目标零副作用，且新增命令自动纳入测试。
- **AC5（兄弟操作对称差分与全门禁/Cockpit 敌对矩阵）**：同一批 symlink/损坏/越界语料自动喂给所有门禁、Cockpit 路由及兄弟命令，断言兄弟操作拒绝矩阵对称、只读面不抛未捕获异常、不把越界静默折叠为成功。
- **AC6（接线负控有效）**：`checks/mutants/run.mjs` 新增覆盖 AST 案例域通道、操作骨架、`appendContained` `O_NOFOLLOW` 与破坏性命令防回退的接线 mutant，`pnpm test:mutants` 全部 `KILLED`。
- **AC7（触面触发式盲审清单与全量门禁）**：`_backlog/methods/bug-fix.md` 补录极简触面触发式对抗核对项；每个 change 落地均通过 `pnpm verify`、`pnpm test`、`pnpm openspec:check` 与独立只读子代理/人类审查。

## Change map

- change_count: 3
- changes: `case-io-domain-linter`, `case-operation-skeletons`, `adversarial-fs-matrix`
- why_this_many: 按 OpenSpec 能力边界、单 change 上限（最多 2 个 capability、4 条 delta requirement）及 `skip_specs` 隔离原则切分为 3 个递进且各自独立可审的垂直切片：1) `run-gates`+`run-protocol`（TS-AST 领域 Linter 与案例域裸 `fs` 收口）；2) `run-protocol`+`deployment`（兄弟操作高阶骨架与破坏性 CLI 防回退）；3) `skip_specs: true`（仅触及 `tests/**` 与 `checks/mutants/run.mjs` 的全量混沌 FS 矩阵、兄弟对称差分与接线负控，不伪造行为 delta 也不触碰 `src/`）。
- not_split_because: 同一能力内的多条静态规则与对应敞口收口同属一条“案例 I/O 不可绕过”契约，合在 Change 1/3 一次过审；`withCaseMove`/`withExternalCaseOutput`/`transferCaseIdentity` 同属案例生命周期操作族骨架，合在 Change 2/3；全量混沌矩阵与差分矩阵共用同一套敌对世界夹具，合在 Change 3/3，不按单文件或单命令切碎。
- landing_order: `case-io-domain-linter` (1/3) → `case-operation-skeletons` (2/3) → `adversarial-fs-matrix` (3/3)

## 落地关联

- change: `case-io-domain-linter` (archived 2026-11-23)
- change: `case-operation-skeletons` (archived 2026-11-23)
- change: `adversarial-fs-matrix` (archived 2026-11-23)
