---
topic: shape-issue-consolidation-audit
intent: shape-agent-delivery spine 的完整 change 设计：3 个 change 的边界、决定、验收与受保护面审批路径
---

# Shape agent delivery — 设计（3 个 change）

> 对应 issue：[2026-12-27-shape-agent-delivery](../../issues/2026-12-27-shape-agent-delivery.md)。合并旧 `w3a` + `w3b`。
> **状态：设计完成，未开 change、未写代码。** 第三个 change 的 `protected` 面在 spike + owner 批准前不开。

## Change map

| 顺序 | change | class | capability（delta） | 吸收 |
|---|---|---|---|---|
| 1 | `agent-projection-levers` | contract | `agent/orchestration` + `run/gates` | w3a 1–2 |
| 2 | `agent-surface-budget` | contract | `agent/orchestration` + `run/gates` | w3a 3–4 |
| 3 | `subagent-receipts-and-h1-guard` | **protected** | `run/protocol` + `run/gates` + `agent/orchestration`（spike 后可能拆成 2 个） | w3b 全 |

---

## 1 · `agent-projection-levers`（w3a 1–2）

### 范围

5 个 `bsim` 投影/脚手架杠杆 + `./bin/bsim check --json` 与 `deriveGateHints()` 对称 + 错误码/修复坐标。

1. `SRC-1` / 盲点播种；
2. `## Derived Metrics` / `## Scenario Matrix` 投影；
3. `assessment`/`pev`/`candidate`/`final` digest 与轮次预填（`bsim scaffold ...`）；
4. `panel brief` / `panel tally --write`；
5. `bsim init` 直读 `_run-settings.json` + `FINAL.md` 机械段同步。

### 已定决策

- **全部新增/扩展现有 `bsim` verb**，不新加 CLI 入口；新 flag 按既有 `scripts/bsim/args.ts` 声明式表（R-027）。
- **`bsim check --json` 必须调 `deriveGateHints()`**（同一函数，不是复制文案）；输出与 `bizsim_check` 的 `hints[]` 等价。错误码用既有 `BIZSIM_ERROR_CODES` 注册表，不造只读错误码。
- **写回的机械段是「原样投影」**：只替换既有 section 的表格/字段，不动 surrounding 文本；`--write` 的最终写路径在 lock 内。所有命令必须幂等。
- 5 个 levers 是同一类「把 deterministic-to-copy 的事交给 `bsim`」，一个 change 保持合集；如 requirement 数超过 envelope 的 4 个，按 design 的 拆分思路拆成「basis/calc 投影」与「scaffold/panel 投影」两个 change，而不是拆 issue。
- 兼容风险：`snapshots/session/lead-bsim-init/` 与 `v7..v14` 模板契约测试可能因为新命令/文案改变而需刷新；**先跑现状基线**，尽量不改 skill 的既有文案（只在 skill 里加 `bsim` 调用）。
- `surface:record` 要随 skill/preset 变更刷；`surface-source` gate 要过。

### 验收

- `./bin/bsim check --json` 复用 `deriveGateHints()` 的路径有测试（hints 与 typed tool 共源）。
- 5 个 levers 各有 e2e/单测：输入→预期 section / digest。
- `pnpm probe:eval -- --self-check`、相关 snapshots 绿。

---

## 2 · `agent-surface-budget`（w3a 3–4）

### 范围

- `probes/analyze/surface-audit.ts` 的字节上限 + KV-Cache 前缀红线 → 吞进既有 `checks/gates/surface-source.ts`（**不新增第 33 道门禁**）。
- `COMMUNICATION.md`（10.2 KB）/`OPERATIONS.md`（11.3 KB）拆分（按 `zh`/`en` 或主题，最终以 1 跳地图导航）。
- 4 个子代理预设补 `instructionFileCandidates`。
- `panelist` 取消硬性 `(3)/(3)/(3)/(2)` 注水定额 → 「最多 3 条影响决策的条目」。
- H0 可主动把 `Stop / 补充材料` 标成 `(Recommended)`；补一条命名判断原则。
- 其他非受保护文档/流程字面收口（见 w3a 原文）。

### 已定决策

- **不新增 gate**：`surface-source` 的 check 函数直接复用 `surface-audit` 的纯谓词（改为可 import 的 pure function），`probes/analyze/surface-audit.ts` 保持 CLI；
- 文档拆分必须保持相对 path、presets 的 `reference/...` 引用与 doc-maps/surface 导航一致；拆完 `pnpm surface:record` 刷新 surface snapshot。
- **panelist 去定额是兼容放松**（旧有 3 条以上样本、新 1–3 条核心条目都合法）；要留旧样 `panel` gate 全绿。
- H0 `Stop` 的 Recommended 只是文案/优先级变化，不改 gate 的 allow/deny。
- 依赖：`agent-projection-levers` 完成（surface-snapshot 一起）。

### 验收

- `surface-source` 对超预算 / KV-Cache 风险红，对正常绿（Pass→Fail→Pass 的负例测试）。
- `pnpm probe:surface-audit` 无违规；`pnpm test:contracts` 的 presets 预算全绿。
- panelist 无定额的旧/新样本都过 `panel` gate。

---

## 3 · `subagent-receipts-and-h1-guard`（w3b 全，**protected**）

### 范围

1. 子代理结构化回执（`artifact_path`/`status`/`basis_refs`/`gaps`/`dropped`/`stop_reason`）；`work/<lens>.md`/`work/red-team.md` 最小门禁；`panel/brief.md` 防锚定延伸到派活 prompt。
2. `appendJournal()` → `bsim journal`；`journal.md` 纳入 `PROTECTED_WRITE_FILES`。
3. `v7..v14` 兼容 spike 后决定：`pev/*/EXECUTE.md`、空 finding `DISPOSITION.md` 退役/可选；H1 后冻结 `assessment/DECISIONS.md`/`DECISION.json` 的判据哈希；`validator` 写 `VALIDATE.md` 后冻结 `PLAN.md` 判据哈希。

### 已定决策（protected 的边界）

- 先做 **spike**（只读）：扫描 `v7..v14` 样本、gates、tests，产出「旧案 → 新规则」影响清单。**spike 结果入本设计后再开 `class: protected` 的 change**。
- 进入代码的只有已证明兼容的部分：`bsim journal` 暴露 + `PROTECTED_WRITE_FILES`；receipts + `work/` 最小门禁。
- `EXECUTE.md` 退役、H1/PLAN 冻结**默认不在这一个 change**；如果 spike 证明无旧案影响，再作 `protected` 变更，单独审批。
- `work/` 门禁必须只对「新 schema 及以后」生效（或允许 historic 记录豁免），不能误伤 `quick_review` 或 v7..v12/doc。
- `panel/brief.md` 防锚定检查的位置：优先 `probe:trajectory` 诊断层（不改 gate 的 allow/deny）；若必须进 `role-guard.ts` 则是 protected，单独计。
- 需要 `class: protected` → human Approval 在 `openspec:new` 后、apply 前；review 为 `user` 或 `subagent:<id>`。

### 验收

- 回执/`work/` 有正反用例（空 work 先红后绿；正常 work 不误伤）。
- `journal.md` 写入受保护且 `bsim journal` 是唯一追加口。
- `v7..v14` 兼容影响清单写完且经 owner 确认；protected changes 有 Approval + 独立审查记录。
- 遵循 R-014/R-023/R-028/R-047。

---

## 顺序与注意

`agent-projection-levers` → `agent-surface-budget` → `subagent-receipts-and-h1-guard`；一次一个 active change，print `landing_order` 一致。
`w3b` 的 protected 面在 spike 与 owner 批准前不开；不要把 protected 变更混进非 protected change。

---

## v7..v14 兼容 Spike 结论（2026-12-27 只读核查）

| 范围 | 结论 | 关键依据 / 影响清单 |
|---|---|---|
| `bsim journal` + `journal.md` 纳入 `PROTECTED_WRITE_FILES` | **零破坏、无需升 `RUN_SCHEMA_VERSION`** | 无 `v7..v14` 夹具通过 Lead 直接写/shell 改 `journal.md`；`role-guard.ts` 已拦截 worker；`caseCliVerdict` 允许 `./bin/bsim journal`。保持 `scaffold/templates/run/journal.md` 与 `OWNERS.md` 中的 `Lead` + `bsim` + `bottom` 用语以保 `preset-instruction-truth.spec.ts:96-102` 全绿。 |
| 结构化子代理回执 + `work/` 最小门禁 | **零破坏、无需升版（须存在触发）** | `review-tamper-audit-v14.spec.ts`、`cli/surface.e2e.ts`、`cli/export.e2e.ts` 等既有 `v14` 用例与 `cafe-payback` (`v12`) 均不含 `work/`；改为在 `effectiveStateSchemaVersion >= 14 && fullReview` 下仅校验实际存在的 `work/*.md`（显式跳过 `*.template.md`），不强求 `work/` 必存，零误伤 `v7..v13`、`quick_review` 与存量 `v14` 夹具。 |
| `EXECUTE.md` 退役 / 空 `DISPOSITION.md` 可选 | **继续暂缓（20+ 强耦合点）** | `pev.ts:22,514-516`、`cafe-payback`、`role-guard.ts`、validator preset/skill 及多套契约/E2E 测试均硬依赖 `EXECUTE.md` 与 `DISPOSITION.md`。 |
| H1（`DECISIONS.md`/`DECISION.json`）与 `PLAN.md` 判据冻结 | **继续暂缓** | `brief-v13-crosscheck.e2e.ts:392-406` 依赖 `--sync-facts` 在活跃阶段更新 `DECISION.json`；需先区分客观事实同步与判断字段并对齐 `rerun` 轮转。 |
| `panel/brief.md` 防锚定延伸至派活 `prompt` | **落诊断层 `probe:trajectory`** | 复用 `findBriefAnchoringErrors`，不改门禁 allow/deny。 |
