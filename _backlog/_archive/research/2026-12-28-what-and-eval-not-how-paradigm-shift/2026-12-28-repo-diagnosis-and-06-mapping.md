---
topic: what-and-eval-not-how-paradigm-shift
intent: 记录 HEAD（252bcdd9）全仓 AST 依赖图与四桶代码解剖、32 道门禁与 85.7K 元机器切分、443 测试真实 Seam 耦合审计、vendor/dsh 443 包原生能力对照，以及 Matt Pocock（06 + 01–05 + 上游 skills）完整映射与 6 项已知局限
---

# 全仓深度法医台账（HEAD `252bcdd9`）与 Matt Pocock 完整映射

> 基线：`252bcdd92890af1c543b885d6dba0580f2cc12f7`（`2026-12-28`，创库 68 天：`2026-10-21` → `2026-12-28`，**3,234 次提交**：`2026-10`: 302、`2026-11`: 1,364、`2026-12`: 1,568）。全部计数均基于当前 `HEAD` 实时 TypeScript AST / 文件系统 / git 核查，不沿用历史过期快照。
> 配套活文档：[what-and-eval-not-how-paradigm-shift.md](what-and-eval-not-how-paradigm-shift.md)；真模型 transcript 尸检：[2026-12-28-live-eval-transcript-autopsy.md](2026-12-28-live-eval-transcript-autopsy.md)。

## 1. `packages/bizsim-pack/src/` 实时 AST 依赖图与四桶 100% 解剖

### 1.1 总量与四桶划分（170 个 TS/TSX 文件，67,905 LOC，零漏零重）

另计：`packages/bizsim-pack/scripts/` 共 30 个 TS 文件 / 4,795 LOC（含手写 YAML 编辑 `scripts/bsim/profile-patch.ts` 262 行）；`presets/` 17 文件 / 702 行（`snapshots/surface/assembled.json` 计 `patchBytes = 16,436 B`、`skillCatalogBytes = 1,853 B`、`skillBodyBytes = 34,706 B`）；`scaffold/` 54 文件 / 1,430 行。

| 桶 | 文件数 | LOC | 占比 | 代表构成 |
|---|---:|---:|---:|---|
| **(a) 手写格式 / 语法解析器** | **12** | **9,600** | **14.1%** | `lib/shell.ts` (2,809)、`lib/ingest-pdf.ts` (1,637)、`lib/session-log.ts` (1,081)、`lib/ingest-ooxml.ts` (897)、`lib/ingest.ts` (873)、`lib/document.ts` (862)、`shared/ingest-contract.ts` (540)、`host/credentials.ts` (301)、`lib/case-tar.ts` (258)、`lib/ingest-zip.ts` (158)、`lib/md.ts` (125)、`lib/parse-budget.ts` (59) |
| **(b) Markdown-as-DB 门禁、渲染、账本与轨迹** | **47** | **15,611** | **23.0%** | `lib/gates/*`+`check.ts`+`gate-hints.ts` (21 / 4,619L)；`brief*`/render/`ledger`/`digest`/`posture`/`compat`/export (20 / 7,231L)；receipts/`tamper-audit`/`trace`/`trajectory-diagnose` (6 / 3,761L，其中 `trajectory-diagnose.ts` 1,472L) |
| **(c) 业务 / 推演内核 + 状态 / Case IO** | **32** | **11,390** | **16.8%** | **纯推演数学/方法仅 12 文件 / 3,753 LOC（占 `src/` 仅 5.5%）**；状态/决策/导航/publish/contracts (8 / 3,637L)；生命周期与受控 IO (`init`/`case-*`/`paths`/`read`/`write`/`value`, 12 / 4,000L) |
| **(d) Host / HITL / Cockpit / Client 胶水** | **79** | **31,304** | **46.1%** | `client/*` (55 / 18,857L，占 27.8%)；`cockpit/*` (9 / 4,809L)；`index.ts`+`host/*` 不含 `credentials.ts` (12 / 5,268L)；`hitl/*` (`answers.ts` 100、`egress.ts` 1,582、`role-guard.ts` 688 → 2,370L) |
| **合计** | **170** | **67,905** | **100.0%** | 完整精确划分 |

### 1.2 实时静态导入图、SCC 重大突破与逆向边

- **边总数**（排除 5 条 `.css` 导入；0 动态 `import()`）：**991 条 value 边** | **1,070 条全静态边**（含 `import type`）。
- **强连通分量（SCC > 1）**：
  - **Value-only（3 个）**：① **`src/lib/` 38 文件大环**；② `host/ask-receipts.ts` ↔ `host/session-link.ts`；③ `host/retry-breaker.ts` ↔ `host/typed-tools.ts`。
  - **全静态含 `import type`（4 个）**：① **`src/lib/` 42 文件大环**；② 上述两个 2 文件 host 环；③ `cockpit/projection.ts` ↔ `cockpit/projection-enrichment.ts`（单向 type 返边）。
- **一刀破环突破**：38 文件 `lib/` value 大环的**唯一根因回边**是 `packages/bizsim-pack/src/lib/state.ts:3`（`import { deriveCompass } from './navigation.ts'`，仅在 `state.ts:598` 与 `state.ts:636` 调用）。切断这一条依赖即可让整个 **38 文件 value SCC 坍缩为 1 个 2 文件小环**（`lib/gates/read-state.ts` ↔ `lib/gates/record.ts`）；全静态 42 文件 SCC 也坍缩为 `gate-data/read-state/record`（3 文件）+ `check/gates/plan`（2 文件）。
- **顶层目录反向边（`lib → host/cockpit/hitl`）**：全仓仅 **4 条边 / 2 个文件**（零 `shared → non-shared`，零 `client → server`）：
  - `packages/bizsim-pack/src/lib/tamper-audit.ts:2` → `../host/trace-log.ts`
  - `packages/bizsim-pack/src/lib/trajectory-diagnose.ts:5` → `../cockpit/process.ts`
  - `packages/bizsim-pack/src/lib/trajectory-diagnose.ts:6` → `../cockpit/studio.ts`
  - `packages/bizsim-pack/src/lib/trajectory-diagnose.ts:17` → `../host/trace-log.ts`
- **30 天最高 Churn（`git log --follow --since=2026-11-28`）**：`hitl/egress.ts` (46)、`lib/state.ts` (33)、`lib/gates/panel.ts` (29)、`cockpit/routes.ts` (28)、`host/workspace.ts` (28)、`lib/shell.ts` (28)、`lib/ledger.ts` (27)、`cockpit/projection.ts` (26)、`shared/contracts.ts` (26)。
- **`R-060` 预算漂移与 `brief.ts` 假门面**：
  - `openspec/rejected/run.md` `R-060` 立项时记录静态围栏三文件合计 4,150 行（`shell.ts` 1,834 行）；当前 `HEAD` 已涨至 **5,079 行（+929 行）**：`packages/bizsim-pack/src/lib/shell.ts` **2,809** + `packages/bizsim-pack/src/hitl/egress.ts` **1,582** + `packages/bizsim-pack/src/hitl/role-guard.ts` **688**。`egress.ts` 仍从 `shell.ts` 导入 8 个导出项。
  - `packages/bizsim-pack/src/lib/brief.ts`（36 行 re-export 门面）在 `src/` 仅 4 个调用方，而 `brief-core.ts` 被 11 个 `src/` 文件绕过门面直连。

---

## 2. 元治理与工具机器解剖（301 文件 / 85,663 LOC = 产品 `src/` 的 1.26 倍）

### 2.1 `GATE_LIST` 32 道门禁二分法（`checks/gates/index.ts`）

- **A 桶 · 产品 / 运行态护栏（18 / 32）**：`vendor`、`pack`、`pack-artifact`、`pack-install`、`surface-source`、`workspace`、`host-boundary`、`static-shapes`、`node-next-types`、`complexity`、`baseline-guard`、`dup`、`lint`、`verify-no-unknown-casts`、`verify-plugin-entry-exports`、`verify-client-domain-graph`、**`document-only`**（1,349 行，名字像文档门禁，实为 CHARTER §12 核心 AST 产品护栏）、`release`。
- **B 桶 · 流程 / 文档 / Backlog 自治理（14 / 32）**：`root`、`terms`、`process`、`dev-isolation`（混合：护 `tools/` 不碰 `~/.dsh` 与 `3080`，同时查文档标题）、`dev-parity`、`hygiene`、`export-jsdoc`（740 行）、`language-discipline`、`docs-links`、`readme-limitations`、`doc-maps`、`surface`（659 行）、`rejected`（491 行）、**`openspec`**（2,154 行，仅约 7 项护产品/收据/seam proof，其余为模板字段与账本形状）。

| 目录 | A 桶：产品 / 运行态护栏 | B 桶：纯流程 / 文档自治理 | 合计 |
|---|---:|---:|---:|
| `checks/` | 58 文件 / 14,440 LOC (68.3%) | 22 文件 / 6,688 LOC (31.7%) | **80 文件 / 21,128 LOC** |
| `tools/` | 29 文件 / 5,884 LOC (36.9%) | 24 文件 / 10,071 LOC (63.1%) | **53 文件 / 15,955 LOC** |
| `probes/` | 32 文件 / 16,549 LOC (86.7%) | 10 文件 / 2,538 LOC (13.3%) | **42 文件 / 19,087 LOC** |
| `tests/checks/` | 82 文件 / 14,585 LOC (49.5%) | 44 文件 / 14,908 LOC (50.5%) | **126 文件 / 29,493 LOC** |
| **合计** | **201 文件 / 51,458 LOC (60.1%)** | **100 文件 / 34,205 LOC (39.9%)** | **301 文件 / 85,663 LOC** |

> **比例刺痛点**：仅 **B 桶纯流程自治理（34,205 LOC）** 就已相当于整个产品 `src/`（67,905 LOC）的 **50.4%**，更是产品纯推演数学内核（3,753 LOC）的 **9.1 倍**。

### 2.2 OpenSpec 模板强制力审计（`checks/gates/openspec.ts`）

- **真正护产品的检查（仅约 7 项）**：`closeoutLaneEvidenceErrors`、`skipSpecsRuntimeErrors`、`conformsToErrors`、`deltaPollutionErrors`、`mainSpecHealthErrors`、`removedRequirementErrors`、`seamProofErrors`/`proofTitleErrors`、`impactReconciliationErrors`。
- **机械强制的纯流程填表**：`proposal.md` 8 节 25+ 字段（`## 可观察断言` 仅验非占位字符串，不验 `入口` 非测试文件或 `反例` 真会红）、`design.md` 5 节 + `Checked rejected`/`Promote to` 语法、`tasks.md` 12 项 `Delivery Record`（含 rev≥4 `删除项` 非空文本检查）。
- **零机械门控的纯散文仪式**：`design.md` 的 `## Guard Decision Table`、`## UI/UX Contract`、`## Bug cluster`、`## Migration Plan`；`tasks.md` 的 `## 2. Sighting`（仅查 `- [x]`）。

### 2.3 缺陷历史分布（`pnpm probe:escape-rate -- --families`）

- **归档 OpenSpec 变更**：盘上 **52 个** + 4 个封存 epoch（508 + 63 + 51 + 51 = **673 个**）≈ **725 个**。
- **全史 Bug**：**1,195 个**（P0=125、P1=641、P2=429，P0/P1 占 64.1%）；近 30 天 **895 个**（P0/P1 占 76.9%，`2026-12-23` 单日峰值 **162 个**）。
- **Top 缺陷族**：`duplicated-rule-owner` (26)、`host-grammar-parsegap` (26)、`loose-value-coercion` (26)、`unanchored-string-match` (20)、`bilingual-numeric-strictness` (15)、`launcher-host-truth` (15)、`path-identity-noncanonical` (15)、`bounded-untrusted-parsing` (14)、`runner-gate-selection-gap` (14)、`cockpit-projection-truth` (13)、`gate-binding-omitted` (13)、`projection-writer-sync` (13)、`hostile-format-heuristic-parse` (12)、`placeholder-predicate-gap` (12)、`unreadable-collapsed-to-absent` (11)、`handwritten-yaml-rewrite` (10)。
- **盘上最近 65 个 Bug（`BUG-1151..BUG-1215`）来源**：`contract` 28、`gate` 15、`audit` 11、`toolchain` 8、`e2e` 2、`runtime` 1——**`gate`+`toolchain` 占 35.4%，真实 `runtime`+`e2e` 仅 4.6%**。

---

## 3. 443 个 TS/TSX 测试文件的真实 Seam 耦合审计（141,977 LOC）

| 桶 | 文件数 | LOC | 占比 | 实证定性 |
|---|---:|---:|---:|---|
| **(i) 真公开入口 / 运行态 Seam** | **143**（+30 helper） | **56,519**（+3,354） | **42.2%** | `entry/pack-install.entry.ts`、37 个 CLI `.e2e`/`.spec`、6 个 `dsh-whole-client-*.vitest.ts` + `dsh-slot-runtime.vitest.ts`（真 DSH `TestClient`）、`dsh-{plugin-lifecycle,loader-composition,bundle-composition,host-contracts,client-contracts,agent-loop-host}.spec.ts`、8 个 `evidence/*`、`bash-differential.e2e.ts`、`state-sequence-invariants.spec.ts`、`hostile-artifact-matrix.spec.ts`、`runGate` 门禁集、`registerCockpitRoutes` 路由集、`owner-pair-parity.spec.ts` |
| **(ii) 纯内核模块 Seam** | **29** | **11,068** | **7.8%** | `ingest.spec.ts` (2,312L)、`multi-period-cashflow.spec.ts` (1,191L)、`session-log.spec.ts`、`trajectory-diagnose.spec.ts`、`calc.spec.ts`、`publish.spec.ts`、`case-*.spec.ts`、`document.spec.ts`、`simulation-methods.spec.ts`、`transaction-matrix.spec.ts` 等 |
| **(iii) 真实耦合 / 脆测 / 叠层债** | **112**（+3 helper） | **40,482**（+1,061） | **29.3%** | **最大单笔腐化资产**：详见下方 4 子桶拆解 |
| **(iv) 元治理测试（`tests/checks/**`）** | **126** | **29,493** | **20.8%** | A 桶产品门禁测试 82 文件 / 14,585 LOC；B 桶流程官僚测试 44 文件 / 14,908 LOC（如 `openspec-flow.test.ts` 1,825L、`repo-gates.test.ts` 1,177L、`archive-change.test.ts` 927L） |
| **合计** | **443** | **141,977** | **100.0%** | 410 测试文件 + 33 helper/fixture |

### (iii) 债桶拆解（112 测试 + 3 假桩 helper = 41,543 LOC）

1. **篡改 React 19 私有内部属性的假 React 套件（20 文件 / 20,962 LOC + 3 helper 1,061 LOC = 22,023 LOC）**：
   - `tests/helpers/client-hooks.ts:9-13,167-170` 直接修改 React 内部 `__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE.H` 运行手搓 `hooksRuntime()` + `makePluginCtx`。
   - **本仓早已接入真 `@deepseek-ai/dsh-client-test-runtime`（6 个 `dsh-whole-client-*.vitest.ts`），却从未删除这 2.2 万行旧假桩**（含 `cockpit-settings-client.spec.ts` 2,612L、`cockpit-cases-client.spec.ts` 2,260L、`cockpit-studio.spec.ts` 1,910L、`cockpit-expert-onboarding.spec.ts` 1,767L、`cockpit-intake-concierge.spec.ts` 1,699L 等）。
2. **提示词 / 技能 / 文档散文正则测试（31 文件 / 5,300 LOC）**：包括 `carrier-consistency.spec.ts` (663L)、`template-skill-gate-conformance.spec.ts` (657L)、`doc-contract.spec.ts` (572L)、`presets.spec.ts` (492L)、`doc-structure.spec.ts` (410L)、`kickoff-briefing.spec.ts` (119L)、`preset-instruction-truth.spec.ts` (110L) 等。
3. **波次倾倒 `roundN-*` 文件（27 个产品文件 / 6,701 LOC；另 5 个在 `tests/checks/` 共 32 文件 / 7,658 LOC）**：按时间波次而非契约域堆积，单文件动辄 import 14–20 个内部模块（如 `round1-protocol-evidence.spec.ts` 20 个、`round1-cockpit-truth-boundaries.spec.ts` 15 个且混用 `hooksRuntime`、`round2-gate-totality.spec.ts` 14 个），与现有领域测试大量重复。
4. **私有 helper / 覆盖率凑数套件（34 文件 / 7,519 LOC）**：`defensive-coverage-client.spec.ts` (1,309L)、`drifted-host-coverage.spec.ts` (838L)、`defensive-coverage.spec.ts` (706L)、`render-and-diff-coverage.spec.ts` (522L)、`lock-internals.spec.ts` (499L)、`shell-parser-edge-cases.spec.ts` (192L) 等。

---

## 4. `vendor/dsh/` 443 包原生能力对照 vs BizSim 手写重复

- **A. 真实宿主缺口（BizSim 被迫自建）**：
  1. **工作区内子路径只读保护缺位（`T-032` / `R-060`）→ 5,079 LOC**：`vendor/dsh/packages/sandbox/sandbox/src/roots.ts:88-105`、`sandbox-local/src/profiles.ts:17-46` 与 `fs-sandbox/src/containment.ts:55-76` 仅支持粗粒度 `read-only | workspace-write | danger-full-access`，无法在可写工作区内单独把 `human/ANSWERS.json`、`state.json`、`bin/bsim`、`VALIDATE.md` 设为只读。
  2. **预设级 `ask_user_question` 超时上限缺位（`T-030` / `R-016`）**：`vendor/dsh/packages/interaction/tool-ask-user/src/timed.ts:179` 仍允许模型传入 `timeout: -1` 无限阻塞。
  3. **独立 CLI 下的 PDF/PPTX 纯文本提取**：`vendor/dsh/packages/document/office-kit/src/types.ts:44-50` 与 `tool-document/src/formats.ts:15-27,93-106` 封装 LibreOffice/Poppler（可渲染 PNG/转 doc/xls），但**不支持 `.pptx -> .txt` 且明确拒绝 `.pdf` convert**。
- **B. 受 `R-003` 零运行时依赖教条驱动的重复造轮子（约 4,800+ LOC）**：
  - `packages/bizsim-pack/scripts/bsim/profile-patch.ts`（262L 手写 YAML 编辑）↔ 宿主 `@deepseek-ai/dsh-config-editor`（389L，`yaml` + 锁 + 原子写）。
  - `packages/bizsim-pack/src/host/credentials.ts`（301L 手扫 `refs:`）↔ 宿主 `@deepseek-ai/dsh-credentials-local`（无 `listRefs()`）。
  - `packages/bizsim-pack/src/lib/session-log.ts`（1,081L）↔ 宿主 `@deepseek-ai/dsh-session-format` / `session-persistence-jsonl`。
  - `packages/bizsim-pack/src/lib/case-tar.ts` + `ingest-zip.ts`（416L）+ `ingest-pdf.ts` + `ingest-ooxml.ts`（2,534L）↔ 宿主已带 `tar` / `fflate` / `yaml` / `zod`。
  - `packages/bizsim-pack/src/lib/write.ts`（700L 同步事务）↔ 宿主 `@deepseek-ai/dsh-atomic-write`（294L 零依赖异步版）。
  - `tools/release/market-index.ts`（221L）↔ 宿主 `@deepseek-ai/dsh-plugin-market-index`（注意 `tools/` 根本不受 `R-003` 约束！）。
- **C. 已正确复用的 `vendor/dsh` 原生能力（勿误判）**：运行时 peer（`tool-subagent`、`tool-goal`、`tool-ask-user`、`agent-preset` 等）及测试底座（`dsh-client-test-runtime`、`dsh-remote-mock`、`dsh-agent-loop-testkit`、`dsh-tool-testkit`、`dsh-loader-smoke`、`dsh-session-snapshot`、`dsh-llm-replay`、`dsh-llm-mock-server`）均已正确接线。

---

## 5. Matt Pocock（`06` + `01`–`05` + 上游 `skills/`）完整映射与 6 项上游局限

### 5.1 逐条映射矩阵

| 外部条款 / 来源 | 本仓现状 | 真实缺口 | 护栏 / `R-NNN` | 判定 |
|---|---|---|---|---|
| **核心方程：锁 What/Schema/Seam/硬不变量/Eval，放局部 How**（`06/INDEX.md`） | `CHARTER.md`、`openspec/specs/` | 倒置：B 桶自治理 34.2K 行，纯数学内核仅 3.7K 行，真模型 organic 9.5% | `R-047`、`R-048`、`R-054` | **根本采纳** |
| **Design-Tree Frontier + Behavioral What + 剥离行号/步骤 HOW**（`06/what-to-build.md` + `01`） | `openspec/methods/issues-to-openspec.md` | 缺开工前 `frontier` 清空与失败路径 1:1 映射下游 Eval | — | **根本采纳** |
| **预约定公开 Seam（理想=1，附 1 行权衡）**（`06/what-to-build.md` + `03/seam-tdd.md`） | `tasks.md` 事后填 `选层理由`/`台阶` | 缺写码前由人拍板的候选 Seam 权衡；缺 Seam 时误写浅层单测 | `R-052`、`R-050` | **根本采纳** |
| **Throwaway 原型防过早焊死 Schema**（`06/what-to-build.md` + `01/throwaway-prototype.md`） | `_backlog/research/<thread>/candidates/` | 68 天内 schema 演至 `v14`，缺少易变结构先原型后入 Spec 的习惯 | `R-057` | **改造采纳** |
| **Expand → Migrate → Contract 宽重构**（`06/what-to-build.md` + `04/vertical-slicing-frontier.md`） | 已有 `v11..v14` 经验 | 正好用于分批无痛退役 22,023 LOC 假 React 套件与解耦 SCC | `R-049`、`R-028` | **根本采纳** |
| **公开 Seam 试金石 + Replace, don't layer**（`06/what-to-evaluate.md` + `03/seam-tdd.md`） | 真 `dsh-whole-client` 已建（5,775L） | 未删 22,023L 假 React 桩；仍存 32 个 `roundN-*` 与 5,300L 散文正则 | `R-052` | **根本采纳** |
| **4 类依赖 + Deletion Test + 3 道接口瘦身问 + Design It Twice**（`02/deepening.md` + `02/design-it-twice.md`） | `shell.ts`→`egress.ts` 仍留 8 导出；`state.ts:3` 触发 38 文件 SCC | 局部热点深化直接见效（无需大爆炸重写） | `R-060`、`vendor/dsh` 只读 | **根本采纳（定向）** |
| **2 秒必红循环先于猜因**（`06/what-to-evaluate.md` + `03/tight-red-loop-debugging.md`） | `pnpm backlog:prove-red`（事后变异审计） | 缺乏开工前“先建 2 秒确定性红环、无红环不准猜因”的认知门 | `R-050` | **根本采纳（互补）** |
| **Fresh-Context 双轴隔离审查（Spec vs Standards + 12 Fowler 坏味道）**（`03/two-axis-code-review.md`） | `tools/openspec/closeout.ts` `renderReviewPacket` | 现状单通道 `Blocker-Only`（≤20 分钟抽样）；须增双轴隔离、<400 词/轴、验引即停 | `R-061` | **根本采纳** |
| **混合 AI 三层切分 + 无 Key 显式阻塞**（`06/what-to-evaluate-ai.md` `[本地延伸]`） | `docs/engineering/evaluation.md` L0–L4 + L3.5 | `--self-check` 漏检 5 项 Disease-A 缺陷；无 Key `SKIP` exit 0 + `未执行` 造假绿 | `R-054` | **根本采纳** |
| **`Cut the How` + Retro 7 类归宿 + 实现/审查上下文压力不对称**（`06/cut-the-how.md` + `05`） | `AGENTS.md` 行数预算、`charter-detectors.ts`、`删除项` | 常驻判断规范应移给 Review 阶段；产品 Prompt/Skill 51.1 KB 须以 `repeat>=3` 消融瘦身 | `R-062`、`T-034` | **根本采纳** |
| **机械规则升工具 / 存量扫描 / Pass→Fail→Pass**（`06/cut-the-how.md` + `02/directory-and-boundaries.md`） | 32 道门禁、`gate-red-proofs.json`、`baseline-guard` | **已有且更强**；A 桶保住，B 桶冻结，`GATE_LIST <= 32` | `GATE_LIST <= 32` | **已有更强 / 冻结** |
| **`SCOPE.md` 2 道准入门（实测失败 + 不重复已有组合）**（上游 `SCOPE.md`） | 无对应流程减法刹车 | 过去大量元流程/审计卡属于假设性防御而非真实失败驱动 | — | **根本采纳** |
| **独立 `modules-root` 目录规范 / GitHub tracker / 异厂商阻塞 LLM Judge** | 单包 + `openspec/` + 无校准语料 | 破坏单包契约、造第二权威账本、违背 `R-054` | `R-002`、`R-047`、`R-054` | **明确不借** |

### 5.2 显式避开 Matt 上游自己承认的 6 项局限（不照抄盲区）

通过直读 `~/mattpocock-skills/docs/engineering/` 与 `~/mattpocock-skills/docs/productivity/` 下各篇文档，我们明确记录并规避上游体系的 6 个已知短板：

1. **“Survey, not a rescue”**：`improve-codebase-architecture` 不替你拆老泥球；本仓破环靠我们定位出的 `state.ts:3 -> navigation.ts` 单边精准手术 + Expand-Contract，不指望自动扫描魔法。
2. **“No instruction gets 100% compliance”**：Matt 的 `tdd` 都在 2026-06 砍掉了重构步骤（模型总跳过）；我们绝不用更长的 Prompt 去压制 `validator` 读 `EXECUTE.md`（transcript 证明 3/3 失败），而是靠宿主硬围栏 + 门禁。
3. **`code-review` 不是 Bug 猎手，且无收敛保证**：不替代类型/静态/并发测试；且必须严格执行“逐条核验引用、修实即停”，防止陷入 Matt 社区报告的 4 小时死循环重审。
4. **单会话 `retro` 具有只增不减棘轮偏置**：看不见上月加错的旧规则；本仓已有 `baseline-guard`、`charter-detectors` 与 `Delivery Record.删除项` 作为跨会话减法平衡器，务必保留。
5. **单仓 / worktree 规模局限**：`implement` 不会自己 commit，且共用 `refs/stash`；本仓继续用既有 `pnpm wt` 与 `closeout` 收据体系。
6. **上游零自动化 AI Eval**：Matt 自己承认 *"There is no automated eval"*；混合 AI 三层切分与无 Key 阻塞规则属于 `_for_coding_agents/06-what-and-eval-not-how/what-to-evaluate-ai.md` 的 `[本地延伸]`，而本仓已拥有比上游更强的 `dsh-llm-replay` + BigInt `pass^k` + Fisher `INCONCLUSIVE` + raw transcript 底座——补齐 Disease A 就能直接超越上游。
