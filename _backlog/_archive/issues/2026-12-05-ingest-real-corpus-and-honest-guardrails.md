---
status: 已结
opened: 2026-12-05
type: Task
review: agent
reviewed: 2026-12-05
reviewer: subagent:623ee0c4
review_note: APPROVE by subagent:623ee0c4; AC1: tests/fixtures/ingest/ + tests/lib/run/ingest.spec.mjs + checks/gates/hygiene.mjs + tests/checks/gates/repo-gates.test.mjs; AC2: openspec/policies/human-decision-boundaries.md + openspec/triggers.md (T-032) + docs/engineering/testing.md; AC3: tools/backlog/move.mjs + tests/checks/backlog/backlog-move.test.mjs; AC4: checks/test/suite-census.json + _backlog/AGENTS.md + docs/engineering/repo-hygiene.md
---

# Issue: Real-producer ingest golden corpus, honest pre-execute threat-model boundary, and cluster-family enforcement

## 问题与期望结果

[post-ux-escape-autopsy.md](../../research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md) 指出三处长期拖累团队的架构与流程债务：

1. **纯 Node PDF/OOXML 解析器缺乏真实生产者黄金样本（C1：19 张，3 P0）**：`ingest-pdf.mjs`/`ingest-ooxml.mjs` 仅用作者手造合成字节测试，真实 Chrome `printToPDF` 与真实复杂 DOCX/PPTX 一测即炸。
2. **安全正则黑名单的威胁模型未诚实界定（C4：22 张，7 P0）**：在开放 `bash`/`pwsh` 之上用字符串正则拦 `ANSWERS.json`/`bin/bsim`/PEV 篡改，导致连续三代绕过（`BUG-514 → 520 → 538`），却未像 CHARTER §2 那样写明诚实边界与上游能力触发器。
3. **`defect-family-loop` 24 小时失活（123/123 `family: none`）**：`tools/backlog/move.mjs` 未对 `cluster` 缺陷卡要求非 `none` 的 `family` 标识，导致家族账本与 `escape-rate --families` 沦为死指标。

期望结果：
- 保持 `packages/bizsim-pack` 零运行时依赖契约（`R-031`），建立真实 Chrome 生成的 PDF + 真实复杂 OOXML 黄金语料库与确定性随机模糊测试，把格式解析保真度锁在 CI；
- 保留全部现有 `answersWriteDecision`/`shellEgressDecision` 护栏（`R-023`），在 `openspec/policies/human-decision-boundaries.md` 写明 shell 正则的诚实威胁边界，并在 `openspec/triggers.md` 登记 `T-032`（宿主受管不可写 HITL 存储升级触发条件）；
- 在 `tools/backlog/move.mjs` 中仅对 `编组: cluster` 的活 bug 卡在移入 `修就绪` 时校验非 `none` `family` slug（`solo` 卡零负担），同时把 UI/UX 变更前五项真接触面验证契约沉淀进 `docs/engineering/testing.md`。

## 当前情况

- `tests/fixtures/` 下尚无真实浏览器/办公软件产出的 PDF/DOCX/PPTX 黄金样本，`tests/lib/run/ingest.spec.mjs` 仅测试手造字节。
- `openspec/policies/human-decision-boundaries.md` 未说明 `tools/pre-execute` shell 正则护栏与 OS 沙箱的边界，`openspec/triggers.md` 无对应宿主受管审批存储触发器。
- `tools/backlog/move.mjs` 的 `修就绪` 守卫不校验 `cluster` 卡的 `family` 字段。

## 未决问题

- none（项目负责人已拍板三项架构取舍：零依赖+真实生产者黄金样本、保现有护栏+写明诚实边界+立 `T-032`、`cluster` 强制 `family` 而 `solo` 零成本）。

## 下一步

通过 `pnpm openspec:new ingest-real-corpus-and-honest-guardrails --issue 2026-12-05-ingest-real-corpus-and-honest-guardrails --no-spec` 开变更，按下方计划落地、独立子代理复核并归档收结。

## 方案与取舍

已排查 `openspec/rejected/{run,repo,platform}.md` 与 `openspec/triggers.md`：
- 遵守 `R-031`（不引入运行时第三方归档/解析 npm 依赖，维持零依赖可移植 tarball；通过真实 Chrome `printToPDF` 与标准 OOXML 黄金语料库 + 模糊测试解决保真度问题）；
- 遵守 `R-023`（不削弱任何现有 `human/ANSWERS.json` 写拦截，只在策略文档诚实划定 regex 护栏 vs OS 能力边界，并登记 `T-032`）；
- 遵守 `R-050`（绝不重写冻结归档历史卡，仅对未来新移入 `修就绪` 的活 `cluster` 卡生效）；
- 遵守 `R-058`（`CHARTER.md` 保持 `<= 135` 行紧凑索引，详尽边界写入 `openspec/policies/human-decision-boundaries.md`）。

实施计划：
1. **构建真实生产者黄金语料库（`tests/fixtures/ingest/`，总计 < 100KB）**：
   - 使用本机真实 headless Chrome `Page.printToPDF` 生成中英混排多页商业计划书 PDF（`bp-zh-en-chrome.pdf`，含真实 CJK 字体、`/ToUnicode`、表格、金额 `$2.4M`/`2026`、跨页排版）；
   - 构建完整规范的 `bp-rich.docx`（嵌套表格、自闭合 `<w:t .../>`、`<mc:AlternateContent>`、`<w:del>` 修订删除、XML 注释、脚注）与 `bp-deck.pptx`（隐藏幻灯片、演讲者备注、`<a:br>`）及对应期望文本断言；
   - 在 `tests/lib/run/ingest.spec.mjs` 增加黄金语料库保真回归与确定性种子模糊测试（PDF 内容流操作符 + OOXML XML 构造随机组合，断言零崩溃且文本无损坏）。
2. **诚实威胁模型边界与 `T-032`**：
   - 在 `openspec/policies/human-decision-boundaries.md` 新增「Shell 正则护栏的诚实边界」小节，明确区分直接文件工具写拦截（确定性边界）与 shell 字符串正则（防误操作合规护栏，非对抗性 OS 沙箱）；
   - 在 `openspec/triggers.md` 登记 `T-032`（当上游 DSH 提供宿主受管/代理不可写的 HITL 审批存储或只读挂载能力时，将 `human/ANSWERS.json` 迁离代理可写目录并退役 shell 正则）；
   - 在 `docs/engineering/testing.md` 补充「UI/UX 变更前五项真接触面验证契约」。
3. **激活 `cluster` 缺陷家族机制**：
   - 在 `tools/backlog/move.mjs` 的 bug `修就绪` 守卫中，当卡片 `## 修复编组` 声明 `- 编组: cluster` 时要求 frontmatter `family` 为非 `none` 的小写 kebab-case slug（`solo` 卡继续允许 `family: none`）；
   - 在 `tests/checks/backlog/backlog-move.test.mjs` 新增正反单测（`cluster` + `family: none` 被拒绝、`cluster` + `family: dsh-client-contract` 通过、`solo` + `family: none` 通过），同步 `_backlog/AGENTS.md` 一行说明。

## 验收标准

- AC1: `tests/fixtures/ingest/` 包含真实 Chrome `Page.printToPDF` 生成的 `bp-zh-en-chrome.pdf` 与规范 `bp-rich.docx`/`bp-deck.pptx` 黄金样本（总大小 < 150KB），`tests/lib/run/ingest.spec.mjs` 覆盖黄金语料库保真与确定性模糊测试且全绿。
- AC2: `openspec/policies/human-decision-boundaries.md` 明确记录 `tools/pre-execute` shell 正则的诚实威胁边界，`openspec/triggers.md` 登记 `T-032`，`docs/engineering/testing.md` 收录 UI/UX 变更前验证契约。
- AC3: `tools/backlog/move.mjs` 对 `编组: cluster` 活 bug 卡移入 `修就绪` 强制校验非 `none` 的 `family` slug，`solo` 卡保持零负担；`tests/checks/backlog/backlog-move.test.mjs` 全绿且覆盖三态。
- AC4: `checks/test/suite-census.json` 与 `_backlog/AGENTS.md` 同步更新，`pnpm verify:fast`、`pnpm openspec:check` 与 `pnpm test:checks` 全绿。

## Change map
- change_count: 1
- changes: ingest-real-corpus-and-honest-guardrails
- why_this_many: 全部改动属测试语料库、backlog 工具校验与策略/触发器文档（`skip_specs: true`，不改产品运行时行为），收口研究题的第三批架构止血与闭环修复。
- not_split_because: 真实解析样本、威胁模型诚实化与 cluster 家族守卫共同完成研究题剩余三条止血线，无独立产品能力 delta。
- landing_order: 1. ingest-real-corpus-and-honest-guardrails

## 落地关联

- change: `ingest-real-corpus-and-honest-guardrails` (archived 2026-12-05)
