---
status: 已结
opened: 2026-11-14
type: Task
review: agent
reviewed: 2026-11-15
reviewer: subagent:e9ef46a5-2ce4-494a-88e9-d5a02d1c3ef5
review_note: AC1: openspec/changes/archive/2026-11-14-closeout-proof-ratchet/tasks.md + tests/checks/openspec-flow.test.mjs; AC2: checks/gates/openspec.mjs (seamProofErrors) + tests/contracts/spec-trace.spec.mjs; AC3: packages/bizsim-pack/src/lib/document.mjs + tests/lib/core/document.spec.mjs; AC4: packages/bizsim-pack/src/lib/paths.mjs + write.mjs + tests/lib/gates/publish.spec.mjs; AC5: checks/gates/document-only.mjs + tests/checks/document-only.test.mjs; AC6: tests/lib/gates/grammar-corpus.spec.mjs (34 invalid + 9 runtime; 5 gates); AC7: checks/mutants/run.mjs (14/14) + dev/hooks/pre-push + package.json; AC8: pnpm verify (19 gates) + pnpm test (1267) + pnpm test:coverage (165 files) + pnpm test:mutants (14/14) + pnpm openspec:check + reviewer subagent:e9ef46a5-2ce4-494a-88e9-d5a02d1c3ef5
---

# Issue: 扎紧治理棘轮并重铸产物单一通道：从字面抓虫到宪章、对账与真入口契约

> 立卡：2026-11-14 ｜ 类型：Task ｜ 来源：
> [research/governance-ratchet](../../research/2026-11-14-governance-ratchet/README.md) ｜
> 前序归档卡：[`2026-11-14-artifact-grammar`](../_archive/issues/2026-11-14-artifact-grammar.md)
>
> **结论/去向**：前序 `artifact-grammar` 虽已归档，但实测仍是“半截子底座 + 几个抓虫脚本”，且暴露了仓库治理在**宪章、流程对账、证明层级**上的系统性漏口。不做零敲碎打补丁：**先锁死制度与证明棘轮（1/3），再在棘轮约束下收口默认 Fail-closed 的单一产物通道（2/3），最后立起直打真实 `runGate` 的语料与整机变异基线（3/3）**。

## 问题与期望结果

**问题。** 前序卡 `2026-11-14-artifact-grammar` 在 16 个 `verify:fast` 门禁全绿下结卡归档，但在 `HEAD`（`c003ac6`）做实测探针与全仓清点，6 项核心承诺均未真正闭环（详见 [ratchet-evidence](../../research/2026-11-14-governance-ratchet/2026-11-14-ratchet-evidence.md)）：

1. **账实失真**：`2026-11-14-document-ast` 的 `Owner files` 与 `[x] 2.2` 均宣称改了 `gates/panel.mjs`，实际 `git diff` 为 **0 行**；实测 100% 包在 ```` ```md ```` 代码块里的 `panel/brief.md` 与 `PANEL.md` 仍以 `{ ok: true, errors: [] }` 通过 `checkPanel`。
2. **解析层静默吞错**：`parseDocument()` 永不抛错；6 处 `registerRows(parseDocument(...))` 对同时包含 `G4`（未闭合围栏）、`G8`（重复标题）、`G11`（短行）、`G13`（双表）的寄存器不抛任何错误直接返回残缺行；顶层无标题表漏检 `G11`–`G13`；`headerValue()` 静默吞掉 `G15` 重复键且越过首节读取正文（违背 `G16`）。
3. **野生方言与 `G17`–`G20` 空转**：`gates/final.mjs`、`gates/pev.mjs` 仍残留裸正则；`src/lib/` 仍有 4 个文件（`brief-readiness`、`decisions`、`digest`、`research`）用 `.split('|')` 手撕表、12 个文件裸调 `writeFileSync`；`openspec/specs/run-gates/spec.md` 已写明跨 workspace 报 `G17`，但产品代码里 `G17`–`G20` 出现 **0 次**。
4. **守门 lint 失明**：`checks/gates/document-only.mjs` 只扫 `gates/`，且 4 条源码正则坏了 2 条（`#{1,6}` 被当成量词、`\s\*` 转义写反），对 `panel.mjs` 与 `final.mjs` 报错为 `[]`。
5. **语料与变异基线自嗨**：语料从承诺的“≥3 artifact × ≥6 非法文档（≥18 份）”缩水为 6 份，且 **0 次调用 `runGate`**；`checks/mutants/run.mjs` 中 M1–M7 全部只跑 `tests/lib/core/document.spec.mjs` 内部单测；被语料吸收的旧判例测试删除数为 **0**。

**更深层的制度根因。** 之所以“加几个脚本”挡不住缩水，是因为现有治理存在三处结构性漏洞：
- **宪章缺位**：`CHARTER.md` 管住了 `state.json` 单写手（§2），但没确立**产物单一读写与语法通道（One Artifact Channel）**，也没在 §4 禁止**用内部工具单测（`tests/lib/core/*`）冒充公开入口（`run-gates`）契约证明**；
- **门禁错位**：靠易碎的源码字面正则抓虫，而非管控 `src/lib/` 全域的通道/导入物理边界；
- **流程失真**：触碰 `packages/bizsim-pack/src/` 产品行为的改动竟可标 `skip_specs: true` 跳过场景核验；声明修改的文件与实际 `git diff` 不对账；Issue `验收标准` 在 `--close` 时不逐条销账，且底座卡由同一作者会话秒级 `--review agent` 自审放行。

**期望结果（可证伪）。**

1. **宪章与流程棘轮先行闭环**：`CHARTER.md` 写入“单一产物通道”并收紧 §4“公开入口对齐证明”；`openspec` 门禁机械拦截：（a）触碰 `packages/bizsim-pack/src/` 运行期代码的 `skip_specs: true`，（b）`Delivery Record.影响面` 与实际变更集失配，（c）Issue `--close` 未逐条映射 `AC1..ACn` 证据坐标，（d）`run-gates` 等网关/CLI 契约在 `spec-trace.md` 或 `mutants/run.mjs` 指向 `tests/lib/core/*` 内部单测。
2. **单一产物通道默认 Fail-closed**：业务与 gate 调用的所有文档查询（含 `registerRows`、`tableRows`、顶层表、头部键读取）默认全量校验 `G1`–`G16` 并抛 `GrammarError`；`G17`–`G20` 在路径与共享事务写模块（`paths.mjs` / `present-receipt.mjs` / `write.mjs`）真实产出规则 ID；0 引用的 `md.has()` 退役。
3. **全域去方言与架构边界门禁**：`gates/`（含 `panel`、`final`、`pev`）与 `src/lib/`（含 `decisions`、`brief-readiness`、`digest`、`research`、`ledger`）彻底清零手写表格切分与穿透围栏的结构正则；`document-only` 升级为覆盖整个 `packages/bizsim-pack/src/lib/` 的通道边界门禁，每条规则均有先红单测。
4. **真入口语料与整机变异基线**：`tests/fixtures/grammar/` 覆盖 ≥4 个 gate、每个 ≥6 份非法文档（共 ≥24 份，完整覆盖 `G4`/`G8`/`G9`/`G11`–`G18` 与 `BUG-068`..`074` 七种症状），由 `grammar-corpus.spec.mjs` **直接调用真实 `runGate`** 断言 `G*`；删除被语料吸收的重复判例测试并列清单；`checks/mutants/run.mjs`（≥12 个规范变异，含 `panel` 围栏、symlink、跨 workspace receipt、半写回滚）**0 个指向 `document.spec.mjs`**，全量由 gate/CLI 套件全杀，并接入 `pre-push` / `release` 门禁。

## 当前情况

- 既有资产可用部分：`docs/design/85-artifact-grammar.md` 的 `G1`–`G20` 编号定义清晰；`src/lib/document.mjs` 的基础词法扫描与 `check.mjs` 捕获 `GrammarError` 的分发接线已在树上。
- 当前缺口与实测数字均已在 [2026-11-14-ratchet-evidence.md](../../research/2026-11-14-governance-ratchet/2026-11-14-ratchet-evidence.md) 固化，4 个穿透探针可在 1 秒内复现。
- 当前活跃区无冲突 change（`pnpm backlog:status` 仅有一张无关的 0-change 设置卡）。

## 未决问题

- **PEV `VALIDATE.md` 的 `validation_verdict:` 行语法归属？** 当前模板与夹具存在裸 `validation_verdict: pass` 与 `- validation_verdict: pass` 两种历史写法。默认：**在 `85-artifact-grammar.md` 的 `G14` 明确顶层元数据键行兼容列表项 `- key: value` 与顶格 `key: value`（均仅限围栏外、首节前），统一由 `topHeaderValue` 读取并受 `G9`/`G15`/`G16` 约束**，不保留 `pev.mjs` / `decisions.mjs` 的局部正则。
- **共享写入层（`G19`/`G20`）在本卡的收口范围？** 默认：**在 `packages/bizsim-pack/src/lib/` 下抽出共享写入模块（如 `write.mjs`，提供带 `G17`/`G18` 包含校验与 `G19`/`G20` 规则 ID 的原子写 `writeAtomic` / 事务写 `writeTransaction` + 追加写封装）**，收口 `brief-render.mjs` 及 `src/lib/` 内的 case 产物写入口；测试夹具自身造数不在此限。
- **底座/门禁类 Issue 的独立审查怎么在本地流程落地？** 默认：**在 `_backlog/AGENTS.md` 与 `openspec` closeout 规则中规定，`seam: gate | protocol | state` 或修改 `CHARTER.md` / `checks/gates/` 的结卡，必须由独立验证子代理（adversarial verifier）或人工（`review: user`）完成逐条 AC 核对并在 `review_note` 记录验证摘要**。
- **`pnpm test:mutants` 挂在哪个钩子？** 默认：**挂入 `pre-push` 与 `release:smoke`（不进每次 `pre-commit` 的 `verify:fast`）**，既保证推远端与发版必跑，又不拖慢单步提交。

## 下一步

1. 用户审阅本卡与 `## 未决问题` 默认取舍；确认无误后：
   ```sh
   pnpm backlog:move 2026-11-14-governance-ratchet --status 已定性 --review user --reviewer human:bowhead --note "root causes and 3-stage ratchet confirmed"
   pnpm backlog:move 2026-11-14-governance-and-grammar-ratchet --status 待落地
   ```
2. 使用 `/goal` 按 `landing_order` 依次驱动 3 个 OpenSpec change 落地（第 1 个 change 先把门禁笼子扎紧，第 2、3 个 change 在新笼子约束下交付并通过独立审查归档）。

## 方案与取舍

**S1（采用）· 先立治理棘轮，再收单一产物通道，最后用真入口语料与整机变异封顶（3 个有序 change）。**

- **1/3 `closeout-proof-ratchet`**：更新 `CHARTER.md`（新增单一产物通道条款、升级 §4 入口对齐证明）+ `_backlog/AGENTS.md` & `openspec/AGENTS.md` + `checks/gates/openspec.mjs` & `archive-change.mjs`（拦截越权 `skip_specs`、核对 `影响面` ↔ 实际变更文件、强制结卡逐条核销 `AC1..ACn`、校验 `run-gates` 契约与 mutant 套件不得指向 `tests/lib/core/*` 单测）。
- **2/3 `artifact-channel-strict`**：`document.mjs` / `md.mjs` 公开查询全面 Fail-closed（含顶层表与 `headerValue`/`topHeaderValue` 收口，退役 `md.has`）；新增 `write.mjs` 并联动 `paths.mjs` / `present-receipt.mjs` 产出 `G17`–`G20`；清扫 `panel`、`final`、`pev`、`decisions`、`brief-readiness`、`digest`、`research`、`ledger` 的野生解析与裸写；重写 `checks/gates/document-only.mjs` 覆盖整个 `src/lib/`。
- **3/3 `gate-grammar-corpus`**：扩充 `tests/fixtures/grammar/`（≥4 gate × ≥6 invalid = ≥24 份非法文档 + 对应合法基线），`grammar-corpus.spec.mjs` 全部走真实 `runGate`；清理被吸收的旧判例测试并列清单；`checks/mutants/run.mjs` 扩至 ≥12 个规范变异且全部指向 gate/CLI 套件达成全杀，接入 `pre-push` 与 `release`。

**S0 · 只补修 `artifact-grammar` 漏掉的那几个函数和语料，不动流程与宪章。** 否决：这就是贴第二块膏药；不堵住“`skip_specs` 越权 + 账实不核对 + 单测冒充网关证明”，下一张架构卡还会以同样姿势缩水过关。

**S2 · 把治理改动与产物底座改动塞进同一个大 change。** 否决：既违反 `MAX_DELTA_CAPABILITIES` / 单一契约切片原则，更失去了**“用 1/3 新立的门禁去真实约束和检验 2/3、3/3 交付”**的自证闭环。

**S3 · 引入外部 AST/lint 重依赖（如 remark + eslint 自定义插件）。** 否决：产品只需受控 Markdown 子集 + 模块导入/调用边界检查，零外部运行时依赖更轻且可直接携带 `G1`–`G20` 规则码。

## 验收标准

- **AC1（宪章与流程棘轮生效）**：`CHARTER.md` 包含单一产物通道条款及 §4 入口对齐证明条款；`checks/gates/openspec.mjs` 对以下三种构造均有负向测试证明必红：（a）触碰 `packages/bizsim-pack/src/` 运行期代码的 `skip_specs: true`，（b）`Delivery Record.影响面` 声明了未修改文件或遗漏核心修改文件，（c）Issue `--close` 未逐条给出 `AC1..ACn` 证据坐标。
- **AC2（证明层级禁止越级自嗨）**：门禁机械拒绝 `run-gates` 的 `docs/spec-trace.md` 行或 `checks/mutants/run.mjs` 的 mutant `suite` 指向 `tests/lib/core/*` 内部单测；当前树修正后全绿。
- **AC3（公开解析入口 100% Fail-closed）**：`registerRows`、`tableRows`、无标题顶层表、`sectionTable`、`sectionBody`、`hasSection`、`hasLine`、`topHeaderValue`、`headerValue` 对 `G4`/`G8`/`G11`/`G12`/`G13`/`G15`/`G16` 全部抛 `GrammarError`（不再静默返回残缺行或跨节漏键）；[ratchet-evidence](../../research/2026-11-14-governance-ratchet/2026-11-14-ratchet-evidence.md) 中的探针 P1–P4 重跑全部按规范拦截；`md.has()` 已删除。
- **AC4（`G17`–`G20` 兑现为真实规则码与共享写通道）**：`paths.mjs`、`present-receipt.mjs` 与新建的共享 `write.mjs` 在路径越界、run-set 根、跨 workspace receipt、symlink 逃逸、半写回滚失败时均带出 `G17`/`G18`/`G19`/`G20` 规则标识；`openspec/specs/run-gates/spec.md` 中 `G17` 场景有真实 gate/publish 级测试覆盖。
- **AC5（`src/lib/` 全域清零野生解析与坏门禁修复）**：`panel.mjs`、`final.mjs`、`pev.mjs`、`decisions.mjs`、`brief-readiness.mjs`、`digest.mjs`、`research.mjs`、`ledger.mjs` 中手写表格管道切分与穿透围栏的结构正则清零；升级后的 `document-only` 门禁覆盖整个 `packages/bizsim-pack/src/lib/`，白名单为空（或逐条有审计理由且 ≤2 条），且每条检测规则在 `tests/checks/document-only.test.mjs` 有独立红绿用例。
- **AC6（真入口语料规模与黑盒执行）**：`tests/fixtures/grammar/` 至少覆盖 4 个 gate（含 `frame`、`basis`、`assessment`、`panel` 或 `final`），每个 ≥6 份非法文档（总计 ≥24 份），涵盖 `G4`/`G8`/`G9`/`G11`–`G18` 及 `BUG-068`..`074` 全部 7 类事故；`grammar-corpus.spec.mjs` 全部通过真实 `runGate`（及 `publish` 入口）断言对应 `G*`。
- **AC7（吸收判例清理 + 整机变异基线全杀入钩子）**：被语料吸收的旧判例式结构测试已删除并在 Delivery Record 列出逐条清单；`pnpm test:mutants` 含 ≥12 个规范变异（含 `panel` 围栏、symlink、跨 workspace receipt、半写回滚），全部指向 gate/CLI 套件且杀伤率达 100%（`N/N`），并已接入 `pre-push` 与 `release:smoke`。
- **AC8（全门禁与独立复核闭环）**：`2/3` 与 `3/3` 均在 `1/3` 新门禁约束下归档；`pnpm verify`（或本地 `verify:fast` + 独立全量检查）、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check`、`pnpm test:mutants` 全部 PASS，且结卡经过独立对抗式审查逐条核验 `AC1`–`AC8`。

## Change map

- change_count: 3
- changes: `closeout-proof-ratchet`, `artifact-channel-strict`, `gate-grammar-corpus`
- why_this_many: 治理门禁（宪章+`openspec` 对账+证明层级）、运行期单一产物读写通道（`run-gates` + `run-protocol`）、真入口语料与变异基线分属三个独立 owner 与能力边界；且 `1/3` 必须先落地，作为检验 `2/3` 与 `3/3` 是否真闭环的制度笼子。
- not_split_because: `artifact-channel-strict` 内部的解析 Fail-closed、`G17`–`G20` 规则码与 `src/lib/` 去方言互为前提，拆开会产生半收口窗口；语料清理与整机变异基线共享同一批真入口夹具，合在 `gate-grammar-corpus` 才能一次对齐。
- landing_order: `closeout-proof-ratchet` → `artifact-channel-strict` → `gate-grammar-corpus`

## 落地关联

- change: `closeout-proof-ratchet` (archived 2026-11-14)
- change: `artifact-channel-strict` (archived 2026-11-15)
- change: `gate-grammar-corpus` (archived 2026-11-15)
