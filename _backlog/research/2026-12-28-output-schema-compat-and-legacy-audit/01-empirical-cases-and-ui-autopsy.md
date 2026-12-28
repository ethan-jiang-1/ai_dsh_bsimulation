---
topic: 2026-12-28-output-schema-compat-and-legacy-audit
intent: 逐案模拟存量案例与 65+ 夹具，并全景盘点 Cockpit 全视图的视觉报错、死胡同、本地化泄露与 HTTP/Wire 边界
---

# 实测案例解剖与 Cockpit 全视图故障底账

## 1. 实测范围与方法

全程保持**严格只读**（零代码修改、零案件文件写入、零 `bsim check` 追加），交叉验证了三类真实输入：

1. **本地开发默认工作区存量案件（6 个 `v11` 目录，对应截图左侧 5 个会话）**：
   - `runtime/default-bsim-workspace/runs/` 下全部 6 个 `case-*` 目录（均产出于 `2026-12-09`～`2026-12-11`，`dsh-bizsim-pack@0.6.0`～`0.6.2`，`run_schema_version: 11`，`basis_digest_version: 2`，无 `simulation` 字段）。
   - 同时对照运行中的隔离 Dev GUI `http://127.0.0.1:3132/bizsim/projection?run=...` 实测返回值，与进程内 `buildProjection` / `buildStudioDetail` / `buildProcessDetail` / `deriveCaseViewModel` / `deriveTrustProof` / `runGate('all')` 输出逐项对齐。
   - **侧边栏视觉细节核实**：左侧前 3 个会话有蓝色罗盘图标、后 2 个没有，是因为 `packages/bizsim-pack/src/client/ambient/ambient.tsx:387-400` 的 `SessionRowMark` 仅在会话被点开并写入客户端被动投影缓存后渲染图标；「华东咖啡店扩张推演」共用同一个 `session_id`（`session-e2448af5-e63d-4e38-a7a5-595307388d97`），绑定了已发布的新目录 `case-coffee-pilot-c2c3` 与已替代的旧目录 `case-community-coffee-rollout`。
2. **随包只读标杆样本（1 个 `v14` 目录）**：`packages/bizsim-pack/specimens/cafe-payback`（`run_schema_version: 14`，`0.7.3`，`stress_test` / `what-if` / `closed_unpublished`，`session_id: null`）。
3. **跨仓库与沙盒附加夹具/历史运行（65 个目录）**：扫描 `runtime/workspaces/e2e-sandbox/fixtures/`、`tests/fixtures/legacy-homes/`、`tests/fixtures/consistency-known-bad/runs/`、`runtime/story-2026-12-25/`、`runtime/archive/`、`runtime/e2e/`，重点检查 `v7`/`v8`/`v11`/`v12` 与损坏样本在现行投影、Studio、门禁下的表现。

> 注：`runtime/harness-home/sessions/` 下 5 个 `v11` 会话的 `session.v4.jsonl.zstd` 均为 2026-12-16 重建的「恢复占位会话」（14 行，含 `workspace-root/change`、`session/title` 与恢复说明），不含原始子会话记录。

---

## 2. 侧边栏 5 会话 / 6 目录与随包样本逐案实测总表

### 2.1 默认工作区 6 个存量 `v11` 案件 + `cafe-payback` 对照

| 侧边栏会话 / 目录 | 版本与状态 | UI `status` / `readiness` / `recommendation` | 顶部红条 / 决定区红条 | 黄标 / `blockers` / `TrustProof` / Studio | 过程页异常（`ProcessTab`） | 现行 `runGate('all')` FAIL 项（不含未设 `DSH_HOME` 的 `trace`） |
|---|---|---|---|---|---|---|
| **撰写500万融资商业计划书**<br>`case-mindsleap-5m` | `v11` / `0.6.2`<br>`decision_review`<br>`closed` / `accepted_working_view` | `ready` / `有已记录的缺口` / `有条件进入`（`计划书自报`） | **无**（`crux[].formula_ref` 恰好写了 `""` 躲过校验） | `版本需适配确认`（`0.6.2 → 0.7.3`）；无 What-If 交互台；确定性算账=`定性估算`；4/5 席位缺 `seat.*` 词典（`angel-entrepreneur`、`customer-ceo`、`delivery-ops`、`term-governance`） | **`已关闭 → 阻塞`**（`exception: gate`） | `structure`（`basis_digest mismatch`）、`pack`、`authorize`、`plan`（无活跃候选）、`final`（引用了不存在的 `pev/a/iter-4/DISPOSITION.md`） |
| **游戏智能体商业模式评估**<br>`case-game-agent-park` | `v11` / `0.6.1`<br>`stress_test`<br>`simulated` / `draft_by_agent` | **`not_ready`** / `未就绪` / **锁死隐藏** | 顶部红条：`有内容门禁错误（crux[0].formula_ref · readiness not_ready · critical guard unsatisfied; adoption requires verified guard evidence (CND-1, CND-2, CND-3)），显示的是降级视图`；决定区红条禁止采纳 | `版本需适配确认`（`0.6.1 → 0.7.3`）+ 英文 `block requested: a human must record block_disposition`；无交互台；`定性估算`；`skeptic` 无中文映射 | **`已模拟 → 阻塞`**（`exception: gate`） | `structure`、`pack`、`sources`（`revisit:`）、`authorize`、`brief`、`pev`（`DISPOSITION.md` 无 `## Disposition` 表）、`final`、`review` |
| **成都FDE培训机构可行性评估**<br>`case-fde-training-chengdu` | `v11` / `0.6.1`<br>`decision_review`<br>`reviewed` / `human_review_needed` | `ready` / `有已记录的缺口` / `有条件进入`（`计划书自报`） | 顶部红条：**整句英文漏进中文** `有内容门禁错误（critical guard unsatisfied; adoption requires verified guard evidence (C1, C2, C4, C5)），显示的是降级视图`；决定区红条禁止采纳 | `版本需适配确认`（`0.6.1 → 0.7.3`）；无交互台；`定性估算`；`buyer`/`compliance`/`skeptic` 无中文映射 | **`已评审 → 阻塞`**（`exception: gate`） | `structure`、`pack`、`authorize`、`brief`（仅 `adoptionGuardsRejection`）、`plan`、`final`、`review` |
| **华东咖啡店扩张推演（主案）**<br>`case-coffee-pilot-c2c3` | `v11` / `0.6.1`<br>`decision_review`<br>`closed` / `accepted_working_view` | **`not_ready`** / `未就绪` / **锁死隐藏**（已发布成案被锁！Clean Export 失败） | 顶部红条：`有内容门禁错误（crux[0].formula_ref · crux[7].formula_ref · readiness not_ready · human/FEEDBACK.md），显示的是降级视图` | `版本需适配确认`（`0.6.1 → 0.7.3`）；无交互台；`定性估算`；`growth`/`skeptic` 无中文映射 | **`已关闭 → 阻塞`**（`exception: gate`） | `structure`、`pack`、`sources`（`revisit:T+7`）、`authorize`、`brief`（`crux[0],[7].formula_ref = "work/cash-model.py"`） |
| **华东咖啡店扩张推演（旧案）**<br>`case-community-coffee-rollout` | `v11` / `0.6.0`<br>`decision_review`<br>`candidates` / `superseded` | **`not_ready`** / `未就绪` / **锁死隐藏** | 顶部红条：同上再叠 `provenance.decisions_recorded is missing confirmed ledger decisions` | `版本需适配确认`（`0.6.0 → 0.7.3`）+ 英文 `retry cap exhausted...` | `candidates → superseded`（`exception: validation iter-3`） | `structure`、`pack`、`sources`、`authorize`、`brief`、`pev`（`C1/iter-3` `fail` + 缺 `F-004` + 缺 `C2/C3` `DISPOSITION.md`）、`final` |
| **上海OPC扶持商业机会评估**<br>`case-opc-support` | `v11` / `0.6.1`<br>`decision_review`<br>`simulated` / `draft_by_agent` | **`not_ready`** / `未就绪` / **锁死隐藏** | 顶部红条：`有内容门禁错误（crux[2].formula_ref · readiness not_ready · critical guard unsatisfied; adoption requires verified guard evidence (C1, C2, C3)），显示的是降级视图`；决定区红条禁止采纳 | `版本需适配确认`（`0.6.1 → 0.7.3`）；无交互台；`定性估算`；`buyer`/`policy`/`skeptic` 无中文映射 | 无异常 | `structure`、`pack`、`sources`（`revisit:`）、`authorize`、`brief`（`crux[2].formula_ref = "work/model.py#breakeven"`）、`plan`、`final`、`review` |
| **对照：随包标杆样本**<br>`specimens/cafe-payback` | `v14` / `0.7.3`<br>`stress_test`<br>`closed` / `closed_unpublished` | 经 `?specimen=cafe-payback` 打开完全干净（`specimen.ts:138-145` 抹除了 `pack_compat` drift）；若直接调 `buildProjection` 则自身也报 `compatible_drift (0.7.3 vs 0.7.3)` | 无 | 有 What-If 交互试算台；`已验真 (4 项公式已重算)`；`cfo`/`cmo`/`ops` 均有中文映射 | 无异常（注：离线脚本不传 `state` 调 `buildProcessDetail` 会抛 `TypeError`，路由层总是传 `state`） | `pack`（`0bcd84b251ec vs 76b934f227ca`）、`trace`（`session_id: null`） |

**`basisDigest` 铁证（6/6 全部命中）**：对全部 6 个 `v11` 案件用 `2026-12-23` 前的 `JSON.stringify` 版 `canonicalLedger` 重算摘要，结果 **`matchesOld = true`（6/6 逐位吻合）**；用现行 `packages/bizsim-pack/src/lib/digest.ts:44`（`stableStringify`）重算，结果 **`matchesCurr = false`（6/6 全部 `basis_digest mismatch`）**。

**`human/FEEDBACK.md` G12 现场成因**：`case-coffee-pilot-c2c3` 与 `case-community-coffee-rollout` 的 `human/FEEDBACK.md` 中，早期 Agent 先写了 `## 工具缺口：基座授权后的更正无合规通道` 小节正文，随后 CLI 直接向文件尾部追加 `| 2026-12-09T... |` 表格行，触发了现行 `G12: table under "..." has no delimiter row`，并被 `projection.ts` 直接升格为顶部红条。

### 2.2 附加 65 个夹具 / 沙盒 / 历史运行目录新暴露的典型断裂

扫描 `runtime/workspaces/e2e-sandbox/fixtures/`、`runtime/e2e/campaign/cases/`、`runtime/story-2026-12-25/`、`tests/fixtures/` 后，额外观察到以下模式：

1. **`0.5.6` `v11`/`v8` 夹具普遍命中 4 类跨代断裂**：
   - `scenarios/model.json M1: calc.runway.v1 input cash unit "EUR/seat/year" has multiple slash-separated qualifiers`（`buildStudioDetail` 与 `scenario` 门禁同时报错，隐藏 What-If 试算台）。
   - `cfo.json: confidence "0.6" must be between 1 and 5`（早期 `0..1` 浮点置信度被新版 `[1, 5]` 拒绝）。
   - `provenance.source_basis_digest: null does not match state ...`（`BUG-739` 收紧后打红所有 `source_basis_digest: null` 的历史 brief）。
   - `ASSESSMENT.md` / `FINAL.md brief region does not match the authored brief`（渲染器改动追溯打红历史文件）。
2. **`case-legacy`（`v8`，`runtime/e2e/campaign/cases/case-legacy`）漏出 `v9+` 错误**：明明返回 `readiness: "legacy", legacy: true`，`projection.errors` 仍包含 `["provenance.source_basis_digest: null does not match state ..."]`，说明 `briefStatus()` 在 `< v9` 仍跑了一遍 `validateBrief()` 的部分路径。
3. **`case-malformed`（损坏的 `DECISION.json`）错误归类错误**：`assessment/DECISION.json: Unexpected end of JSON input` 落在 `errors[]`，但 `readErrors[]` 为 `[]`。
4. **`runtime/story-2026-12-25/` 全部 `v12` 案件**：均带 `simulation: what-if`，`projection.errors` 为空、`readiness: ready_with_gaps`，仅因 `0.7.3` 包指纹变化挂 `pack_compat: compatible_drift` 与 `pack` 门禁失败（但 `case-story-quick-closed` 已闭案仍被挂 drift）。
5. **`tests/fixtures/legacy-homes/v7-case`**：`readiness: legacy, legacy: true, pack_compat: legacy`，`projection.errors` 为空，但因夹具仅含 `state.json` + `RUN_RECORD.md`，不构成完整 `v7` 黄金语料。
6. **`tests/fixtures/consistency-known-bad/runs/case-bad`**：`buildProjection` 直接抛异常 `state.json is not valid JSON`（路由层捕获转 400 `state-unreadable`）。

---

## 3. Cockpit 全视图历史版本视觉与交互故障清单

### 3.1 `legacy: true`（`v7`/`v8` 与无版本号 `<v9` 案件）

后端来源：`packages/bizsim-pack/src/lib/brief-readiness.ts:104-106` 在 `(effectiveStateSchemaVersion(runDir, runState) ?? 0) < 9` 时返回 `readiness.state = 'legacy'`；`packages/bizsim-pack/src/cockpit/projection.ts:832-833,910` 返回 `brief: null, legacy: true`；`packages/bizsim-pack/src/cockpit/projection-enrichment.ts:62-92` 对无 `agent_pack` 的 `v7`/`v8` 返回 `pack_compat.status = 'legacy'`。

- **案件列表 `CaseCard`**：`packages/bizsim-pack/src/cockpit/cases.ts:53-68` 返回 `ready: 'legacy'`，但 `packages/bizsim-pack/src/client/cases/case-card.tsx:78-133` **完全未渲染 `row.ready`**（`caseReadiness` 在 `contract/cases.ts:16-21` 未被调用），列表中没有任何旧版标识。此外 `case-card.tsx:80-81,111` 给所有会话已结束的历史案挂黄色警告标 `会话已失效` 或 `会话未挂接`。
- **案件预览窗格 `CaseDetailPane`**：`packages/bizsim-pack/src/client/cases/cases.tsx:54,79-95` 白白请求了 `useStudio(key)`，随后遇到 `if (p.legacy)` 直接短路成裸 `<StateBox>`（`brief.legacy` + `<FinalLink>`），丢弃已加载的 Basis、Panel、Scenarios、Decisions 数据。若 `FINAL.md` 不存在，`FinalLink`（`contract/primitives.tsx:86`）返回 `null`，界面变成无链接死胡同。
- **决策台 `DecisionView` 与右栏 `Brief`**：`contract/view-model.ts:127` 设 `status: 'legacy'`，`contract/helpers.tsx:100-115` 的 `renderCaseGuardState` 提前截断为同一裸 `<StateBox>`（同样在 `decision-studio.tsx:60` 与 `brief.tsx:249-250` 浪费了 `detail=studio` 请求）。`brief.tsx:730`（`brief.legacyNotice`）和 `dossier-sections.tsx:907`（`p.legacy`）因此成为**不可达死代码**。
- **过程页 `ProcessTab`（严重阻塞）**：`packages/bizsim-pack/src/client/process/process.tsx:83,91-106` 先请求了完整的 `useProcess(key)`（`bizsim-process/1` 在 `v7`/`v8` 上完全可用），然后却调用 `renderCaseGuardState({ ..., status: vm.status })` 被 `status === 'legacy'` 拦截，**整页过程视图被吞掉**，只剩 `"历史早期案件，可直接阅读完整决策简报。"`。
- **侧边栏悬停与 `SessionHeaderChip`**：`contract/store.ts:529-536` 被动播种 `useCases` 时漏掉 `legacy`/`phase`/`status`/`pack_compat`/`errors`，对 `row.ready === null` 的不可读案反而种下 `not_ready`，悬停显示 `"未就绪"`。`ambient/ambient.tsx:100-105` 的 `activeDotState` 对非 `ready`/`ready_with_gaps` 且无 HITL 的案件一律返回 `'active'`，导致**所有已关闭 `legacy`/`not_ready` 案都亮着蓝色“进行中”圆点**。
- **`CaseProgressDock` 文案自相矛盾**：`ambient/ambient.tsx:238-303` 在只读浏览态提示用户 `"点「打开简报」可浏览决策简报与过程"`，点开却两页都退化成裸 guard box。
- **`CaseDocActions` 导出异常**：无 `FINAL.md` 时，`renderCleanBriefFromCache`（`contract/clean-export.ts:132-135`）对 `isLegacy === true` 返回 `status: 'ok'` 并输出指向不存在 `FINAL.md` 的占位 stub；有 `FINAL.md` 且冷缓存回退 `schema-legacy` 时，附带的四项页脚（`clean-export.ts:74-90,220`）会虚假声称 `"basis.json 不可用"` 和 `"未记录独立评审席位"`。

### 3.2 `closed` / `superseded` 终态与 `pack_compat` 错位

- **`collectPackCompat` 与 `collectBlockers` 无终态豁免**（`src/cockpit/projection-enrichment.ts:62-92,380-402`）：已关闭或已替代的历史 `v10..v13` 案件只要包指纹不同，永远挂 `compatible_drift` + `commands: ['bsim accept-pack <run>']` + blocker。
- **`deriveCaseSituation` 把 drift 升级为故障**（`src/client/contract/situation.ts:62-63,129-131`）：`resolveFault` 不豁免 `closed`/`published`/`superseded`，于是：
  - `SessionHeaderChip`（`ambient.tsx:167-170`）用黄标 `版本需适配确认` 盖掉主推荐标签（`进入`/`有条件进入`/`不进入`）。
  - 对于 `incompatible`（`v6` 或 `v15`），`situation.faultKey` 仍错映射成 `situation.fault.pack_drift`（`"版本需适配确认"`），而实际上 `recoverable: false` 根本无法接受；`CompatBreakerBanners`（`dossier-sections.tsx:412-424`）也没解释 schema 范围不受支持。
- **`superseded` 状态在四处失真**：
  - `CaseCard`（`contract/cases.ts:75-77`, `case-card.tsx:96-120`）把它分进 `"已关闭"` 组，却只显示 `row.phase`（如 `"候选"`）且无 `"已替代"` 标签。
  - `deriveCaseSituation`（`situation.ts:31,114-120`）将其映射为 `stage: 'closed'`（无故障时显示绿色 `"已收口"`）。
  - `DossierDeliverySection`（`dossier-sections.tsx:111-118`）让它跌入 `dossier.publishStatus.draft`（`"未发布（进行中）"`）。
  - `contract/surface.css:67,101-105` 缺失 `.bsim-dot--superseded` 和 `.bsim-dot--idle` CSS 类（`stage-spine.ts:79` 与 `trustDotState` 使用），回退成 `.bsim-dot` 的**活跃蓝色**；`LiveStepStrip`（`primitives.tsx:403-406`）也把 `'superseded'` 降级成 `'pending'`。

### 3.3 点击「接受当前版本继续」（`acceptCasePack`）的两个致命隐患

调用链：`CompatAcceptControl`（`dossier-sections.tsx:339-392`）→ `acceptCasePack`（`contract/actions.ts:285-301`）→ `POST /bizsim/case/accept-pack`（`cockpit/routes.ts:1272-1333`）→ `acceptPackForRun`（`lib/pack-accept.ts:94-154`）。

1. **篡改终态归档案件**：当从原始活会话打开 `closed` / `superseded` 案件时（`actions.ts:165-171` 复用为 `live_case`，`readonly: false`），按钮依然显示且可点。后端 `acceptPackForRun` 无任何终态守卫，点击即修改 `state.json`（`revision+1`、`updated_at` 刷新导致旧案冲顶列表）、重写 `CURRENT.md`、追加 `accept-pack | PASS` 到 `logs/checks.md`、覆写 `bin/bsim*`。
2. **`v7..v9` unpinned 案件无限自增循环**：`CompatBreakerBanners` 对 `status === 'legacy'` 也放行按钮；点击后 `acceptPackForRun` 写入 `state.pack_accept` 却保持 `state.agent_pack` 为空，而 `compareAgentPack`（`src/lib/pack-id.ts:247-255`）在检查 `pack_accept` **之前**就因 `!recorded` 返回 `'unpinned'`。因此黄标和按钮永不消失，每次点击都会重复 `200 OK`、递增 `revision` 并追加日志。

### 3.4 为什么已发布闭案在过程页显示「已关闭 → 阻塞」

精准根因链路：
1. `src/lib/check.ts:103` 的 `PHASE_LOG_GATES.closed` 将 `check:final`、`check:brief`、`check:record`、`check:trace`、`publish`、`advance:closed` 绑到 `closed` 行。
2. **结构性不对称**：`check:trace` 在 `PHASE_LOG_GATES.closed` 中，却**不在 `src/lib/gates/phase-gates.ts:52` 的 `PHASE_GATES.closed` 中**，导致即使闭案前出现过 `check:trace FAIL`，`advance:closed PASS` 也**永远清除不了它**。
3. **无版本号案件清不掉 FAIL**：`src/cockpit/process.ts:152` 传入 `state?.run_schema_version ?? 0`，导致 `gateApplies` 过滤掉了 `record`/`sources`/`frame`/`authorize`/`review`/`plan`/`brief`，`advance:<phase> PASS` 无法消除这些门禁的历史 `FAIL`。
4. **外部 `bsim check` 追加 `FAIL` 尾行**：`2026-12-16` 的一次批量 `bsim check` 向 6 个案件（含 2 个已发布闭案）的 `logs/checks.md` 追加了 `FAIL` 行（按 `R-026` 默认记录）。
5. **`stageOf` 判断顺序缺陷（直接触发点）**：`src/cockpit/process.ts:421-428` 在 `phase.state === 'current'`（`closed` 阶段也被设为 `'current'`，`process.ts:375`）时，**先判 `blockedByGate` 返回 `'blocked'`，后判 `closed + accepted_working_view/closed_unpublished` 返回 `'done'`**。随后 `exceptionOf`（`process.ts:509`）生成 `{ key: 'gate' }`，`ProcessTab`（`process.tsx:191-216`）遂在已交付闭案顶部拉响 `"已关闭: 最后一步校验未通过：修复后重跑"` 红警。另注 `exceptionOf`（`process.ts:503-508`）在 `closed`/`superseded` 上也会因 `pev.verdict === 'fail'` 报 `{ key: 'validation' }`。

---

## 4. 全部 17 处原始英文透传中文 UI 清单

| # | UI 位置 | 透传字段 | 后端英文来源 |
|---|---|---|---|
| 1 | `BlockerAlertList`（`dossier-sections.tsx:333,464`） | `p.blockers[].message` | `projection-enrichment.ts:390,395,400`、`projection.ts:785-811`（`agent pack compatible_drift (...)`、`retry cap exhausted...`、`block requested...`） |
| 2 | `nextStepLabel`（`format.ts:117`）、`briefDocument`（`brief.tsx:720`） | `p.ask.hitl.reason` | `projection.ts:724-736`（`run is blocked: record block_disposition resume to continue` 等） |
| 3 | `briefNotReady`（`brief-not-ready.tsx:125`）、`NotReadyTechDetails`（`primitives.tsx:386-389`） | `p.missing[].field`, `.why` | `brief-readiness.ts:110-169`（`validateBrief` 英文错误） |
| 4 | `dossierErrorBanners`（`dossier-sections.tsx:321-323`） | `studio.errors[]` | `studio.ts:249,259,346,350,436,444,518,541`、`what-if.ts:751-797,898`、`studio-helpers.ts:52,76,98` |
| 5 | `processDocument`（`process.tsx:180-185`） | `process.errors[]` | `process.ts:121,125,144,193,219,226,341,345`（`logs/checks.md: missing` 等） |
| 6 | `gateFileNames`（`brief.tsx:111,617-624,669`）、`gateArtifactList`（`dossier-sections.tsx:86-93,314`） | `vm.errors.gate` | 以 `:` 切分取 `[0]`；**凡不含冒号的 `checkBrief` 报错都会把整段英文原文塞进 `{files}`**（如 `critical guard unsatisfied; adoption requires verified guard evidence (C1, C2, C4, C5)`、`ASSESSMENT.md brief digest does not match...`） |
| 7 | `CaseDetailPane`（`cases.tsx:31`）、`Cases` 打开失败（`cases.tsx:161,560`） | `row.error`, `opening.error` | `cases.ts:127-156`、`host/workspace.ts` |
| 8 | `CompatBreakerBanners` / `CompatAcceptControl`（`dossier-sections.tsx:370,399-405,413-416`） | `'unknown'`, `breaker.signature`, HTTP error | `routes.ts:751-755` `ACCEPT_PACK_ERROR_MESSAGES` |
| 9 | `DossierEvidenceSection`（`dossier-sections.tsx:690-693`） | `research.status` | `projection-enrichment.ts:192`（`draft`/`approved` 等未翻译） |
| 10 | `DossierAgainstGapsSection`（`dossier-sections.tsx:838`） | `candidates.items[].latestVerdict` | 未走 `process.verdict.*`（裸 `pass`/`fail`） |
| 11 | `DossierDecisionSection`（`dossier-sections.tsx:969`） | `feedback_notes.entries[].source/route` | 裸 `[human/polish]`、`[system/human_decision]` |
| 12 | `DossierDeliverySection`（`dossier-sections.tsx:1004-1010`） | `simulation.method`, `pack_compat.status` | 裸 `what-if`、`pack:compatible_drift` |
| 13 | `IterationDiffCard`（`iteration-diff-card.tsx:40,62,74`） | `diff.basis.note`, `m.id`, `p.lens` | `iteration-diff.ts:62,65` 总是返回英文字符串，**盖掉了中文 `studio.iterDiffBasisUnavailable`** |
| 14 | `CashflowLab`（`cashflow-lab.tsx:588`） | `result.error` | `evaluateCashflowModel` 原始英文异常 |
| 15 | `ProcessTab`（`process.tsx:229,240,266`）、`briefDocument`（`brief.tsx:643`） | `verdict.lens`, `gate.gate`, `row.result` | 未调用 `canonicalSeatLabel`，原始 `check:*`/`PASS`/`FAIL` |
| 16 | `BizSimToolCard`（`tool-views.tsx:654,667,680-697,713-717`） | `data.status`, `sim.method`, `gate`, `metric_id`, `errorNotice` | 裸英文状态与错误 |
| 17 | `AskOptions`（`primitives.tsx:346`） | `view.recordedEntry.note` | 未匹配记录时原样拼接 `proof=user_turn; turn_seq=3; basis_digest=...` |

---

## 5. 图表、实验室、验真条、工具卡片与导出细节缺陷

1. **`SensitivityTornado`（`client/decision/charts.tsx:314-530`、`contract/trust-proof.ts:51-72,333-355`）**：
   - 仅归一化 `%`/`EUR`/`CNY`/`USD`，`"万元"`/`"CNY/month"`/`"months"`/`"个月"` 各自成组导致无法绘制对比柱。
   - `parseEffect` 无法解析复合单位（`"-120 cups/day"`、`"320,000 CNY/person"`、`"¥50万/月"`），把已重算行误降级为 `qualitative`（`"定性估算"`），并重复渲染 effect 字符串。
   - 负值在单卡上无条件标红 `"负向冲击 · 需关注"`（回本期变短、成本降低被反标为负面）。
   - `extractBasisRefId`（`/^B-\d+/`）漏读非首字引用和 `row.refs`，丢掉 `<BasisRefChip>` 与 `'conditional'` 溯源标记。
2. **`PanelSpectrumMatrix`（`charts.tsx:532-667`、`cockpit/studio.ts:425-464`）**：
   - `dictionaries-zh.ts:638-648` / `en.ts:641-651` 仅收 11 个 `seat.*`；常见席位（`skeptic`/`growth`/`buyer`/`policy`/`compliance`/`customer-ceo`/`delivery-ops`/`angel-entrepreneur`/`term-governance` 等）裸露英文，且 `canonicalSeatLabel` 未把 `-`/空格归一化为 `_`。
   - 漏计 `bucket === 'other'` 导致总数与三色标签之和不平。
   - `confidenceDisplay(1)` 误显示 `"1/5"` 而非 `100%`；`executive-brief-export.ts:574-576` 对 `0.8` 拼接成 `"0.8/5"`。
   - `studio.ts:493` 只读 `v.must_answer`，丢弃规范别名 `must_answer_questions`。
   - `studio.ts:448-460` 附加 `subagent_session_id` 时未过滤 `sub.available === true`，渲染出死链接。
3. **`EvidenceCoverageBar`（`charts.tsx:66-220`、`cockpit/basis-counts.ts:13-22`）**：
   - `stale` 和 `excluded` 状态未被单独统计：省略 `conflicting` 时被误归为 `conflicting`，明细列表中直接丢弃；`Math.max(4, ...)` 让四段进度条宽度总和可超过 `100%`（达 `109%`）；超 `CAPS.basis = 60` 截断无提示。
4. **`WhatIfLab` & `CashflowLab`**：
   - 旧 `v7..v11` 模型因新单位校验被 `buildWhatIfStudioModel` 丢弃并报红，而 `projection.has_deterministic_calc`（`lib/pack.ts:242-255`）跳过单位校验仍返回 `true`，与 `TrustProofStrip` 互相矛盾。
   - `extractWhatIfDrivers`（`what-if-calc.ts:256-268`）在 `model.drivers` 非空但全部非法时返回 `[]`，不回退自动 ±50% 派生。
   - `WhatIfLab` 未渲染已计算的 `conditional_refs` 徽章；拖入定义域错误时非回本公式卡片静默消失。
   - `CashflowLab` 的 `arDaysDelta` 滑块选中单个策略后，实际上会全局作用于**所有**策略（`cashflow-lab.tsx:167-172,579-582,697-717`）。
5. **`IterationDiffCard`（`iteration-diff-card.tsx:24,40`、`lib/iteration-diff.ts:214,231`）**：
   - **Off-by-one**：首次重跑使 `iteration` 从 `0` 变为 `1`（归档 `history/iter-0`），卡片却写 `if (iteration < 2 || ...) return null`，**永久隐藏第一次重跑对比**。
   - `projection-enrichment.ts:276` 统计 `['reruns', 'history']`，而 `iteration-diff.ts:231` 只读 `history/`，漏掉早期 `reruns/` 归档。
6. **`TrustProofStrip` & `BasisRefChip`**：
   - `deriveEvidenceProof` 在 `missing === 0 && conflicting > 0` 时仍套用 `summaryClean`（`"{usable}/{total} 已核实"`），掩盖冲突。
   - `deriveLedgerProof`（`trust-proof.ts:285`）因 `|| auditCount > 0`，只要有任何 `DEC-*`（哪怕未确认或仅 H0）就亮 `'verified'`。
   - `deriveHeroProvenance` 对无 `model.json` 的定性案件即使全是有条件假设，也只看 `studio.conditional_refs === []` 标成 `'bp_reported'`。
   - `referencedBasisIdsOf`（`studio.ts:211-232`）只扫描 `scenarios/model.json`，不扫描 `DECISION.json`/`verdicts/`/`timeseries.json`，`B-061+` 筹码失去悬停元数据；且生产态 `PRIMITIVES === null`（`dsh-primitives.tsx:37-44,512-528`）导致富悬浮卡 `.bsim-hc` 退化成纯 `title`。
7. **历史工具卡片（`client/expert/tool-views.tsx`）**：
   - `validatorSummaryOf` / `criticSummaryOf`（`206-256,374-377`）读**最新** `cachedProj` 而非该工具调用当时的快照，多轮案件里早期失败卡片会被篡改显示成最终通过状态；`ARTIFACT_RE`（`133-136`）漏收 `pev/`，无法点击打开 `VALIDATE.md`。
   - 历史子会话兜底（`331-355,381-385`）无可用性检查且默认 `'continuable'`，可能指向已删或 `v3` 不兼容日志。
8. **`CaseDocActions`（`doc-actions.tsx`、`clean-export.ts`、`routes.ts:436-487`）**：
   - `CASE_PATH_RE` 要求 `/runs/<case>/`，独立路径和 `specimen:` 无操作条；未传 `studio` 导致回退丢失 `board_memo` 与完整计数；忽略 `X-BizSim-Export-Degraded: true`。
   - `GET /bizsim/final?format=clean` 在检查 `format === 'clean'` 之前先检查 `FINAL.md` 存在性，导致有完整 `DECISION.json` 但无 `FINAL.md` 时仍 404。
   - `clean-export.ts:95-115` 剥离 digest 行后遗留孤立 `"-"` 列表符号。

---

## 6. HTTP 路由、错误归因与 `wire.ts` 边界

1. **`projection.ts` 错误混流机制（`projection.ts:199-203,838-842,926-943`）**：把写入期 `checkBrief` 错误、语法错误（如非权威 `human/FEEDBACK.md` G12）和 JSON 形态错误都混入 `sink.gateErrors`，而前端（`view-model.ts:249-253`）只要 `vm.errors.gate.length > 0` 就在顶部拉红条；`assessment/DECISION.json` 的 JSON `SyntaxError` 因未通过 `isArtifactReadError` 反而漏出 `readErrors[]`。
2. **`POST /bizsim/run-settings` 违背规范返回 HTTP `500`**（`cockpit/routes.ts:921-927`；而 `GET` 在 `routes.ts:863` 返回 `400`），直接违反 `openspec/specs/cockpit/projection/spec.md:180-185`（"not a `5xx`"）。
3. **`Cases` 列表误把可选文件损坏归因于 `state.json`**：`cockpit/cases.ts:80-115,148-151` 将 `research/plan.json`、`basis/basis.json`、`panel/verdicts/*.json`、`DECISION.json` 损坏写入 `row.error`；前端 `unreadableRowHint`（`contract/cases.ts:122-126`）只识别 `/^decisions\/DECISIONS\.md:/i`，其余一律显示 `"这个案件的 state.json 无法读取；修复后刷新再打开"` 并禁用打开按钮。
4. **无版本号案件 `RUN_RECORD.md` 语法损坏引爆 400 + 无限轮询**：`effectiveStateSchemaVersion`（`state.ts:183-199`）未 `try/catch` 包裹 `sectionTable`，在 `brief-readiness.ts:104` 和 `projection-enrichment.ts:63` 抛出未捕获 `GrammarError` → 400 `projection-unreadable`，而 `format.ts:380-393` 提示 `"请稍后重试"` 且 `store.ts:327` 持续无限轮询。
5. **单工作区 `runs/` 符号链接炸掉整批 `POST /bizsim/cases`**（`routes.ts:554-565`, `cases.ts:223-233`）：一个工作区被拒导致所有健康工作区列表同时消失。
6. **`wire.ts` 跨版本容错边界**：`decodeWire`（`wire.ts:41-49`）原样透传新增字段（不丢弃），但 `isProjectionShape`/`isProcessDetailShape`/`isStudioDataShape`（`wire.ts:52-97`）**不允许数组字段为 `null`**；`useProcess`/`useStudio`（`store.ts:458`, `studio-store.ts:66`）在 HTTP 400/500 时保留陈旧 `current.data` 且未解析错误信封。
7. **`v15+` 与 `<v7` 路由行为差异**：参见 `02-gates-protocol-and-silent-breaks.md` §4。核心 UX 断裂是：若 `v15` 引入新 `phase`/`status`/`simulation.method`，`GET /bizsim/projection` 直接返回 `400 state-unreadable`，UI 误报 `"state.json 无法读取；修复后刷新"`；若 `v15` 枚举恰好仍兼容，`GET /bizsim/projection` 返 `200` 但挂 `pack_compat: incompatible`，UI 却显示 `"版本需适配确认"` 且继续跑 `v13+` `crossCheckBrief`；而 `v6` 因 `status === 'legacy'` 抢先短路，完全隐藏了 `incompatible` 提示。
