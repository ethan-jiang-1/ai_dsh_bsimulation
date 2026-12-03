---
status: 已结
opened: 2026-12-04
type: Feature
review: agent
reviewed: 2026-12-04
reviewer: subagent:f8bfb96a-0ebf-49d9-8850-49813c7d0640
review_note: AC1: tests/lib/run/ingest.spec.mjs + packages/bizsim-pack/src/lib/ingest*.mjs; AC2: tests/cli/ingest-init.spec.mjs + tests/lib/cockpit/intake-import.spec.mjs; AC3: tests/contracts/cockpit-intake-concierge.spec.mjs + packages/bizsim-pack/src/client/surfaces/intake-actions.mjs; AC4: tests/contracts/cockpit-client.spec.mjs + packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs + packages/bizsim-pack/src/client/dictionaries-en-intake.mjs; AC5: tests/contracts/cockpit-intake-concierge.spec.mjs + packages/bizsim-pack/src/client/surfaces/ambient.mjs + packages/bizsim-pack/src/client/surfaces/quickstart.mjs; AC6: packages/bizsim-pack/presets/lead/preset.patch.yml + packages/bizsim-pack/presets/lead/skills/start/SKILL.md + tests/contracts/presets.spec.mjs + tests/contracts/carrier-consistency.spec.mjs; AC7: tests/contracts/client-modules.spec.mjs + pnpm test:client:whole + runtime/screenshots/concierge-light-1280.png + runtime/screenshots/concierge-dark-1280.png + runtime/screenshots/concierge-narrow-960.png
---

# Issue: 面向管理者的商业推演幕僚接待台（Guided Intake UX）与多格式材料安全入库转换

> 来源研究：[2026-12-03-guided-intake-ux/README.md](../research/2026-12-03-guided-intake-ux/README.md)
> 调研报告：[guided-intake-ux.md](../research/2026-12-03-guided-intake-ux/guided-intake-ux.md)
> Final 交互原型：[ux/index.html](../research/2026-12-03-guided-intake-ux/ux/index.html)（默认视图 **Variant E · DSH 原生幕僚接待台 Final**，含 9 场景模拟器与 `A/B/C/D/E` 对比）

## 问题与期望结果

BizSim 的目标用户是**商业管理者（非 AI / Agent 专家）**，期望「把商业计划或一整个项目资料文件夹交进去，就能无痛算清账、找漏洞、出决策简报」。但当前空白会话与材料进入链路存在四层结构性断点（均已核验实源）：

1. **输入格式边界与「单文件 vs 多文件目录」表达不清**：独立商业计划书应明确限定为 **Word (`.docx`) / PDF (`.pdf`) / PPT (`.pptx`) / Markdown (`.md`) / 纯文本 (`.txt`)**（单张 Excel 表格缺少商业叙事，不作为独立 BP 输入）；同时需要直观告知管理者：一份完整文档可直接拖入，多份文件共同组成商业内容时可选择整个资料文件夹。而当前 `QuickstartDock` 的 3 个药丸反而诱导无材料空聊，且 `+` 号藏了文件上传、Web 端禁拖文件夹。
2. **非纯文本（Word / PDF / PPT）缺少确定性转换机制**：`tool-fs` 仅支持 UTF-8 纯文本，`bsim init --bp` 直接按 UTF-8 读入 `input/BP.md`；既无 Word/PDF/PPT 到结构化 Markdown 的可靠转换，也无纯图扫描件 PDF 检测和防二进制污染守卫。
3. **外部文件 / 外部目录直接访问存在沙箱与权限越界隐患**：用户通过目录选择器选中的外部目录（如 `~/Documents/项目资料包/`）或通过 DSH 上传的外部附件（`<DSH_HOME>/attachments/v1/files/...`）均位于 `<workspace>` 之外。若让 Lead 或无 `bash` 工具的 4 个子代理（`analyst`/`critic`/`panelist`/`validator`）跨工作区直接读取外部路径，极易触发权限拦截/沙箱越界，也破坏案件自包含与 `bsim export` 可迁移性。
4. **历史只读空会话劫持与 Lead 首轮过度 `create_goal`**：从「案件」打开 `case-rich` 产生的只读空会话会用 `CaseProgressDock` 覆盖空白引导；`presets/lead/preset.patch.yml` 首轮无条件调用 `create_goal`，导致「只有 BP 没写问题」或「只有想法没写文档」时无法温和承接。

**期望结果（严格遵守 `CHARTER §1`「DSH 是骨架」与 `docs/glossary.md`「工作区仅创建 `runs/`」铁律，前端极致复用 DSH 原生构件，底层彻底打通「外部 Copy 入工作区 → 格式转换 → 案件原子冻结」闭环）**：

- **底层确定性入库与转换（`run/lifecycle` + `cockpit/projection`）**：
  - 建立唯一共享内核 `ingest` 共享内核（CLI `bsim ingest` 与薄 Host 路由 `POST /bizsim/intake/import` 共用，绝不留两套解析逻辑）：
    - **独立格式闭集**：**Word (`.docx`) / PDF (`.pdf`) / PPT (`.pptx`) / MD (`.md`) / TXT (`.txt`)**；明确拒绝单张 `.xlsx`/`.xls` 作为独立 BP，旧版 `.doc`/`.ppt` 给出可操作转换提示。
    - **转换机制**：`.md`/`.txt` UTF-8 校验直读；`.docx` 与 `.pptx` 用纯 Node.js（内置 `node:zlib` 解压标准 OOXML）提取标题、段落、表格、按真实顺序排列的幻灯片与演讲者备注；`.pdf` 用跨平台纯 JS 文本层提取并内置**纯图扫描件检测**（低字符密度直接标 `scanned_pdf`，绝不静默产空文本）。
    - **防越界 Copy 隔离（Pre-H0）**：只读外部原文件/目录（绝不修改原件），先安全校验（拒符号链接逃逸、拒 `$DSH_HOME`/`~/.dsh`/`~/.ssh` 等敏感目录、有界文件数 ≤ 30 与字节上限），再物理 Copy + 转换落盘至 **`<workspace>/runs/_inbox-<id>/`**（包含 `raw/` 原始副本、`extracted/*.md` 按文件转换文本、`BP.md` 单文件正文或多文件汇总入口、以及 `manifest.json` 含跳过/扫描件明细）。
    - **H0 原子冻结（At H0）**：`bsim init --bp` 增加二进制 fail-closed 守卫，并支持 `--inbox <dir>` 在立项时将 `BP.md` 与 `extracted/`、`manifest.json` 原子冻结进 **`<workspace>/runs/case-<slug>/input/`**（`input/BP.md` + `input/materials/`），并清理临时 `_inbox-<id>/`。此后所有子代理仅在案件目录内安全读取 `input/materials/...`，彻底杜绝访问越界！
- **前端 100% DSH 原生槽位与 Lead 三路原生卡片承接（`cockpit/ui` + `agent/orchestration`）**：
  - 完整保留 DSH 原生 `InputBar`、`ComposerAttachments`（拖放浮层 + 流式上传 + `FileCard`）、`@引用` 与模型权限栏（**零自定义输入框、零自定义浏览器上传服务、零假目录弹窗、零假 3 问弹窗、零影子 What-If 弹窗**）。
  - `conversation.hero.brand.mark`（管理者副标题）+ `conversation.input.dock`（极简零黑话引导带：清晰并列传达「单份计划书 Word/PDF/PPT/MD/TXT 拖入」与「多文件组成内容点导入资料文件夹」）+ `conversation.input.left`（`📁 导入资料文件夹`）。
  - 点「导入资料文件夹」直调 DSH 原生 `ctx.uiWorkspace.pickDirectory()` → 调薄路由 `POST /bizsim/intake/import` 完成外部目录 Copy 与转换入 `runs/_inbox-<id>/` → UI 回显可读/已转换/扫描件摘要条，并将**工作区内相对路径** `runs/_inbox-<id>/manifest.json` 插回原生输入框（Agent 从头到尾无需越界读外部路径）。
  - 修复 `case-rich` 历史只读空会话劫持、提供环境一键恢复、成品简报复用原生右栏 Decision Studio；Lead 放宽首轮 `create_goal`，单文件 Word/PDF/PPT 附件先跑 `bsim ingest` 安全入库，并通过 **DSH 原生 `ask_user_question` 交互卡**接住「只有材料 / 只有想法 / 材料与问题齐备」三条绿灯路径。

## 当前情况

- **DSH 原生可复用资产（实源核验 `vendor/dsh/`，零改动）**：
  - `ui-attachment/ComposerAttachments` + `file-upload`：单文件拖拽、进度、重试与只读附件路径传递。
  - `uiWorkspace.pickDirectory()` + `ui-directory-picker-browse`：Web Miller 分栏 / Desktop 系统原生目录选择器（`src/client/surfaces/actions.mjs:311` 已调用）。
  - `ui-user-questions`（`ask_user_question`）：原生结构化问答卡，自动接管 `conversation.composer`。
  - `packages/bizsim-pack/src/cockpit/routes.mjs`：已有统一写路由认证护栏与路径 containment；`docs/glossary.md:67` 与 `src/host/workspace.mjs:9` 已将 `runs/_*` 保留为 run-set 元目录（自动排除出案件列表），`start/SKILL.md:61` 已使用 `runs/_inbox-*`。
- **客户端与包体硬门禁基线**：
  - `packages/bizsim-pack/package.json` 当前无第三方运行时依赖；新增轻量纯 JS PDF 提取器须在 Change 1 `design.md` 中核验体积、协议、CJK `ToUnicode` 支持与 `pnpm export-dist` 打包一致性；DOCX/PPTX 用 Node 内置 `node:zlib` 零依赖实现。
  - `tests/contracts/client-modules.spec.mjs` 强制 `src/client/**/*.mjs` 每文件 **≤ 400 行**且登记在 `src/client/README.md`；`dictionaries-zh.mjs` 当前已 399 行，Change 2 须先拆分双语字典并维护 `cockpit-client.spec.mjs` 白名单（零裸汉字、零 hex、零字面 `runs/`）。
- **诚实记录的 2 个上游 DSH 宿主小缺口（不硬造平行机制绕过）**：
  1. `InputActions` 尚未暴露 `pickFiles()`（仅绑定在 `/file` 动作）→ 当前引导带提示「单文件拖入或 `+ → 文件`」，并把 `📁 导入资料文件夹` 作为一等原生按钮；
  2. `conversation.hero` 占位符硬编码 `placeholder.hero` → 当前由 `hero.brand.mark` 副标题 + `input.dock` 承接商业心智。
- **与 `openspec/triggers.md` 的一致性**：`T-009`（非 BP 输入）不被打破——「只有想法」路径经原生 `ask_user_question` 整理为结构化商业方案摘要后再冻结为 `input/BP.md`。

## 未决问题

无阻塞性产品分叉；格式闭集、单文件/多文件目录 UI 表达、外部 Copy 进工作区防越界及 Word/PDF/PPT 转换架构均已定案。实现期两项工程细化留在对应 OpenSpec `design.md`：

1. **纯 JS PDF 提取库选型与扫描件阈值标定**（Change 1 `design.md`）：评估轻量纯 JS PDF 文本提取方案（含中文 CMap 准确性、打包体积与跨平台表现）及 `scanned_pdf` 字符密度阈值，配齐中文 PDF / 扫描版 PDF / 加密损坏 PDF 夹具测试。
2. **「看一份成品简报」示例案件加载策略**（Change 2 `design.md`）：优先复用现有原生 `Cases` / `DecisionView` 右栏投影，绝不复制影子 What-If 代码。
3. 本卡 `待落地` 不构成自动开工授权；待用户审阅确认后再按序开变执行。

## 下一步

按「先底层安全入库与转换 → 再前端原生引导与 Lead 三路承接」顺序推进 **2 个 `contract` 级 OpenSpec 变更**（均严格满足 `≤ 2` 能力、`≤ 4` 需求、零 `protected` 变更）：

1. **变更 1/2：`intake-ingest-and-convert`**（归属能力：`run/lifecycle` + `cockpit/projection`）
   - 开变：`pnpm openspec:new intake-ingest-and-convert --issue 2026-12-04-executive-concierge-guided-intake --count 2 --this-change 1/2`
   - 交付：
     - 共享内核 `ingest` 共享内核：独立文件格式闭集（`.docx`/`.pdf`/`.pptx`/`.md`/`.txt`，拒单张 Excel 与旧版 `.doc`/`.ppt`）；纯 Node OOXML 提取 DOCX/PPTX（保留标题/表格/幻灯片顺序与备注）；纯 JS 提取 PDF + 纯图扫描件判定；外部文件/目录安全 Copy + 转换落盘至 `<workspace>/runs/_inbox-<id>/`（`raw/` + `extracted/` + `BP.md` + `manifest.json`，拒符号链接逃逸与敏感目录，强制文件数/字节上限，多文件目录有界汇编）。
     - `run/lifecycle`：新增 `bsim ingest <file-or-dir> --workspace <ws>` CLI；`bsim init --bp` 增加二进制 fail-closed 守卫，支持 `--inbox <dir>` 在 H0 原子冻结 `input/BP.md` + `input/materials/` 并清理 `_inbox-*`。
     - `cockpit/projection`：新增薄认证路由 `POST /bizsim/intake/import`（直接委托 `ingest` 共享内核，把外部目录安全 Copy + 转换入 `<workspace>/runs/_inbox-<id>/` 并返回可读/转换/扫描件摘要清单）。
     - 补齐正负向、越界/符号链接/扫描件/损坏文件/单张 Excel 故障注入单测，`pnpm verify && pnpm test` 全绿后归档（不带 `--close`）。
2. **变更 2/2：`concierge-intake-ui-and-lead-triage`**（归属能力：`cockpit/ui` + `agent/orchestration`）
   - 开变：`pnpm openspec:new concierge-intake-ui-and-lead-triage --issue 2026-12-04-executive-concierge-guided-intake --count 2 --this-change 2/2`
   - 交付：
     - `cockpit/ui`：拆分双语字典（≤ 400 行）；保留 100% DSH 原生 `InputBar` / 附件轨 / 模型栏，仅在 `hero.brand.mark` + `input.dock` + `input.left` 落地 **Variant E Final 幕僚引导带**（清晰区分单份 Word/PDF/PPT/MD/TXT 与多文件资料文件夹；`📁 导入资料文件夹` 调原生 `pickDirectory()` → `POST /bizsim/intake/import` 入库并插入工作区相对路径 `runs/_inbox-<id>/manifest.json`；单传 Excel 给温和提示；修复 `case-rich` 只读空会话劫持；环境一键恢复；成品简报复用原生右栏 Decision Studio）。
     - `agent/orchestration`：更新 `presets/lead/preset.patch.yml` 与 `presets/lead/skills/start/SKILL.md`——放宽首轮无条件 `create_goal`；单文件 Word/PDF/PPT 附件先调 `bsim ingest` 安全入库转换；多文件目录直接读工作区内 `_inbox-*`；H0 用 `bsim init --inbox` 冻结进 `input/materials/` 并登记案件内相对路径 `SRC-2..N`；通过 **DSH 原生 `ask_user_question` 卡片**承接三条绿灯路径。
     - 通过 `pnpm openspec:check`、`pnpm test`、`pnpm verify`（含 `carrier-consistency`、`presets`、打包安装）、隔离 `DSH_HOME` 亮暗双主题与窄屏实景截图验收及独立复核后，带 `--close` 归档并关闭本卡。

## 方案与取舍

1. **为什么把独立 BP 格式收紧为 `Word / PDF / PPT / MD / TXT` 而排除独立 Excel**：
   - 商业推演需要商业模式、客群、假设与逻辑叙述，单张财务表无法构成完整 BP；在 UI 提示和入库校验中统一口径，避免误导管理者。
2. **为什么选完外部目录必须立刻 Copy + 转换进 `<workspace>/runs/_inbox-<id>/`，而不是把外部绝对路径直接扔给 Agent**：
   - 彻底消灭 DSH 沙箱与无 `bash` 子代理跨目录读取造成的权限越界；防止原目录文件被外部改动破坏 `sha256` 溯源；确保立项冻结进 `runs/case-<slug>/input/materials/` 后案件 100% 自包含可导出，且严守「工作区根目录仅建 `runs/`」契约。
3. **为什么保留薄路由 `POST /bizsim/intake/import` 但坚决不造浏览器文件上传微服务**：
   - 单文件上传完全走 DSH 原生 `dsh-client-file-upload` 附件库；`POST /bizsim/intake/import` 不收浏览器二进制上传流，只接受 `ctx.uiWorkspace.pickDirectory()` 返回的本机目录路径并复用共享内核 `ingest` 共享内核 完成 Copy 与转换，体量极薄且与 `bsim ingest` 保持单一事实源。
4. **为什么完全保留 DSH 原生 `InputBar` 与 `ui-user-questions` 卡片**：
   - 零重写输入框/拖放层/附件卡片/目录弹窗/3 问弹窗/假 What-If，最大化吃透 DSH 原生骨架。

## 验收标准

- **AC1（格式闭集与 Word/PDF/PPT 确定性转换）**：`ingest` 共享内核 与 `bsim ingest` 严格支持 Word (`.docx`) / PDF (`.pdf`) / PPT (`.pptx`) / MD (`.md`) / TXT (`.txt`)：DOCX 保留标题与表格、PPTX 按真实幻灯片顺序提取正文与备注、PDF 提取文本层并能准确识别纯图扫描件（标 `scanned_pdf` 而非静默产空）；单传 `.xlsx`/`.xls` 或旧版 `.doc`/`.ppt` 返回清晰结构化拒绝；`bsim init --bp` 传入二进制文件时 fail-closed 拒绝，绝不污染 `input/BP.md`。
- **AC2（外部文件安全 Copy 进工作区防越界与 H0 原子冻结）**：外部单文件或外部目录经 `bsim ingest` / `POST /bizsim/intake/import`（受统一认证护栏保护）时，仅只读原文件并安全 Copy + 转换落盘至 `<workspace>/runs/_inbox-<id>/`（含 `raw/`、`extracted/`、`BP.md`、`manifest.json`），拒绝符号链接逃逸、敏感系统/DSH 目录及超限文件数/字节数；多文件目录在预算内自动汇编并可溯源原文件名；`bsim init --inbox` 在 H0 将材料原子冻结至 `runs/case-<slug>/input/`（`BP.md` + `materials/`）并清理 `_inbox-*`，确保后续子代理只在案件目录内读取零越界。
- **AC3（100% 原生输入底座与「单文件 vs 多文件目录」清晰引导）**：空白 Lead 会话完整保留 DSH 原生 `InputBar` / `ComposerAttachments` / 模型权限栏（无第二输入框、无自造上传服务/弹窗）；`hero.brand.mark` 副标题与 `input.dock` 引导带清晰传达「单份计划书 Word/PDF/PPT/MD/TXT 拖入」与「多文件组成内容点导入资料文件夹」；点击「导入资料文件夹」调 DSH 原生 `ctx.uiWorkspace.pickDirectory()` → 调 `/bizsim/intake/import` 入库并展示转换/扫描件摘要，同时将工作区安全相对路径插回原生输入框。
- **AC4（零黑话双语与误用温和提示）**：引导带随原生 `input.draft` / `input.attachmentIds` / `_inbox` 状态实时切换温和提示（三条绿灯路不锁发送键，误拖单张 Excel 给清晰人话提示）；面向管理者零暴露 `H0` / `SRC-1` / `Lead` 等工程术语；新增双语文案严格满足 `zh`/`en` 键对等并通过 `cockpit-client.spec.mjs` 静态门禁（零裸汉字、零 hex、零字面 `runs/`）。
- **AC5（`case-rich` 只读分流、环境恢复与成品零影子复用）**：历史只读空会话不再用 `CaseProgressDock` 盖住引导，清晰展示只读分流与「开启全新商业推演」；工作区/预设错位提供温和一键恢复；「看一份成品简报」直接复用 BizSim 原生 `DecisionView` / 右栏 Decision Studio，零复制影子 What-If 组件。
- **AC6（Lead 首轮三路原生 `ask_user_question` 承接）**：`presets/lead/preset.patch.yml` 与 `start/SKILL.md` 放宽首轮无条件 `create_goal`，单文件 Word/PDF/PPT 附件先跑 `bsim ingest` 入库，多文件 `_inbox-*` 直接在工作区内读取，H0 用 `bsim init --inbox` 冻结并登记案件内相对路径 `SRC-2..N`；「只有材料 / 只有想法 / 两者齐备」三条路均由 Lead 通过 DSH 原生 `ask_user_question` 卡片以人话承接，且保持字节上限与自包含门禁全绿。
- **AC7（模块纪律、零 `vendor/dsh` 改动与实景验收）**：`packages/bizsim-pack/src/client/**/*.mjs` 全部 ≤ 400 行并登记在 `src/client/README.md`，`pnpm build:client` 导出精确为 `{ apply, inject }`，`vendor/dsh/` 100% 干净；两个变更均通过 `pnpm openspec:check`、`pnpm test`、`pnpm verify`（含打包安装），Change 2 在隔离 `DSH_HOME` 下完成亮暗双主题与窄屏实景截图验收并经独立复核归档。

## Change map
- change_count: 2
- changes: intake-ingest-and-convert, concierge-intake-ui-and-lead-triage
- why_this_many: 按「确定性入库转换底座 → 上层原生交互与代理承接」两个正交且各自符合 OpenSpec 健康包络（≤ 2 能力、≤ 4 需求）的边界切分——(1) `intake-ingest-and-convert`（`run/lifecycle` + `cockpit/projection`）以单一共享内核 `ingest` 共享内核 解决 Word/PDF/PPT 转换、扫描件检测、外部文件 Copy 进 `<workspace>/runs/_inbox-<id>/` 防越界、H0 原子冻结及薄路由 `/bizsim/intake/import`，可纯确定性独立测试验收；(2) `concierge-intake-ui-and-lead-triage`（`cockpit/ui` + `agent/orchestration`）在底座之上交付 100% DSH 原生槽位引导、`pickDirectory` 串联入库、`case-rich` 修复与 Lead 首轮三路原生 `ask_user_question` 承接，端到端闭环验收。
- not_split_because: 未把共享内核 `bsim ingest` 与薄委托路由 `/bizsim/intake/import` 拆成两变，避免单一转换契约被割裂测试；也未按 UI 按钮再细拆，保持 2 个高内聚变更。
- landing_order: intake-ingest-and-convert → concierge-intake-ui-and-lead-triage

## 落地关联

- change: `intake-ingest-and-convert` (archived 2026-12-04)
- change: `concierge-intake-ui-and-lead-triage` (archived 2026-12-04)
