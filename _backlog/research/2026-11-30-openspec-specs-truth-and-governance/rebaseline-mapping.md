---
topic: openspec-specs-truth-and-governance
intent: 提供目标 Capability Taxonomy 方案比选（方案 A 推荐 vs 方案 B）以及现有全部 327 条 Requirement 的逐条处置映射台账，供人工拍板并直接指导 Issue 3 受控重基线与 Issue 4 智能体面补齐。
---

# 重基线施工图纸：目标 Taxonomy 与 327 条存量需求处置台账

> 本文是 Phase 0 的核心交付物，供人工在动手修改 `openspec/specs/` 前审阅拍板。
> 基准快照：2026-11-30，`openspec/specs/` 共 13 域、327 条 Requirement、7,451 行。

---

## 一、目标 Taxonomy 与柔韧增长机制决策（长期最优：5 域 17 能力两层嵌套）

按 `OpenSpec/_digested/spec-driven-capability/01-切分与taxonomy.md` 与 `04-演进与治理.md` 的原则：**借当前 0 active changes / 0 live cards 的窗口一次拨乱反正，把面向未来 2+ 年 Capability 持续增长的“柔韧机制”一次埋好**。

### 决策结论：采纳两层 `<domain>/<capability>` 嵌套模型（5 域 17 能力）+ 4 项柔韧增长机制

- **为什么必须走两层 `<domain>/<capability>`（而不是保守保留扁平路径）？**
  - 保守方案只是省下约 30 行递归扫描代码与 ~35 处文档链接，却把历史扁平大杂烩永久焊死：随着 `T-001`（Finance preset）、`T-003`（Monte Carlo）、`T-006`（Project baseline）、`T-007`（Advisory mode）、`T-008`（Execution/Retro）、`T-021`（Custom skill roots）陆续落地，扁平目录很快膨胀到 25+ 项，Coding Agent 发现成本持续恶化；
  - `cockpit` 是全仓最热能力（92 次变更），将 Host HTTP 投影（`cockpit/projection`）与 Client UI（`cockpit/ui`）混在一份 1,554 行文件里，违背“独立演进、独立验证”切分原则。
- **埋好的 4 项长期柔韧机制**：
  1. **原生递归底座**：把 `checks/gates/{process,docs-links,openspec}.mjs` 与 `tests/contracts/spec-trace.spec.mjs` 一次性升级为递归发现 `openspec/specs/**/spec.md`，与 OpenSpec 2.1.1 CLI 100% 同构——今后任意 `<domain>/<capability>`（乃至确有稳定命名空间的第三层）零改动即可接入；
  2. **薄 Catalog + 两步窄发现 + `bizsim` Schema 控制面**：升级 `openspec/methods/issues-to-openspec.md` 为带 `Domain / Path / Purpose / Keywords / 不负责什么` 的薄 Catalog（由 `process` 门禁 1:1 校验），配合 `openspec/config.yaml` + `openspec/schemas/bizsim/schema.yaml`（把 DAG 收紧为真正 `proposal → specs → design → tasks` [`design.requires: [proposal, specs]`]，强约束 `list --specs` → `show --no-scenarios` → 精确块读取，模板并行给出 `MODIFIED`/`ADDED`/`REMOVED`），哪怕长到 30+ Capability 也不爆上下文；
  3. **容量水位线 + 独立拆分/退役通道**：单域 20 条预警 / 25 条硬天花板，防止再长出巨型垃圾桶；全面支持 OpenSpec 2.1.1 原生 `retire_capabilities: true`（例如 `run/legacy` 随支持窗口上移可无痛清空整域）；
  4. **受控重基线剧本固化**：在 `openspec/methods/issues-to-openspec.md` 写明“日常迭代（稳定 path 内 delta+archive）vs 结构迁移（受控重基线）”边界，确保以后真要拆/并/迁域时有章可循。
- **关于 381 个历史归档**：归档目录是冻结历史（`STATUS.md` 明示不改写历史），只需在 `STATUS.md` 记录本次受控重基线的旧 path → 新 path 对照表与决策号 `D<n>`，且 `removedRequirementErrors` 对已迁走/退役的旧路径安全跳过。

---

## 二、目标 5 域 17 能力总览（未来薄 Catalog 雏形）

| Domain | 目标 Capability Path | 原 Path | 定位（Purpose 摘要） | 不负责什么（边界） | 现存 → 目标条数 |
|---|---|---|---|---|---:|
| `platform` | `platform/host-boundary` | `host-boundary` | DSH 公共面边界、Cordis 插件契约、凭据继承、egress/HITL 钩子、receipt 与宿主日志 | 不含 CLI 运维命令、不含打包发布产物 | 15 → 10 |
| `platform` | `platform/distribution` | `distribution` | 唯一发布包清单、兼容范围、可复现 tarball、安装面与市场索引 | 不含本机 profile/workspace CLI 运维、不含预设编排逻辑 | 21 → 8 |
| `platform` | `platform/deployment` | `deployment` | 隔离 DSH home、workspace/run-set 解析、`setup`/`doctor`/`start`/`clean`/`uninstall` 与路径防逃逸 | 不含宿主启动期凭据继承（归 `platform/host-boundary`）、不含打包清单 | 38 → 13 |
| `agent` | `agent/orchestration` | *(新增)* | DSH 模型可见面契约：5 角色 Preset 工具面与排序、11 Skill 阶段路由/H0-H2/子代理纪律、Scaffold 自包含与上下文预算 | 不含确定性状态机写盘（归 `run/protocol`）、不含门禁校验算法 | 0 → 8 *(+2 Issue 4)* |
| `run` | `run/protocol` | `run-protocol` | 阶段状态机、`state.json` 单写者与锁预算、BP/Basis 冻结、H0/Basis/H1/H2 人工决策账本、block/feedback/research 批次、compass 与 posture | 不含导出/归档/迁移（归 `run/lifecycle`）、不含日志/发布证据（归 `run/evidence`） | 82 → 17 |
| `run` | `run/lifecycle` | *(拆自 `run-protocol`)* | 写一次身份记录、rerun 事务、案件列表与派生索引、pack 兼容/迁移、可重定位入口、export/import/archive/restore/purge、受控 I/O 与 CLI 错误契约 | 不含阶段推进与人工决策（归 `run/protocol`） | *(拆入)* → 9 |
| `run` | `run/evidence` | *(拆自 `run-protocol`)* | 迭代与摘要绑定、PEV 候选追踪、session-log 世代适配器、trace 投影与子会话、轨迹诊断、`closed_unpublished` → `present` → `publish` | 不含门禁判定细节（归 `run/gates`） | *(拆入)* → 7 |
| `run` | `run/gates` | `run-gates` | 纯产品侧 `bsim check` 与推进门禁、失败审计账本、PEV/trace/pack/brief/structure 门禁规则、fail-closed 文档语法（G1–G21）与手册漂移 | **严禁收录仓库内部 AST lint / strictNullChecks / Bug 追踪规则（归 `CHARTER.md`）** | 37 → 13 |
| `run` | `run/legacy` | `legacy-runs` | 当前支持窗口内旧 schema（`v7..v10`）与无版本只读案件的显式兼容与免迁移契约（随下限上移可用 `retire_capabilities: true` 干净退役） | 不保留 `< SUPPORTED_SCHEMA_MIN`（`v0..v6`）死版本规则 | 12 → 5 |
| `artifacts` | `artifacts/basis` | `simulation-basis` | 声明用途的 Basis 账本、`SRC-*` 来源账本、敏感级别与受限 shell 围栏、H0 约束引用与摘要覆盖 | 不含公开调研审批流程（归 `run/protocol`） | 14 → 9 |
| `artifacts` | `artifacts/scenarios` | `scenario-model` | 基准/替代情景矩阵、闭集确定性公式注册表与 `bsim calc` 数值计算契约 | 不含 Basis 行本身（归 `artifacts/basis`） | 5 → 4 |
| `artifacts` | `artifacts/assessment` | `assessment` | `D-*` 判断登记表与 settled 结算规则 | 不含最终简报渲染（归 `artifacts/decision-brief`） | 2 → 2 |
| `artifacts` | `artifacts/candidate-plan` | `candidate-plan` | 候选方案 `PLAN.md` 分级矩阵与最低章节结构 | 不含候选确认/重试决策（归 `run/protocol`） | 1 → 1 |
| `artifacts` | `artifacts/expert-panel` | `expert-panel` | 专家评审 Rubric 先行、独立结构化视角/裁决与主席保留分歧 | 不含子代理派发机制（归 `agent/orchestration`） | 3 → 3 |
| `artifacts` | `artifacts/decision-brief` | `decision-brief` | 唯一终稿 `FINAL.md`、`DECISION.json` 单源渲染与摘要校验、readiness 派生、决策单页 `pack` 渲染与原子提交 | 不含 Cockpit UI 展示（归 `cockpit/ui`） | 20 → 12 |
| `cockpit` | `cockpit/projection` | *(拆自 `cockpit`)* | Host 只读 HTTP 投影与路由契约（`/bizsim/projection`、`detail=process`/`studio`、`cases`、`run-settings`、`FINAL`、默认 workspace 识别与降级） | 不含浏览器 UI 渲染与客户端状态管理（归 `cockpit/ui`） | *(拆自 77)* → 6 |
| `cockpit` | `cockpit/ui` | `cockpit` | Client Web 表面（统一右栏、左栏 Cases、Decision Studio/What-If、Expert Room、Quickstart、环境感知槽、双语词典、无障碍响应布局、Cordis 激活与卸载） | 不含任何案件文件写路径、不写 React/CSS 内部实现名 | 77 → 11 |
| **合计** | **5 域 17 能力** | **原 13 扁平域** | | | **327 → 138 *(+2 = 140)*** |

> 映射约定：下文第四节逐条处置台账中的简写目标域与本表目标 Path 精确一一对应（`host-boundary`→`platform/host-boundary`、`distribution`→`platform/distribution`、`deployment`→`platform/deployment`、`agent-orchestration`→`agent/orchestration`、`run-protocol`→`run/protocol`、`case-lifecycle`→`run/lifecycle`、`run-evidence`→`run/evidence`、`run-gates`→`run/gates`、`legacy-runs`→`run/legacy`、`simulation-basis`→`artifacts/basis`、`scenario-model`→`artifacts/scenarios`、`assessment`→`artifacts/assessment`、`candidate-plan`→`artifacts/candidate-plan`、`expert-panel`→`artifacts/expert-panel`、`decision-brief`→`artifacts/decision-brief`；`cockpit` 按上表拆入 `cockpit/projection` [原 #1/#9/#17/#24/#47/#68 及其折叠项，共 6 条] 与 `cockpit/ui` [原 #2/#4/#5/#6/#7/#8/#43/#65/#69/#70/#71 及其折叠项，共 11 条]）。

---

## 三、清退清单摘要（需拍板项 #2：明确移除出 `openspec/specs/` 的 7 条非产品需求）

以下 **7 条**经核查不属于 BizSim 对外产品行为契约，建议在 Issue 3 中 `EVICT`（移除出主 Spec，已有 `CHARTER.md` + `checks/gates/` 持续守护，**零防守降级**）：

| 原位置 | 原 Requirement 标题 | 清退理由与归宿 |
|---|---|---|
| `run-gates` #20 | `Repository domain linter enforces case I/O and invariant boundaries via AST` | 仓库侧 AST 代码检查工具，非 `bsim` 产品行为 → `CHARTER §12` + `checks/gates/document-only.mjs` |
| `run-gates` #21 | `AST domain linter enforces no-silent-error-collapse and no-unchecked-json-deref` | 同上（仓库静态扫描规则）→ `CHARTER §12` + `checks/gates/document-only.mjs` |
| `run-gates` #22 | `Static shape gate enforces strictNullChecks over core boundary modules` | 仓库侧 `tsc` 类型门禁，非产品行为 → `checks/gates/static-shapes.mjs` + `pnpm typecheck` |
| `run-gates` #28 | `AST error-collapse and JSON-dereference rules cover tail fallbacks, empty containers, and multi-statement JSON.parse` | 同 #21 的增量补丁，属仓库 linter 内部规则 → `checks/gates/document-only.mjs` |
| `run-gates` #29 | `Strict null-check floor includes client surfaces and Bug-227..247 domain modules` | 标题直接写死 Bug 单号的仓库 `tsc` 文件清单 → `checks/gates/static-shapes.mjs` |
| `run-protocol` #62 | `Case and JSON readers return discriminated ReadResult states without swallowing escapes` | 内部 JS 函数返回类型约定（外部表现已由各命令/门禁 fail-closed 契约覆盖）→ `CHARTER §12` + `src/lib/read.mjs` |
| `run-protocol` #63 | `Core boundary modules declare nullable signatures, branded path types, and exhaustive switches` | 内部 JSDoc/TS 编码规范（`assertNever`、branded types），非外部可观察行为 → `checks/gates/static-shapes.mjs` |

同时，在以下 7 个域中统一清除已低于 `SUPPORTED_SCHEMA_MIN = 7` 的死版本条件分支（`v0–v2`、`v0–v5`、`v1`、`v2+`、`v3+`、`v4+`、`v5+`、`v6+`）及 `0.3.x` 过期叙事：`assessment`、`candidate-plan`、`decision-brief`、`deployment`、`legacy-runs`、`scenario-model`、`simulation-basis`、`run-protocol`。

---

## 四、现有 327 条 Requirement 全量逐条处置台账

> 处置动作说明：
> - **`KEEP`**：保留为独立 Requirement（可能精简措辞、去死版本号）。
> - **`FOLD`**：内容与真实外部场景无损折叠为同域父 Requirement 的 `Scenario` 或条款，并剥离内部实现符号。
> - **`MOVE`**：归属域调整（移入或折叠到目标域对应父 Requirement）。
> - **`EVICT`**：踢出 `openspec/specs/`，回归仓库工程门禁/文档。

### 1. `assessment`（2 → 2）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `D-ID rows declare settlement` | `KEEP` | `assessment :: D-ID rows declare settlement` | 去除 `v5+` 历史前缀 |
| 2 | `Only settled D-IDs support a conclusion` | `KEEP` | `assessment :: Only settled D-IDs support a conclusion` | 去除 `v5+` 历史前缀 |

### 2. `candidate-plan`（1 → 1）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Candidate plans declare a level and its minimum rows` | `KEEP` | `candidate-plan :: Candidate plans declare a level and its minimum rows` | 去除 `v7+` 历史前缀 |

### 3. `expert-panel`（3 + 1 迁入 → 3）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Rubric precedes verdicts` | `KEEP` | `expert-panel :: Rubric precedes verdicts` | 保持 |
| 2 | `Verdicts are independent and structured` | `KEEP` | `expert-panel :: Verdicts are independent and structured` | 吸收 `run-gates` #32（3 个独立 lens + 闭集 verdict 枚举） |
| 3 | `The chair preserves dissent` | `KEEP` | `expert-panel :: The chair preserves dissent` | 保持 |

### 4. `scenario-model`（5 + 2 迁入 → 4）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Scenarios include a base and an alternative` | `KEEP` | `scenario-model :: Scenarios include a base and an alternative` | 保持 |
| 2 | `Derived metrics are computed, not narrated` | `KEEP` | `scenario-model :: Derived metrics are computed, not narrated` | 吸收 #5（非 SaaS 诚实披露不适用） |
| 3 | `Derived metrics use a registered formula` | `KEEP` | `scenario-model :: Derived metrics use a registered formula` | 清理 `v0–v5`/`v6+`，吸收 #4（`calc.human_efficiency.v1`） |
| 4 | `The calculator includes a human-efficiency formula` | `FOLD` | `scenario-model :: Derived metrics use a registered formula` | 折叠为已注册公式场景 |
| 5 | `Non-SaaS cases may explicitly disclose when closed derived formulas do not apply` | `FOLD` | `scenario-model :: Derived metrics are computed, not narrated` | 折叠为闭集公式不适用披露场景 |
| — | *(迁入自 `run-protocol` #26 + #70)* | `KEEP` | `scenario-model :: Deterministic calculator validates numeric Basis inputs` | `bsim calc` 仅读数值 Basis 与有限数校验 |

### 5. `simulation-basis`（14 → 9）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Every run owns one Basis ledger` | `KEEP` | `simulation-basis :: Every run owns one Basis ledger` | 保持 |
| 2 | `Basis rows declare role, use, and readiness` | `KEEP` | `simulation-basis :: Basis rows declare role, use, and readiness` | 吸收 #10（闭集枚举）与 #14（单表唯一 ID 与双视图一致） |
| 3 | `Every Basis source has an id and a ledger` | `KEEP` | `simulation-basis :: Every Basis source has an id and a ledger` | 清理 `v2+`，吸收 #12（`SRC-1` 冻结 BP 指纹） |
| 4 | `Source readiness and sensitivity are declared` | `KEEP` | `simulation-basis :: Source readiness and sensitivity are declared` | 吸收 #13（Markdown/JSON 双视图同闭集枚举） |
| 5 | `Basis rows resolve source ids` | `KEEP` | `simulation-basis :: Basis rows resolve source ids` | 清理 `v2+` |
| 6 | `The Basis digest covers the source ledger` | `KEEP` | `simulation-basis :: The Basis digest covers the source ledger` | 清理 `v2` 措辞 |
| 7 | `Basis constraints cite the H0 frame` | `KEEP` | `simulation-basis :: Basis constraints cite the H0 frame` | 清理 `v0–v2`/`v3+`，吸收 #11（`frame_ref` 仅限 frame 角色） |
| 8 | `Captured research is a reference-only source until accepted` | `KEEP` | `simulation-basis :: Captured research is a reference-only source until accepted` | 保持 |
| 9 | `A restricted run fences the shell` | `KEEP` | `simulation-basis :: A restricted run fences the shell` | 保持 |
| 10 | `Basis rows declare a closed role, materiality, and use_mode` | `FOLD` | `simulation-basis :: Basis rows declare role, use, and readiness` | 合并到 #2 |
| 11 | `frame_ref belongs to the frame roles` | `FOLD` | `simulation-basis :: Basis constraints cite the H0 frame` | 合并到 #7 |
| 12 | `SRC-1 is the BP whose fingerprint the run froze` | `FOLD` | `simulation-basis :: Every Basis source has an id and a ledger` | 合并到 #3 |
| 13 | `Both source views declare the same closed values` | `FOLD` | `simulation-basis :: Source readiness and sensitivity are declared` | 合并到 #4 |
| 14 | `A table declares each id once and both Basis views agree` | `FOLD` | `simulation-basis :: Basis rows declare role, use, and readiness` | 合并到 #2 |

### 6. `decision-brief`（20 + 1 迁入 → 11）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `FINAL is the sole terminal deliverable` | `KEEP` | `decision-brief :: FINAL is the sole terminal deliverable` | 去 `v8`/`v9` 冗余（旧版归 `legacy-runs`） |
| 2 | `FINAL cites evidence and a human decision` | `KEEP` | `decision-brief :: FINAL cites evidence and a human decision` | 保持 |
| 3 | `FINAL outcome matches the disposition` | `KEEP` | `decision-brief :: FINAL outcome matches the disposition` | 去 `v5+` |
| 4 | `FINAL carries a source map and settled judgments` | `KEEP` | `decision-brief :: FINAL carries a source map and settled judgments` | 去 `v5+` |
| 5 | `A v9 case has one authored decision brief` | `KEEP` | `decision-brief :: Current cases author DECISION.json as the sole brief source` | 去 `v9` 时代标题，吸收 #15（空 recommendation 合法）与 #16（against 行为对象） |
| 6 | `The brief carries the required depth by run type` | `KEEP` | `decision-brief :: The brief carries the required depth by run type` | 保持 |
| 7 | `Readiness is derived, never authored` | `KEEP` | `decision-brief :: Readiness is derived, never authored` | 保持 |
| 8 | `The brief gate rejects placeholders` | `KEEP` | `decision-brief :: The brief gate rejects placeholders and structural escapes` | 吸收 #18（region marker 结构）、#19（单行 scalar） |
| 9 | `The region digest covers the rendered inputs` | `KEEP` | `decision-brief :: The region digest covers the rendered inputs` | 保持 |
| 10 | `The rendered brief names every row field` | `KEEP` | `decision-brief :: Brief rendering is deterministic, grammar-safe, and normalized` | 吸收 #17（cell 语法安全）、#20（gap route/verified-crux/decision 同步） |
| 11 | `The decision pack renders one page from case files` | `KEEP` | `decision-brief :: The decision pack renders one page and degrades explicitly` | 吸收 #12（显式降级）、#14（输出不可在 case 内）及 `distribution` #18（不把标量渲染成结构） |
| 12 | `The decision pack degrades explicitly instead of inventing` | `FOLD` | `decision-brief :: The decision pack renders one page and degrades explicitly` | 合并到 #11 |
| 13 | `The brief writer commits all documents or none` | `KEEP` | `decision-brief :: The brief writer commits all documents or none` | 保持 |
| 14 | `The pack output is never the case` | `FOLD` | `decision-brief :: The decision pack renders one page and degrades explicitly` | 合并到 #11 |
| 15 | `An empty recommendation is a legal brief state` | `FOLD` | `decision-brief :: Current cases author DECISION.json as the sole brief source` | 合并到 #5 |
| 16 | `Every authored against row is an object` | `FOLD` | `decision-brief :: Current cases author DECISION.json as the sole brief source` | 合并到 #5 |
| 17 | `A rendered brief cell is grammar-safe` | `FOLD` | `decision-brief :: Brief rendering is deterministic, grammar-safe, and normalized` | 合并到 #10 |
| 18 | `The brief region marker is structure, never a mention` | `FOLD` | `decision-brief :: The brief gate rejects placeholders and structural escapes` | 合并到 #8 |
| 19 | `A brief scalar is a single line` | `FOLD` | `decision-brief :: The brief gate rejects placeholders and structural escapes` | 合并到 #8 |
| 20 | `Brief rendering normalizes gap routes, omits empty verified-crux noise, and syncs confirmed decisions` | `FOLD` | `decision-brief :: Brief rendering is deterministic, grammar-safe, and normalized` | 合并到 #10 |

### 7. `host-boundary`（15 + 3 迁入 → 9）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `The pack imports only public DSH packages` | `KEEP` | `host-boundary :: The pack imports only public DSH packages` | 保持（受 `authority.spec.mjs` 保护） |
| 2 | `DSH source is a pinned submodule` | `KEEP` | `host-boundary :: DSH source is a pinned submodule` | 保持（受 `authority.spec.mjs` 保护） |
| 3 | `The host half reads the effective session directory from the public service` | `KEEP` | `host-boundary :: The host half reads the effective session directory from the public service` | 保持 |
| 4 | `The host half records a portable present receipt` | `KEEP` | `host-boundary :: The host half records a portable present receipt` | 吸收 #8（批量 present 容错单 case 只读） |
| 5 | `The bundle defaults the GUI to Chinese` | `KEEP` | `host-boundary :: The bundle defaults the GUI to Chinese` | 保持 |
| 6 | `The host half binds a session to its run bundle` | `KEEP` | `host-boundary :: The host half binds a session to its run bundle` | 吸收 #7（延迟建案重试绑定） |
| 7 | `The host session link retries a case created later` | `FOLD` | `host-boundary :: The host half binds a session to its run bundle` | 合并到 #6 |
| 8 | `A present event serves every readable case` | `FOLD` | `host-boundary :: The host half records a portable present receipt` | 合并到 #4 |
| 9 | `The host half bootstraps and exposes a dedicated default-bsim-workspace` | `KEEP` | `host-boundary :: The host half bootstraps a configurable default workspace` | 吸收 #10（Cordis 配置自定义目录名） |
| 10 | `Profile Cordis config customizes the default BizSim workspace directory name` | `FOLD` | `host-boundary :: The host half bootstraps a configurable default workspace` | 合并到 #9 |
| 11 | `The host half emits structured runtime decision and tool observation traces through ctx.logger` | `KEEP` | `host-boundary :: The host half emits and persists redacted bounded traces via ctx.logger` | 吸收 #12（exporter 脱敏轮转） |
| 12 | `The host half persists redacted bounded host logs via ctx.logger.exporter` | `FOLD` | `host-boundary :: The host half emits and persists redacted bounded traces via ctx.logger` | 合并到 #11 |
| 13 | `The host half declares its Cordis plugin contract so misconfiguration fails at load` | `KEEP` | `host-boundary :: The host entry satisfies Cordis Loader contract and config validation` | 吸收 #14（真实 Loader 透传配置）与 #15（Loader unwrap 兼容） |
| 14 | `The host half's configuration reaches its consumer under the real Loader` | `FOLD` | `host-boundary :: The host entry satisfies Cordis Loader contract and config validation` | 合并到 #13 |
| 15 | `The host entry survives the Loader's export unwrap` | `FOLD` | `host-boundary :: The host entry satisfies Cordis Loader contract and config validation` | 合并到 #13 |
| — | *(迁入自 `deployment` #29 + #30)* | `KEEP` | `host-boundary :: Fresh homes inherit model credentials within strict boundaries` | 宿主启动钩子 `src/host/credentials.mjs` |
| — | *(迁入自 `run-protocol` #66)* | `FOLD` | *(在 `run-protocol` 公开调研批次或 `host-boundary` 出口拦截中单归属)* | 见 `run-protocol` #66 |

### 8. `distribution`（21 → 10，迁出 3 条）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `The pack manifest declares host compatibility and publish metadata` | `KEEP` | `distribution :: The pack manifest declares publishable metadata and bounded host compatibility` | 吸收 #12（bounded `engines.dsh`，保持 `engine-range-authority.spec.mjs` 锚定）与 #20（peer/dev 镜像） |
| 2 | `The release artifact is reproducible and data-free` | `KEEP` | `distribution :: The release artifact is reproducible, data-free, and single-owned` | 吸收 #15（shipped surface 单一归属） |
| 3 | `A clean profile installs the release artifact` | `KEEP` | `distribution :: Profiles install and activate the release artifact cleanly` | 吸收 #6（已有 profile 显式安装） |
| 4 | `The repository exposes one generated handoff directory` | `KEEP` | `distribution :: Release handoff manual and carriers derive volatile facts from one source` | 吸收 #7（digest 单源）、#13（手写载体版本号一致）、#14（排障入口有效） |
| 5 | `Pack identity records behavior and assets separately` | `KEEP` | `distribution :: Pack identity records behavior and assets separately as one tuple` | 吸收 #17（完整元组身份） |
| 6 | `An existing profile installs the pack explicitly` | `FOLD` | `distribution :: Profiles install and activate the release artifact cleanly` | 合并到 #3 |
| 7 | `The generated manual names the artifact digest from one fact source` | `FOLD` | `distribution :: Release handoff manual and carriers derive volatile facts from one source` | 合并到 #4 |
| 8 | `A published version yields a valid market index` | `KEEP` | `distribution :: Market index validates against the pinned host and matches the manifest` | 吸收 #10（仓库内 market-index 与 manifest 对齐或缺失） |
| 9 | `The install surface is the host's own` | `KEEP` | `distribution :: The install surface is the host's own` | 保持 |
| 10 | `A repository market index matches the manifest or is absent` | `FOLD` | `distribution :: Market index validates against the pinned host and matches the manifest` | 合并到 #8 |
| 11 | `The repository states the distribution contract` | `KEEP` | `distribution :: The repository states the distribution contract` | 保持（受 `distribution-contract.spec.mjs` 锚定） |
| 12 | `The pack manifest is publishable and its engine range is a bounded tested range` | `FOLD` | `distribution :: The pack manifest declares publishable metadata and bounded host compatibility` | 合并到 #1 |
| 13 | `Hand-edited release carriers state the current version` | `FOLD` | `distribution :: Release handoff manual and carriers derive volatile facts from one source` | 合并到 #4 |
| 14 | `Install troubleshooting rows name only entrances the CLI accepts` | `FOLD` | `distribution :: Release handoff manual and carriers derive volatile facts from one source` | 合并到 #4 |
| 15 | `The shipped surface has one owner` | `FOLD` | `distribution :: The release artifact is reproducible, data-free, and single-owned` | 合并到 #2 |
| 16 | `Shipped carriers name the phase and gate contract` | `MOVE` | `agent-orchestration :: Shipped carriers stay aligned with phase and gate contracts` | 模型可见面载体一致性归入 `agent-orchestration` |
| 17 | `A case's agent identity is the whole tuple` | `FOLD` | `distribution :: Pack identity records behavior and assets separately as one tuple` | 合并到 #5 |
| 18 | `The decision page never renders a case scalar as structure` | `MOVE` | `decision-brief :: The decision pack renders one page and degrades explicitly` | 本属 `decision-brief` |
| 19 | `BizSim presets declare non-interleaving order and localized jargon-free descriptions` | `MOVE` | `agent-orchestration :: Role presets declare isolated tool faces, ordering, and localized framing` | 归入 `agent-orchestration` |
| 20 | `Pack peerDependencies and root devDependencies mirror declared host packages` | `FOLD` | `distribution :: The pack manifest declares publishable metadata and bounded host compatibility` | 合并到 #1 |
| 21 | `Shipped preset patches and skill catalogs stay within resident context byte ceilings` | `MOVE` | `agent-orchestration :: Resident prompt and skill catalog surface stays within byte ceilings` | 归入 `agent-orchestration` |

### 9. `deployment`（38 → 12，迁出 2 条）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Setup records an installed deployment` | `KEEP` | `deployment :: Setup validates the profile and records an installed deployment` | 吸收 #5（解析 home）、#10（解析默认 workspace）、#17（拒覆盖非 profile）、#25（验证 CLI 存在）、#28（验证依赖与 preset skills） |
| 2 | `Doctor reports environment readiness` | `KEEP` | `deployment :: Doctor reports environment readiness and data inventory` | 吸收 #6（`--data` 清单）、#16（缺 Web surface 失败）、#18（空 skill root 失败） |
| 3 | `The new-case route writes only under the workspace's run set` | `KEEP` | `deployment :: Case creation writes atomically under the workspace run set` | 吸收 #21（拒绝非法 slug 零残余） |
| 4 | `Case data stays outside the pack` | `KEEP` | `deployment :: Case data stays outside the pack and DSH-owned roots` | 吸收 #26（默认全局 home 受保护）、#27（一切 DSH-owned home 受保护） |
| 5 | `Setup resolves the host home and validates data roots` | `FOLD` | `deployment :: Setup validates the profile and records an installed deployment` | 合并到 #1 |
| 6 | `Doctor exposes the deployment data inventory` | `FOLD` | `deployment :: Doctor reports environment readiness and data inventory` | 合并到 #2 |
| 7 | `Clean removes only deployment metadata` | `KEEP` | `deployment :: Clean and uninstall remove only deployment metadata` | 吸收 #13（uninstall 不改 profile patch；压缩 `0.3.x` 历史过渡语境为单一受控 `--legacy-rows` 场景） |
| 8 | `The setup record is a per-profile registry` | `KEEP` | `deployment :: The setup record is a per-profile registry` | 吸收 #24（prototype-key 安全） |
| 9 | `The case archive lives under the workspace's run set` | `KEEP` | `deployment :: Case archive, restore, and purge stay contained in the run set` | 吸收 #34（purge 审计落盘）、#38（restore 拒绝符号链接/非对象 sidecar） |
| 10 | `Setup resolves the default workspace` | `FOLD` | `deployment :: Setup validates the profile and records an installed deployment` | 合并到 #1 |
| 11 | `Run-set discovery resolves a workspace` | `KEEP` | `deployment :: One workspace resolver separates workspace roots from run sets` | 吸收 #19（统一解析器）、#20（写操作拒收 run set）、#23（case 目标不能是 run set 根） |
| 12 | `bsim start resolves a workspace and launches the profile` | `KEEP` | `deployment :: bsim start resolves a workspace and launches the native profile` | 保持 |
| 13 | `Uninstall removes the deployment record only` | `FOLD` | `deployment :: Clean and uninstall remove only deployment metadata` | 合并到 #7 |
| 14 | `The run-local resolvers agree on one branch` | `KEEP` | `deployment :: Run-local CLI resolvers agree on branch order and report their branch` | 吸收 #15（`--which` 报告分支） |
| 15 | `bsim names the branch it resolved` | `FOLD` | `deployment :: Run-local CLI resolvers agree on branch order and report their branch` | 合并到 #14 |
| 16 | `Doctor reports a profile without a Web surface` | `FOLD` | `deployment :: Doctor reports environment readiness and data inventory` | 合并到 #2 |
| 17 | `Setup refuses to replace a directory that is not a profile` | `FOLD` | `deployment :: Setup validates the profile and records an installed deployment` | 合并到 #1 |
| 18 | `Doctor reports a preset skill root with no skill file` | `FOLD` | `deployment :: Doctor reports environment readiness and data inventory` | 合并到 #2 |
| 19 | `One resolver decides what a workspace input is` | `FOLD` | `deployment :: One workspace resolver separates workspace roots from run sets` | 合并到 #11 |
| 20 | `A workspace write refuses a run set` | `FOLD` | `deployment :: One workspace resolver separates workspace roots from run sets` | 合并到 #11 |
| 21 | `A rejected init leaves the workspace unchanged` | `FOLD` | `deployment :: Case creation writes atomically under the workspace run set` | 合并到 #3 |
| 22 | `A failed adopt leaves no partial case` | `KEEP` | `deployment :: Case adopt and move validate paths and leave no partial state` | 吸收 #35（路径组件校验）、#37（拒绝重叠源/目标） |
| 23 | `A case target is not a run-set directory` | `FOLD` | `deployment :: One workspace resolver separates workspace roots from run sets` | 合并到 #11 |
| 24 | `The setup registry preserves every profile record` | `FOLD` | `deployment :: The setup record is a per-profile registry` | 合并到 #8 |
| 25 | `Setup verifies the recorded CLI exists` | `FOLD` | `deployment :: Setup validates the profile and records an installed deployment` | 合并到 #1 |
| 26 | `The resolved default home is a protected root` | `FOLD` | `deployment :: Case data stays outside the pack and DSH-owned roots` | 合并到 #4 |
| 27 | `Every DSH-owned home is a protected root` | `FOLD` | `deployment :: Case data stays outside the pack and DSH-owned roots` | 合并到 #4 |
| 28 | `Setup verifies the profile dependency and preset skills` | `FOLD` | `deployment :: Setup validates the profile and records an installed deployment` | 合并到 #1 |
| 29 | `A fresh home inherits the user environment references` | `MOVE` | `host-boundary :: Fresh homes inherit model credentials within strict boundaries` | 实际由 `src/host/credentials.mjs` 在 Host 启动执行 |
| 30 | `Credential inheritance respects its boundaries` | `MOVE` | `host-boundary :: Fresh homes inherit model credentials within strict boundaries` | 同上 |
| 31 | `A command validates its flags and paths before acting` | `KEEP` | `deployment :: CLI commands enforce flag/target schemas and destructive guards` | 吸收 #33（只作用于声明目标）、#36（破坏性命令拒用环境默认值） |
| 32 | `Run-set bootstrap files are created, never followed` | `KEEP` | `deployment :: Run-set bootstrap files are created without following symlinks` | 保持 |
| 33 | `A command acts on the target it declares` | `FOLD` | `deployment :: CLI commands enforce flag/target schemas and destructive guards` | 合并到 #31 |
| 34 | `The purge audit lands in the run set or the purge fails` | `FOLD` | `deployment :: Case archive, restore, and purge stay contained in the run set` | 合并到 #9 |
| 35 | `A case move judges the path components it was named` | `FOLD` | `deployment :: Case adopt and move validate paths and leave no partial state` | 合并到 #22 |
| 36 | `Destructive CLI commands declare destructive mode and reject ambient defaults` | `FOLD` | `deployment :: CLI commands enforce flag/target schemas and destructive guards` | 合并到 #31 |
| 37 | `bsim adopt rejects overlapping source and target paths before staging` | `FOLD` | `deployment :: Case adopt and move validate paths and leave no partial state` | 合并到 #22 |
| 38 | `Archive restore refuses symlinked or non-object sidecar metadata` | `FOLD` | `deployment :: Case archive, restore, and purge stay contained in the run set` | 合并到 #9 |

### 10. `legacy-runs`（12 → 5）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Legacy runs keep their contract` | `KEEP` | `legacy-runs :: Unversioned legacy runs keep filtered gates without migration` | 去除 `v1` 示例，吸收 #5（无 RUN_RECORD）、#6（拒绝 rerun）、#7（pre-v7 validated 门禁）、#8（研究委托） |
| 2 | `The v8 structure gate follows the current phase` | `KEEP` | `legacy-runs :: v8 runs keep phase-aware structure without brief artifacts` | 吸收 #10（pre-v9 structure set） |
| 3 | `A v8 case starts without later-phase artifacts` | `KEEP` | `legacy-runs :: v8 runs keep their frame and on-demand artifact boundaries` | 吸收 #4（v8 H0 question） |
| 4 | `The v8 frame carries the H0 question` | `FOLD` | `legacy-runs :: v8 runs keep their frame and on-demand artifact boundaries` | 合并到 #3 |
| 5 | `A legacy run has no identity-record obligation` | `FOLD` | `legacy-runs :: Unversioned legacy runs keep filtered gates without migration` | 合并到 #1 |
| 6 | `A legacy rerun fails and points to a new run` | `FOLD` | `legacy-runs :: Unversioned legacy runs keep filtered gates without migration` | 合并到 #1 |
| 7 | `A legacy run keeps the pre-v7 validated gate set` | `FOLD` | `legacy-runs :: Unversioned legacy runs keep filtered gates without migration` | 合并到 #1 |
| 8 | `A legacy run delegates research` | `FOLD` | `legacy-runs :: Unversioned legacy runs keep filtered gates without migration` | 合并到 #1 |
| 9 | `A v7 case keeps the 19-file structure gate` | `KEEP` | `legacy-runs :: v7 runs keep their 19-file structure gate and root shims` | 吸收 #12（root shims） |
| 10 | `A v8 case keeps its pre-v9 structure set` | `FOLD` | `legacy-runs :: v8 runs keep phase-aware structure without brief artifacts` | 合并到 #2 |
| 11 | `A v8 case keeps its pre-v9 FINAL` | `KEEP` | `legacy-runs :: v8 runs keep the twelve-section FINAL contract` | 保持 |
| 12 | `A v7 case keeps its root shims` | `FOLD` | `legacy-runs :: v7 runs keep their 19-file structure gate and root shims` | 合并到 #9 |

### 11. `run-gates`（37 → 14，清退 5 条，迁出 1 条）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `PEV gate requires a passing verdict` | `KEEP` | `run-gates :: PEV gate requires a passing verdict with hook coverage` | 吸收 #11（hook coverage） |
| 2 | `Advance enforces the phase acceptance gates` | `KEEP` | `run-gates :: Advance enforces phase acceptance gates and adoption guards` | 吸收 #7（validated 需要 plan gate）、#23（adopt 校验 `DECISION.json` guard 且损坏 fail-closed） |
| 3 | `bsim check evaluates one named gate` | `KEEP` | `run-gates :: bsim check evaluates one named gate and audits failures` | 吸收 #4（失败写入审计行，通过静默） |
| 4 | `A failed standalone check is audited` | `FOLD` | `run-gates :: bsim check evaluates one named gate and audits failures` | 合并到 #3 |
| 5 | `The trace gate requires a completed turn with provable provenance` | `KEEP` | `run-gates :: Trace gate requires provable turn provenance and goal completion` | 吸收 #13（close 要求完成 goal） |
| 6 | `Publishing requires a present record` | `KEEP` | `run-gates :: Publishing requires a contained present record and audits failures` | 吸收 #25（receipt 逃逸/读取错误写入 `publish \| FAIL`） |
| 7 | `The current validated phase requires the candidate plan gate` | `FOLD` | `run-gates :: Advance enforces phase acceptance gates and adoption guards` | 合并到 #2 |
| 8 | `The pack gate fails a mismatched agent pack` | `KEEP` | `run-gates :: The pack gate fails a mismatched agent pack` | 保持 |
| 9 | `A current-schema case requires the decision brief` | `KEEP` | `run-gates :: A current-schema case requires the decision brief` | 保持 `current run_schema_version (v11)` 锚点（`spec-trace.spec.mjs` 强校验） |
| 10 | `The trace gate reports child session evidence` | `KEEP` | `run-gates :: The trace gate reports child session evidence` | 保持 |
| 11 | `PEV pass requires hook coverage` | `FOLD` | `run-gates :: PEV gate requires a passing verdict with hook coverage` | 合并到 #1 |
| 12 | `PEV pass requires disposition, identity, and attempt cap` | `KEEP` | `run-gates :: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper` | 吸收 #30（`## Next`）、#33（唯一数字迭代目录）、#36（bare-UUID validator）、#37（模板无反引号 + 防 Lead 篡改 `VALIDATE.md`） |
| 13 | `The trace gate requires the run goal at close` | `FOLD` | `run-gates :: Trace gate requires provable turn provenance and goal completion` | 合并到 #5 |
| 14 | `A gate reads document structure, not fenced text` | `KEEP` | `run-gates :: Artifact grammar parses document structure fail-closed` | 吸收 #15（统一语法 G1–G16/G21）、#16/#17/#24（行内代码/围栏/注释重开/G11 宽度） |
| 15 | `The artifact grammar is one contract` | `FOLD` | `run-gates :: Artifact grammar parses document structure fail-closed` | 合并到 #14 |
| 16 | `Inline code hides a table-cell pipe and comment opening` | `FOLD` | `run-gates :: Artifact grammar parses document structure fail-closed` | 合并到 #14 |
| 17 | `Inline code hides a comment close` | `FOLD` | `run-gates :: Artifact grammar parses document structure fail-closed` | 合并到 #14 |
| 18 | `Every case document read is contained` | `KEEP` | `run-gates :: Case artifact reads stay contained and fail closed on wrong file kinds` | 吸收 #26（`checkBasis` 对损坏/逃逸 `state.json` fail-closed）、#31（必需产物必须为普通文件） |
| 19 | `The drift warning covers every shipped reference file` | `KEEP` | `run-gates :: Manual drift covers every shipped reference file and distinguishes unreadable files` | 吸收 #27（区分 unreadable 与 missing） |
| 20 | `Repository domain linter enforces case I/O and invariant boundaries via AST` | `EVICT` | `CHARTER §12` + `checks/gates/document-only.mjs` | 仓库内部 lint 工具，非产品行为 |
| 21 | `AST domain linter enforces no-silent-error-collapse and no-unchecked-json-deref` | `EVICT` | `CHARTER §12` + `checks/gates/document-only.mjs` | 仓库内部 lint 工具，非产品行为 |
| 22 | `Static shape gate enforces strictNullChecks over core boundary modules` | `EVICT` | `checks/gates/static-shapes.mjs` | 仓库内部 `tsc` 门禁，非产品行为 |
| 23 | `Adoption guard verification inspects brief.call.recommendation and fails closed on corrupt DECISION.json` | `FOLD` | `run-gates :: Advance enforces phase acceptance gates and adoption guards` | 合并到 #2 |
| 24 | `Artifact grammar parser enforces exact inline code delimiters, whitespace-only closing fences, comment reopen re-stripping, and G11 delimiter row width` | `FOLD` | `run-gates :: Artifact grammar parses document structure fail-closed` | 合并到 #14 |
| 25 | `Publish failure audit covers receipt containment and read errors` | `FOLD` | `run-gates :: Publishing requires a contained present record and audits failures` | 合并到 #6 |
| 26 | `Basis gate fails closed on corrupt, missing, or escaped state.json` | `FOLD` | `run-gates :: Case artifact reads stay contained and fail closed on wrong file kinds` | 合并到 #18 |
| 27 | `Manual drift distinguishes unreadable manual files from missing files` | `FOLD` | `run-gates :: Manual drift covers every shipped reference file and distinguishes unreadable files` | 合并到 #19 |
| 28 | `AST error-collapse and JSON-dereference rules cover tail fallbacks, empty containers, and multi-statement JSON.parse` | `EVICT` | `CHARTER §12` + `checks/gates/document-only.mjs` | 仓库内部 lint 工具，非产品行为 |
| 29 | `Strict null-check floor includes client surfaces and Bug-227..247 domain modules` | `EVICT` | `checks/gates/static-shapes.mjs` | 仓库内部 `tsc` 门禁且带 Bug 单号 |
| 30 | `A PEV iteration always names its next step` | `FOLD` | `run-gates :: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper` | 合并到 #12 |
| 31 | `A required artifact exists only as a regular file` | `FOLD` | `run-gates :: Case artifact reads stay contained and fail closed on wrong file kinds` | 合并到 #18 |
| 32 | `A panel seat is a distinct lens with a declared verdict` | `MOVE` | `expert-panel :: Verdicts are independent and structured` | 归入 `expert-panel` |
| 33 | `A lane iteration number names exactly one directory` | `FOLD` | `run-gates :: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper` | 合并到 #12 |
| 34 | `CURRENT.md is derived, singular, and complete` | `KEEP` | `run-gates :: Derived CURRENT.md compass is singular, complete, and gate-aligned` | 吸收 #35（Gate 行由 `phaseGates` 派生） |
| 35 | `The compass Gate line is derived from the gate owner` | `FOLD` | `run-gates :: Derived CURRENT.md compass is singular, complete, and gate-aligned` | 合并到 #34 |
| 36 | `PEV validator evidence accepts bare-UUID validator child session ids` | `FOLD` | `run-gates :: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper` | 合并到 #12 |
| 37 | `PEV-A templates omit header backticks and PEV gate detects Lead tampering with VALIDATE.md` | `FOLD` | `run-gates :: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper` | 合并到 #12 |

### 12. `run-protocol`（82 → 拆为 `run-protocol` 16 + `case-lifecycle` 11 + `run-evidence` 7 + 迁入 `agent-orchestration` 7 / `scenario-model` 2 / 清退 2）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `Phases advance only through bsim` | `KEEP` | `run-protocol :: Phases advance only through bsim` | 保持 |
| 2 | `state.json has exactly one writer` | `KEEP` | `run-protocol :: state.json has one atomic writer with bounded lock wait` | 吸收 #64（state + CURRENT.md 原子提交）、#81/#82（可部署锁等待预算与非法预算拒绝） |
| 3 | `BP and Basis are frozen` | `KEEP` | `run-protocol :: BP and Basis are frozen with source provenance and digest fail-closed` | 吸收 #42（冻结 BP 来源）、#68（损坏 state/sources 时 digest fail-closed） |
| 4 | `Headless HITL answers are run-scoped and fail closed` | `KEEP` | `run-protocol :: Headless HITL answers are run-scoped and fail closed` | 保持 |
| 5 | `Decisions carry provenance` | `KEEP` | `run-protocol :: Decisions carry provenance, unique ids, and machine-first ordering` | 吸收 #73（DEC id 永不复用）、#78（机器事实先于用户 note） |
| 6 | `H2 disposition is recorded at the review route` | `KEEP` | `run-protocol :: H2 disposition is recorded at the review route` | 保持 |
| 7 | `Runs are listed without selecting a latest` | `MOVE` | `case-lifecycle :: Run-set listing and derived index use case language without selecting a latest` | 合并 #7、#8、#24、#25 |
| 8 | `The run index is derived data` | `MOVE` | `case-lifecycle :: Run-set listing and derived index use case language without selecting a latest` | 与 #25 合并消除重复 |
| 9 | `H0 writes a confirmed frame` | `KEEP` | `run-protocol :: H0 writes a confirmed frame and verbatim question` | 吸收 #22（cover question）、#72（拒绝破坏 `RUN.md` 结构的问题）、#79（原样回读） |
| 10 | `The Basis is authorized before simulation` | `KEEP` | `run-protocol :: The Basis is authorized before simulation` | 清理 `v3+` |
| 11 | `The review route is a human decision` | `KEEP` | `run-protocol :: The review route is a human decision` | 清理 `v3+` |
| 12 | `Decision options are finite and phase-bound` | `KEEP` | `run-protocol :: Decision options are finite and phase-bound` | 保持 |
| 13 | `Evidence names the iteration and digest it used` | `MOVE` | `run-evidence :: Evidence and PEV bind the active iteration and Basis digest` | 合并 #13 + #15 |
| 14 | `PEV follows the active candidate` | `MOVE` | `run-evidence :: PEV follows the active confirmed candidate set` | 清理 `v4+` |
| 15 | `PEV binds the digest it verified` | `MOVE` | `run-evidence :: Evidence and PEV bind the active iteration and Basis digest` | 合并到 #13 |
| 16 | `Candidate decisions are finite and name a real candidate` | `KEEP` | `run-protocol :: Candidate decisions are finite and name a real candidate` | 保持 |
| 17 | `A block is a human-routed control state` | `KEEP` | `run-protocol :: A block is a human-routed control state` | 保持 |
| 18 | `Feedback carries a finite route` | `KEEP` | `run-protocol :: Feedback carries a finite route` | 保持 |
| 19 | `Research results are recorded with provenance` | `KEEP` | `run-protocol :: Public research runs only from an approved frozen batch with provenance` | 吸收 #29（approved frozen batch）与 #66（非对象 `plan.json` fail-closed） |
| 20 | `The case compass is derived` | `KEEP` | `run-protocol :: Case compass, entry skill, and bounded entry are derived from state` | 吸收 #21（entry skill 解析）、#23（bounded entry）、#56（compass 展示 posture） |
| 21 | `The entry skill resolves from the case state` | `FOLD` | `run-protocol :: Case compass, entry skill, and bounded entry are derived from state` | 合并到 #20 |
| 22 | `The H0 question is the cover question` | `FOLD` | `run-protocol :: H0 writes a confirmed frame and verbatim question` | 合并到 #9 |
| 23 | `The case entry is bounded` | `FOLD` | `run-protocol :: Case compass, entry skill, and bounded entry are derived from state` | 合并到 #20 |
| 24 | `The run-set view uses case language` | `MOVE` | `case-lifecycle :: Run-set listing and derived index use case language without selecting a latest` | 合并到 `case-lifecycle` |
| 25 | `The run-set index is manual and derived` | `MOVE` | `case-lifecycle :: Run-set listing and derived index use case language without selecting a latest` | 合并到 `case-lifecycle` |
| 26 | `bsim calc reads only numeric basis values` | `MOVE` | `scenario-model :: Deterministic calculator validates numeric Basis inputs` | 与 #70 一起移入 `scenario-model` |
| 27 | `A run's identity record is write-once` | `MOVE` | `case-lifecycle :: A run's identity record is write-once` | 移入 `case-lifecycle` |
| 28 | `A current run's rerun is a material iteration` | `MOVE` | `case-lifecycle :: Rerun executes an atomic material iteration with collision rollback` | 合并 #28 + #65 + #71（终结 3 条重复 rerun 需求） |
| 29 | `Current research is one approved, frozen batch` | `FOLD` | `run-protocol :: Public research runs only from an approved frozen batch with provenance` | 合并到 #19 |
| 30 | `A run records and enforces its agent pack` | `MOVE` | `case-lifecycle :: A case records its agent pack and migrates or accepts compat explicitly` | 合并 #30 + #34 + #35 |
| 31 | `A case entry and discovery are relocatable` | `MOVE` | `case-lifecycle :: Case entry and discovery are relocatable outside DSH-owned roots` | 合并 #31 + #36 |
| 32 | `A closed run is unpublished until publish` | `MOVE` | `run-evidence :: Closed runs publish only after present via log or portable receipt` | 合并 #32 + #33 |
| 33 | `Publish accepts a portable present receipt` | `MOVE` | `run-evidence :: Closed runs publish only after present via log or portable receipt` | 合并到 #32 |
| 34 | `A case continues under a compatible pack by explicit acceptance` | `MOVE` | `case-lifecycle :: A case records its agent pack and migrates or accepts compat explicitly` | 合并到 #30 |
| 35 | `A case migrates by copy-forward` | `MOVE` | `case-lifecycle :: A case records its agent pack and migrates or accepts compat explicitly` | 合并到 #30 |
| 36 | `A case cannot be created inside a DSH-owned root` | `MOVE` | `case-lifecycle :: Case entry and discovery are relocatable outside DSH-owned roots` | 合并到 #31 |
| 37 | `Session-log access uses one supported-generation adapter` | `MOVE` | `run-evidence :: Session-log adapter reads supported generations safely and skips corrupt JSONL rows` | 合并 #37 + #69 |
| 38 | `The trace gate identifies a Lead run without prompt prose` | `MOVE` | `run-evidence :: Trace projection identifies Lead preset and child sessions with portable paths` | 合并 #38 + #43 + #44 + #49 |
| 39 | `Export writes a verifiable case package` | `MOVE` | `case-lifecycle :: Export and import transfer verifiable cases without DSH session logs or pointers` | 合并 #39 + #40 + #59 + #75 |
| 40 | `Import verifies a package and creates a new case` | `MOVE` | `case-lifecycle :: Export and import transfer verifiable cases without DSH session logs or pointers` | 合并到 #39 |
| 41 | `Archive, restore, and purge are explicit lifecycle commands` | `MOVE` | `case-lifecycle :: Archive, restore, and purge are explicit real-directory operations` | 合并 #41 + #58 |
| 42 | `A frozen BP copy names its source` | `FOLD` | `run-protocol :: BP and Basis are frozen with source provenance and digest fail-closed` | 合并到 #3 |
| 43 | `Persisted case evidence carries portable paths` | `MOVE` | `run-evidence :: Trace projection identifies Lead preset and child sessions with portable paths` | 合并到 #38 |
| 44 | `The effective agent preset is the last selection event` | `MOVE` | `run-evidence :: Trace projection identifies Lead preset and child sessions with portable paths` | 合并到 #38 |
| 45 | `User-facing run output follows the case language` | `MOVE` | `agent-orchestration :: User-facing run output follows the case delivery language` | 模型提示词/输出规范归入 `agent-orchestration` |
| 46 | `Each completed phase ends with a five-line executive brief` | `MOVE` | `agent-orchestration :: Phase summaries and human checkpoints follow structured interaction cards` | 合并 #46 + #47 移入 `agent-orchestration` |
| 47 | `Each human checkpoint is one decision card` | `MOVE` | `agent-orchestration :: Phase summaries and human checkpoints follow structured interaction cards` | 合并到 #46 |
| 48 | `A closed run keeps a frozen trace summary` | `MOVE` | `run-evidence :: A closed run keeps a frozen trace summary` | 移入 `run-evidence` |
| 49 | `The trace projection reports child sessions` | `MOVE` | `run-evidence :: Trace projection identifies Lead preset and child sessions with portable paths` | 合并到 #38 |
| 50 | `Full runs use fixed subagent roles` | `MOVE` | `agent-orchestration :: Full runs delegate through fixed subagent roles with isolated tool faces` | 移入 `agent-orchestration` |
| 51 | `A run has one durable goal` | `MOVE` | `agent-orchestration :: Lead maintains one durable run goal that yields at human checkpoints` | 合并 #51 + #52 移入 `agent-orchestration` |
| 52 | `The run goal yields at every human checkpoint` | `MOVE` | `agent-orchestration :: Lead maintains one durable run goal that yields at human checkpoints` | 合并到 #51 |
| 53 | `A case records its delivery language` | `KEEP` | `run-protocol :: A case records its delivery language` | 保持 |
| 54 | `A v11 run declares a run posture` | `KEEP` | `run-protocol :: A run declares a closed-enum run posture` | 去 `v11` 时代前缀，吸收 #55 |
| 55 | `Run posture values are closed enums` | `FOLD` | `run-protocol :: A run declares a closed-enum run posture` | 合并到 #54 |
| 56 | `The compass names the run posture` | `FOLD` | `run-protocol :: Case compass, entry skill, and bounded entry are derived from state` | 合并到 #20 |
| 57 | `H0 creates the case from the BP it read` | `MOVE` | `agent-orchestration :: Start skill binds cwd and creates the case from the read BP at H0` | 属 `start/SKILL.md` 编排协议，移入 `agent-orchestration` |
| 58 | `The archive move is a real-directory operation` | `MOVE` | `case-lifecycle :: Archive, restore, and purge are explicit real-directory operations` | 合并到 #41 |
| 59 | `An imported case carries no foreign session pointer` | `MOVE` | `case-lifecycle :: Export and import transfer verifiable cases without DSH session logs or pointers` | 合并到 #39 |
| 60 | `Case-domain commands and helpers read and write through contained channels` | `MOVE` | `case-lifecycle :: Case operations use contained I/O channels and reject invalid paths` | 合并 #60 + #61 + #74 |
| 61 | `Case lifecycle moves, identity transfers, and external outputs use shared operation skeletons` | `MOVE` | `case-lifecycle :: Case operations use contained I/O channels and reject invalid paths` | 合并到 #60（去内部骨架名） |
| 62 | `Case and JSON readers return discriminated ReadResult states without swallowing escapes` | `EVICT` | `CHARTER §12` + `src/lib/read.mjs` | 内部返回类型实现细节 |
| 63 | `Core boundary modules declare nullable signatures, branded path types, and exhaustive switches` | `EVICT` | `checks/gates/static-shapes.mjs` | 内部 TS/JSDoc 编码规范 |
| 64 | `State mutation commits state.json and derived CURRENT.md atomically` | `FOLD` | `run-protocol :: state.json has one atomic writer with bounded lock wait` | 合并到 #2 |
| 65 | `Rerun directory rotation rejects target collisions and rolls back partial moves` | `MOVE` | `case-lifecycle :: Rerun executes an atomic material iteration with collision rollback` | 合并到 #28 |
| 66 | `HITL web egress guard fails closed on non-object research/plan.json` | `FOLD` | `run-protocol :: Public research runs only from an approved frozen batch with provenance` | 合并到 #19 |
| 67 | `Calc, research, and archive import readers reject non-object JSON explicitly` | `MOVE` | `case-lifecycle :: CLI commands report missing, unreadable, malformed, or non-object artifacts by name` | 合并 #67 + #76 + #77 |
| 68 | `Basis digest calculation fails closed on corrupt state or non-object sources ledger` | `FOLD` | `run-protocol :: BP and Basis are frozen with source provenance and digest fail-closed` | 合并到 #3 |
| 69 | `Session log streaming readers skip non-object JSONL rows without crashing` | `MOVE` | `run-evidence :: Session-log adapter reads supported generations safely and skips corrupt JSONL rows` | 合并到 #37 |
| 70 | `Formula calculation accepts only finite numbers and non-empty numeric strings` | `MOVE` | `scenario-model :: Deterministic calculator validates numeric Basis inputs` | 移入 `scenario-model` |
| 71 | `A rerun commits as one transaction` | `MOVE` | `case-lifecycle :: Rerun executes an atomic material iteration with collision rollback` | 合并到 #28 |
| 72 | `init refuses a question that would break RUN.md structure` | `FOLD` | `run-protocol :: H0 writes a confirmed frame and verbatim question` | 合并到 #9 |
| 73 | `A decision id is issued once and never reused` | `FOLD` | `run-protocol :: Decisions carry provenance, unique ids, and machine-first ordering` | 合并到 #5 |
| 74 | `A path target is a string without NUL` | `MOVE` | `case-lifecycle :: Case operations use contained I/O channels and reject invalid paths` | 合并到 #60 |
| 75 | `A case archive excludes DSH session logs` | `MOVE` | `case-lifecycle :: Export and import transfer verifiable cases without DSH session logs or pointers` | 合并到 #39 |
| 76 | `A CLI command refuses a malformed flag or a wrong-kind artifact by name` | `MOVE` | `case-lifecycle :: CLI commands report missing, unreadable, malformed, or non-object artifacts by name` | 合并到 #67 |
| 77 | `A command names a missing or unreadable artifact` | `MOVE` | `case-lifecycle :: CLI commands report missing, unreadable, malformed, or non-object artifacts by name` | 合并到 #67 |
| 78 | `A machine fact precedes the user note in a decision row` | `FOLD` | `run-protocol :: Decisions carry provenance, unique ids, and machine-first ordering` | 合并到 #5 |
| 79 | `An accepted question reads back verbatim` | `FOLD` | `run-protocol :: H0 writes a confirmed frame and verbatim question` | 合并到 #9 |
| 80 | `Multi-role trajectory diagnosis analyzes a run's session tree read-only from its bucket or a DSH export ZIP` | `MOVE` | `run-evidence :: Trajectory diagnosis analyzes a run's session tree read-only` | 移入 `run-evidence` |
| 81 | `A writer's lock wait is a deployable budget` | `FOLD` | `run-protocol :: state.json has one atomic writer with bounded lock wait` | 合并到 #2 |
| 82 | `A malformed wait budget is refused before the writer waits` | `FOLD` | `run-protocol :: state.json has one atomic writer with bounded lock wait` | 合并到 #2 |

### 13. `cockpit`（77 → 19，全部剥离 React/CSS 内部符号，无损保留全部外部行为场景）

| # | 原 Requirement 标题 | 动作 | 目标域 :: 目标 Requirement | 说明 |
|---:|---|---|---|---|
| 1 | `The cockpit reads one host projection` | `KEEP` | `cockpit :: Single host projection store stays read-only and race-safe` | 吸收 #15（无案为空非报错）、#23（无订阅停轮询）、#45（文件变更失效与最小宿主降级）、#46（忽略无关单案） |
| 2 | `The client tab is read-only and session-local` | `KEEP` | `cockpit :: Unified right-sidebar tab is read-only, discoverable, and session-local` | 吸收 #3（Start 入口与下一 HITL）、#34（容错空 settings/readiness）、#44（原生命令/快捷键/一次性自动展开）、#59（等待 surface adopt 后消费一次展开） |
| 3 | `The cockpit tab is discoverable and names the next HITL` | `FOLD` | `cockpit :: Unified right-sidebar tab is read-only, discoverable, and session-local` | 合并到 #2 |
| 4 | `The client registers one Decision view` | `KEEP` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 吸收 #11（可信度行）、#13（反方/缺口/下一步）、#25（不可读 brief 显式命名）、#51（货币 `$` 渲染保真）、#67（未就绪 brief 人类缺口与草稿 CTA）、#72（H1/H2 待决高亮） |
| 5 | `The client identifies the pack in the sidebar` | `KEEP` | `cockpit :: Client uses DSH native primitives, brand identity, and accessible responsive layout` | 吸收 #41（DSH 原生原语与令牌降级）、#52（视图间不重叠遮挡）、#54（窄栏/390px 响应不溢出）、#56（浮层 Escape/外部点击关闭）、#64（窄分栏单行 tab 与简洁标题） |
| 6 | `Every cockpit string is bilingual and key-complete` | `KEEP` | `cockpit :: Every cockpit string is bilingual and key-complete` | 保持（受 `CHARTER §10` 保护） |
| 7 | `The cockpit has a cases home` | `KEEP` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 吸收 #14（按经理待办分组）、#28（不可读行报错）、#31/#36（标记当前绑定案）、#33（不可读 runs 一致报错）、#50（按路径预览）、#53（键盘可达与 Escape）、#57（空态目录选择器恢复）、#63（区分 `DECISIONS.md` 与 `state.json` 损坏） |
| 8 | `A newly created case opens its own empty state` | `KEEP` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 吸收 #16（绑定本会话建案）、#19（统一入口：新会话+粘贴 BP）、#29（只读临时 viewer）、#30/#60（淘汰旧空白 viewer）、#35（非 JSON 错误回退 HTTP 状态）、#49（复用活跃已绑会话） |
| 9 | `The cockpit projects a bounded process document` | `KEEP` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 吸收 #10（只读不轮询）、#12（折叠门禁细节）、#26（已结有 FINAL 展示已交付）、#37/#38/#40（不可读产物降级与门禁词表）、#61（blocked 仅挂活跃阶段）、#62（未结保持待定 + 不可用子代理禁用）、#73（后续 advance 清除已覆盖的旧失败）、#74（识别 bare-UUID 子会话） |
| 10 | `The process tab is read-only and auditable` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 11 | `The cockpit derives one reliability line from case evidence` | `FOLD` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 合并到 #4 |
| 12 | `The process tab narrates phases and folds gate detail` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 13 | `The decision brief carries the countercase, gaps, and the next step` | `FOLD` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 合并到 #4 |
| 14 | `The cases home groups cases by what the manager must do` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 15 | `A session without a case reads as empty, not as an error` | `FOLD` | `cockpit :: Single host projection store stays read-only and race-safe` | 合并到 #1 |
| 16 | `The client binds the run created by its session` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 17 | `The run settings page is a right-sidebar page` | `KEEP` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 吸收 #18（单工作区文件）、#20（posture 词表）、#21（Composer 节奏入口）、#22（串行写与恢复）、#32（拒符号链接/非对象 JSON）、#39（先校验再归一化） |
| 18 | `Run settings persist as one workspace file` | `FOLD` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 合并到 #17 |
| 19 | `The client offers one entry: a new session plus a pasted BP` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 20 | `Run settings resolve to one posture vocabulary` | `FOLD` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 合并到 #17 |
| 21 | `The composer settings entry names the current pace` | `FOLD` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 合并到 #17 |
| 22 | `Run settings writes serialize and recover` | `FOLD` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 合并到 #17 |
| 23 | `The cockpit stops polling when no subscriber remains` | `FOLD` | `cockpit :: Single host projection store stays read-only and race-safe` | 合并到 #1 |
| 24 | `The FINAL read route serves a regular file inside the case` | `KEEP` | `cockpit :: FINAL route and native document previews stay contained and consistent` | 吸收 #27（所有 FINAL 消费方结论一致）、#42（DSH 原生文档预览）、#55（缺失/符号链接阻断不进预览） |
| 25 | `An unreadable brief is named as unreadable` | `FOLD` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 合并到 #4 |
| 26 | `A closed run with FINAL is summarized as delivered` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 27 | `Every FINAL consumer gives the same answer` | `FOLD` | `cockpit :: FINAL route and native document previews stay contained and consistent` | 合并到 #24 |
| 28 | `An unreadable case row is named on its card` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 29 | `The Cases page opens a transient viewer session` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 30 | `A read-only open retires prior blank viewers` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 31 | `The cases home marks the run its session is bound to` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 32 | `Workspace run-settings reader rejects symlinks and non-object JSON` | `FOLD` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 合并到 #17 |
| 33 | `Cockpit cases reader refuses unreadable runs directories consistently with bsim list` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 34 | `Cockpit surface tabs tolerate null settings and null readiness without crashing` | `FOLD` | `cockpit :: Unified right-sidebar tab is read-only, discoverable, and session-local` | 合并到 #2 |
| 35 | `Client case actions fall back to HTTP status on non-JSON error responses` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 36 | `Cases marks the effectively bound run` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 37 | `A cockpit document degrades an unreadable artifact` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 38 | `The cockpit buckets a verdict through the gate vocabulary` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 39 | `A settings POST is validated before it is normalized` | `FOLD` | `cockpit :: Run settings validate, serialize, persist per workspace, and resolve to posture` | 合并到 #17 |
| 40 | `A process step's state is derived from its artifact kind` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 41 | `The client uses DSH native primitives and token hierarchy with graceful fallback` | `FOLD` | `cockpit :: Client uses DSH native primitives, brand identity, and accessible responsive layout` | 合并到 #5 |
| 42 | `The cockpit opens FINAL and case evidence in DSH native document preview` | `FOLD` | `cockpit :: FINAL route and native document previews stay contained and consistent` | 合并到 #24 |
| 43 | `The cockpit renders read-only ambient conversation perception slots and stays silent on non-BizSim sessions` | `KEEP` | `cockpit :: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions` | 吸收 #48（被动缓存响应式更新）与 #58（仅最新 turn 渲染交付卡片） |
| 44 | `The cockpit integrates native commands, shortcuts, quick-pace menu, and one-shot right-sidebar auto-open` | `FOLD` | `cockpit :: Unified right-sidebar tab is read-only, discoverable, and session-local` | 合并到 #2 |
| 45 | `The cockpit invalidates projections on workspace file events and degrades cleanly on minimal hosts` | `FOLD` | `cockpit :: Single host projection store stays read-only and race-safe` | 合并到 #1 |
| 46 | `Session-scoped cockpit projection ignores unrelated single runs` | `FOLD` | `cockpit :: Single host projection store stays read-only and race-safe` | 合并到 #1 |
| 47 | `DSH internal default workspace does not surface a run-settings read failure` | `KEEP` | `cockpit :: Default BizSim workspace supports settings while generic default workspace offers one-click switch` | 吸收 #75（`default-bsim-workspace` 启用设置与一键切换）与 #76（按钮文案反映配置的自定义目录名） |
| 48 | `Session row ambient slots reactively subscribe to the passive projection cache` | `FOLD` | `cockpit :: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions` | 合并到 #43 |
| 49 | `Opening a case from Cases reuses a live non-blank linked session and activates BizSim once` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 50 | `Cases detail preview loads by selected run path and surfaces projection errors` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 51 | `DshMarkdown escapes currency dollar signs before host MarkdownText handoff` | `FOLD` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 合并到 #4（去掉内部组件名 `DshMarkdown`） |
| 52 | `DecisionView suppresses CaseProgressDock and SURFACE_CSS prevents dock translucency overlap` | `FOLD` | `cockpit :: Client uses DSH native primitives, brand identity, and accessible responsive layout` | 合并到 #5（去掉 `SURFACE_CSS`/`CaseProgressDock`） |
| 53 | `Cases cards are keyboard-focusable and Escape dismisses the preview regardless of focus` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 54 | `Cockpit responsive stylesheet prevents button wrap, narrow search truncation, sticky footer clipping, and mobile overflow` | `FOLD` | `cockpit :: Client uses DSH native primitives, brand identity, and accessible responsive layout` | 合并到 #5 |
| 55 | `FinalLink omits missing and symlink-blocked FINAL deliverables from native preview` | `FOLD` | `cockpit :: FINAL route and native document previews stay contained and consistent` | 合并到 #24（去掉 `FinalLink`） |
| 56 | `Floating cockpit popovers dismiss on Escape and outside pointerdown` | `FOLD` | `cockpit :: Client uses DSH native primitives, brand identity, and accessible responsive layout` | 合并到 #5 |
| 57 | `Cases empty-state project picker shows selection copy and recovers from stalled pickers` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7 |
| 58 | `DeliverableTurnCard renders only for the latest turn in a session` | `FOLD` | `cockpit :: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions` | 合并到 #43（去掉 `DeliverableTurnCard`/`useEffect`） |
| 59 | `Right-sidebar auto-open waits for surface adoption before consuming its one-shot token` | `FOLD` | `cockpit :: Unified right-sidebar tab is read-only, discoverable, and session-local` | 合并到 #2（去掉内部函数名） |
| 60 | `New session creation retires prior run-bound blank viewer sessions` | `FOLD` | `cockpit :: Case session binding, viewer retirement, and new-case entry stay isolated` | 合并到 #8 |
| 61 | `Process blocked exception attaches only to the active blocked phase` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 62 | `Unclosed phases stay pending summary and unavailable subagents surface a disabled state` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 63 | `CaseCard attributes unreadable DECISIONS.md errors to DECISIONS.md rather than state.json` | `FOLD` | `cockpit :: Cases hub lists, groups, previews, and opens cases read-only` | 合并到 #7（去掉 `CaseCard`） |
| 64 | `Narrow split-pane SegmentedTabs stay single-line and SurfaceHeader preserves short titles` | `FOLD` | `cockpit :: Client uses DSH native primitives, brand identity, and accessible responsive layout` | 合并到 #5（去掉内部 CSS/组件名） |
| 65 | `Client activation avoids un-injected Cordis proxy property reads and marks AskOptions fold toggles with aria-expanded` | `KEEP` | `cockpit :: Client plugin activates safely on strict Cordis contexts and cleans up on dispose` | 吸收 #66（fiber dispose 重置缓存 + 仅导出 `{ apply, inject }`）；`aria-expanded` 归入 #5 无障碍场景 |
| 66 | `Disposing the client plugin fiber resets module caches and the client bundle exports only apply and inject` | `FOLD` | `cockpit :: Client plugin activates safely on strict Cordis contexts and cleans up on dispose` | 合并到 #65 |
| 67 | `Not-ready brief explains human gaps and folds technical schema fields` | `FOLD` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 合并到 #4 |
| 68 | `Studio projection serves bounded read-only decision visuals` | `KEEP` | `cockpit :: Studio projection serves bounded read-only visuals with readable labels` | 吸收 #77（推导可读 basis label、清理 scenario Markdown 标记） |
| 69 | `Decision Studio renders token-native visuals, HoverCard provenance, and isomorphic read-only What-If` | `KEEP` | `cockpit :: Decision Studio renders evidence visuals, provenance hover, and read-only What-If` | 去掉内部组件名，保留同构 5 公式与 draft-only 约束 |
| 70 | `Live Expert Room renders role-specific subagent tool views` | `KEEP` | `cockpit :: Live Expert Room renders role-specific subagent tool views` | 保持（去掉内部组件名） |
| 71 | `Blank Lead sessions show dismissible draft-only Quickstart dock and case documents expose scoped actions` | `KEEP` | `cockpit :: Blank Lead Quickstart dock and case document actions stay scoped and draft-only` | 保持（去掉内部组件名） |
| 72 | `Pending H1 and H2 ask states highlight brief decision sections` | `FOLD` | `cockpit :: Decision view and brief surface present evidence, countercase, and HITL cues` | 合并到 #4 |
| 73 | `Process projection clears superseded check failures after covering advance passes` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 74 | `Process subagents and session-log lookup discover bare-UUID DSH child sessions` | `FOLD` | `cockpit :: Process projection narrates phases, gate state, and child subagents read-only` | 合并到 #9 |
| 75 | `Cockpit enables settings in default-bsim-workspace and offers one-click switch from DSH default-workspace` | `FOLD` | `cockpit :: Default BizSim workspace supports settings while generic default workspace offers one-click switch` | 合并到 #47 |
| 76 | `Cockpit switch actions reflect the profile-configured default workspace name` | `FOLD` | `cockpit :: Default BizSim workspace supports settings while generic default workspace offers one-click switch` | 合并到 #47 |
| 77 | `Cockpit Studio derives readable basis labels and strips scenario Markdown syntax` | `FOLD` | `cockpit :: Studio projection serves bounded read-only visuals with readable labels` | 合并到 #68 |

---

## 五、Issue 4 补盲清单：`agent-orchestration`（补齐 DSH 模型可见面）

除从 `distribution`（#16, #19, #21）和 `run-protocol`（#45, #46, #47, #50, #51, #52, #57）迁入的 **7 条**基础契约外，Issue 4 将通过全新 OpenSpec 标准 `delta + archive` 补齐当前缺失的 **2 条**模型可见面核心契约：

1. **子代理单向协作与写权限边界**（覆盖 `presets/{lead,analyst,critic,panelist,validator}` + `skills/simulate/SKILL.md` + `reference/OPERATIONS.md`）：Lead 单向 `send_message`、禁止 `bash sleep` 轮询、子角色无 shell（仅 Lead 持 `bash`/`web`）、`validator` 独立负责 `VALIDATE.md` 且禁止读 `EXECUTE.md` 推理过程。
2. **案件手册与模板自包含及闭环校验**（覆盖 `scaffold/AGENTS.md` + `scaffold/templates/run/**` + `skills/*/SKILL.md`）：模型可见手册仅引用案件本地或已安装包资源（无仓内路径泄漏），Skill 中声明的阶段推进命令、门禁名、模板必需章节与 `src/lib/` 导出保持 100% 机校一致，且核心多轮行为锚定到无 key `dsh-llm-replay` / L3.5 `probe:eval`。

---

## 六、重基线（Issue 3）受影响锚点与文件清单

| 影响类别 | 具体文件 | 同步方式 |
|---|---|---|
| 能力映射表 / Catalog | `openspec/methods/issues-to-openspec.md`、`checks/gates/process.mjs` | 新增 `agent-orchestration`、`case-lifecycle`、`run-evidence` 行，保持 1:1 校验 |
| 需求→证明追溯表 | `docs/reference/spec-trace.md`、`tests/contracts/spec-trace.spec.mjs` | 按新 ~142 条重写 1:1 映射；删除 `run-protocol-map` 专属断言 |
| 退休补丁索引 | `run-protocol-map.md`（原 `docs/reference/`） | 删除并清理 `docs/README.md`、`docs/reference/spec-trace.md`、`openspec/triggers.md`（关闭 `T-017`）等链接 |
| 归档状态与债务 | `openspec/changes/archive/STATUS.md` | 修正 `v10`→`v11` / `v7..v11`，结清 `Current-spec debt` |
| 决策登记 | `docs/reference/decisions.md`、`docs/reference/decision-homes.md` | 新增重基线 `D<n>`；核对 `decision-homes.md` 中指向 `run-protocol` 的 9 条，若有迁至 `case-lifecycle`/`run-evidence` 的同步更新 |
| 合约测试 | `tests/contracts/{authority,engine-range-authority,doc-contract}.spec.mjs`、`tests/lib/cockpit/retired-entry-carrier.e2e.mjs` | 方案 A 下 12 个旧路径不变，仅确认文字锚点（如 `current run_schema_version (v11)`、`engines.dsh`、submodule 声明）保持命中 |
| 临时棘轮清理 | `checks/gates/openspec.mjs` | 删除 Issue 2 为未清洗存量挂的临时容量/污染基线棘轮，进入全仓硬上限状态 |
