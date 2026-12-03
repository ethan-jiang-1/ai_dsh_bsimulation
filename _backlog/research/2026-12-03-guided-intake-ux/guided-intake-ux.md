---
topic: 2026-12-03-guided-intake-ux
intent: 综合 DSH 宿主真实槽位/附件能力、BizSim 实际 intake 契约、六类用户误用根因与行业文档优先型 AI 防呆 UX 模式，形成 4 套结构差异化 HTML 原型方案与实现边界评估，供推敲定型后再产出 issue。
---

# BizSim 启动引导与输入防呆（Guided Intake UX）研究

## 1. 研究背景与核心矛盾

BizSim 挂载在 DSH 通用对话宿主上，但两者的交互心理模型存在结构性张力：

- **DSH 默认心智**：通用开发/对话代理——空白会话的视觉焦点是一个闪烁光标的聊天输入框，占位符写着「描述你想要构建的内容, / 调用指令」，鼓励用户随口输入一句话直接回车。
- **BizSim 真实契约**：受治理的商业决策推演工作台——启动一次有效推演需要**两类核心输入**：
  1. **商业材料（Source Material）**：一份可读商业计划或项目资料包（单个 `.pdf` / `.docx` / `.pptx` / `.xlsx` / `.md` / `.txt` 文件、一个包含多份资料的**本地子目录**，或直接粘贴的商业方案正文）；
  2. **决策问题（Decision Question）**：单行、可拍板的商业问题（如「是否进入华东市场」「年费提价 20% 是否可行」），辅以可选约束/目标与档位（快/中/慢）。

如果不在启动第一屏把「输入契约 + 支持格式 + 正确操作路径」讲透并提供防呆护栏，用户一进来就会按通用聊天工具的习惯乱发内容，导致系统在 H0 立项或 `basis` 阶段空转、报错或卡死。

---

## 2. 一手源码核验：DSH 宿主能力边界与 BizSim 真实 Intake 契约

### 2.1 DSH 空白会话 / Hero / Composer 槽位能力（`vendor/dsh/` 只读铁律下）

直接核验 `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx`、`InputBar.tsx`、`contract/slots.ts`、`apply.ts` 与 `ui-attachment/src/client/ComposerAttachments.tsx`：

1. **空白会话（Hero）DOM 顺序**（`ConversationContent.tsx:164-177`）：
   - `HeroShell`（`conversation.hero.brand.mark` — BizSim 已占此槽并渲染「商业推演工作台 · BizSim」）
   - `heroWorkspaceRow`（工作区芯片 + 预设选择器 + **`conversation.hero.options`** 列表槽，仅在 Hero 渲染，BizSim 当前未占用）
   - **`conversation.input.dock`**（列表槽，位于输入框正上方；Hero 与 Active 均渲染；收到 `{ session, input }` 与 `inputActions`）
   - `inputBar`（`conversation.composer.bar`，原生圆角 28px 输入卡）
   - 注意：`conversation.composer.dock`（输入框下方条）**仅在 `variant === 'composer'` 渲染**（`InputBar.tsx:521`），空白会话 Hero 不会渲染它。

2. **附件、拖拽、`+` 按钮与文件夹处理的真实机制**：
   - **`+` 按钮不是直接弹文件选择框**（`InputBar.tsx:441-462`、`apply.ts:304-313`）：点击 `+` 展开 `/` 指令菜单，用户在菜单中再点「文件（`/file`）」才会触发隐藏的 `<input type="file" multiple>`。新用户极难发现上传入口。
   - **Web vs Desktop 拖拽文件夹的不对称性**（`apply.ts:496-534`、`ui-attachment/src/client/drop-events.ts:9-87`）：
     - **Desktop**（存在 `__DSH_HOST_PATHS__`）：拖入非图片文件或文件夹，直接转为内联 `@path` / `@dir/` 引用芯片，不走上传。
     - **Web（浏览器模式）**：
       - **拖入文件夹会被直接拦截**并弹出 toast：`只有桌面端支持添加文件夹，浏览器里请添加单个文件`（`locales.ts:38`）。
       - **拖入单个非图片文件**（PDF / DOCX / PPTX / XLSX / MD / TXT / CSV 等，**无扩展名白名单、无前端体积上限**）：立刻流式上传至 `<DSH_HOME>/attachments/v1/files/<sha2>/<sha>/<name>`。
   - **上传文件如何传给模型**（`packages/llm/llm/src/content.ts:151-175`）：
     - 宿主**不会**把 PDF/DOCX 作为原生文档块发给 LLM，而是统一改写为一段只读路径文本提示：`[File "<name>" ... verbatim read-only copy saved at "<readonlyPath>". Read that path with your file tools ...]`。
   - **目录浏览能力**：`ctx.uiWorkspace.listDirectory(path?, signal?)`（`ui-workspace/src/client/navigation.ts:125`）是**公开服务方法**，插件在 Web 下也能浏览本机目录，不必受限于 Web 拖文件夹禁令。

3. **插件可做 vs 宿主边界（零修改 `vendor/dsh` 前提）**：

| 能力 | 零改 `vendor/dsh` 可行性 | 真实机制 / 插件侧落地路径 |
|---|---|---|
| 在 Hero 输入框正上方挂载丰富引导 / 准备台 / 投递区 | **完全可行** | `conversation.input.dock`（获 `session`、`input.draft`、`input.attachmentIds`、`inputActions.setDraft` / `insertText` / `submit`） |
| 在 Hero 工作区行右侧放状态/环境修复按钮 | **完全可行** | `conversation.hero.options`（仅 Hero 渲染） |
| 读写草稿与一键触发发送 | **完全可行** | `inputActions.setDraft(...)` / `inputActions.insertText(...)` / `inputActions.submit()` |
| 校验/暂存上传文件、解析 PDF/Word/PPT/Excel、浏览本地子目录 | **完全可行（插件 Host 路由）** | 复用 BizSim 已有 Host HTTP 路由架构（`packages/bizsim-pack/src/cockpit/routes.mjs`），新增 `/bizsim/intake/*` 做格式预检、目录扫描与文本提取，再写入 `<workspace>/runs/_inbox-*` 或插入 `@path` / 路径清单到草稿 |
| 官方 API 覆盖原生 `placeholder.hero`（「描述你想要构建的内容」） | **不可直接改原字段，但可整卡合法接管** | `ConversationContent.tsx:161` 硬编码读取 `conversation` 命名空间，但 `ConversationContent.tsx:173-177` 与 `ui-slots/src/index.ts:279-287` 公开了 **`conversation.composer` 链式槽位（`overlay: true`）**：空白态（`session.blank === true && !pendingInteraction`）可优雅隐藏原生写代码输入框（保活 DOM）并渲染单一商业接待卡；首条消息通过 `inputActions.setDraft + submit` 发出后自动交还原生对话 |
| 直接往 DSH 原生 `ComposerAttachments` 轨道塞浏览器 `File` 对象 | **无公开 API** | `addFiles` / `pickFiles` 为 `ui-conversation` 内部方法；插件自带文件选择器需走插件暂存区 + 草稿路径注入（或向 DSH 提 host 能力需求） |
| 硬拦截用户在原生框里直接按回车提交纯文本 | **无公开 pre-submit 钩子** | 需结合**UI 前置引导（防呆） + Lead `start/SKILL.md` 首轮分流护栏（温和兜底）**双保险 |

---

### 2.2 BizSim 真实 Intake 契约与二进制文档盲区（`packages/bizsim-pack/`）

核验 `presets/lead/preset.patch.yml`、`presets/lead/skills/start/SKILL.md`、`src/lib/init.mjs`、`src/lib/gates/frame.mjs`、`src/lib/gates/sources.mjs`：

1. **格式解析真相**：
   - DSH Agent 的 `tool-fs` `read` 工具**仅支持 UTF-8 纯文本**（`.md` / `.txt` / `.csv` / `.json` / `.yaml` 等），`read_image` 仅支持 `PNG/JPEG/WebP/GIF`。
   - **目前 `packages/bizsim-pack` 与 `vendor/dsh` Agent 工具链中均无内置 PDF / DOCX / PPTX / XLSX 提取器。** Lead 收到附件路径后只能临时靠 `bash` 尝试调用本机工具（`pdftotext` / `textutil` / `python3` / `unzip`），既不稳定也没有在 `start/SKILL.md` 中做契约化约束。
   - `bsim init --bp <file>`（`src/lib/init.mjs:125,153`）直接用 `fs.readFileSync(bp, 'utf8')` 写入 `input/BP.md`——若误传二进制 PDF/DOCX，会直接污染 `BP.md`。
2. **多文件子目录的正确映射**：
   - `bsim init` 冻结**一份主材料**到 `input/BP.md`（绑定 `SRC-1`）；子目录中的其余财务表、市场报告、访谈纪要应由 Lead 在 `basis/sources.json` 登记为 `SRC-2..N`（`kind: local_file`），**无需强行拼成一个文件**，但启动时若能明确「哪个是主 BP、哪些是补充材料」，可大幅降低 Lead 摸索成本。
3. **当前已发现的真实产品痛点（与截图一一对应）**：
   - **痛点 1 — 空白 `新会话` 被 `case-rich` 劫持覆盖 Quickstart**：
     从「案件」打开无活跃会话的历史案件（如 `case-rich`）时，`openCase`（`actions.mjs:195-254`）会新建一个 `blank: true` 的 `新会话` 并通过 `/bizsim/session/enter` 把 `workingDirectory` 绑定到 `runs/case-rich`。由于 `CaseProgressDock`（`ambient.mjs:187`）未检查 `session.blank`，而 `QuickstartDock`（`quickstart.mjs:101`）见到 `view.data.run` 就返回 `null`，导致用户看到的空白 `新会话` 顶部挂着 `case-rich` 进度条，完全看不到任何新建引导！刷新页面后 `restoreBlank` 还会继续回到这个被绑定的假空白会话。
   - **痛点 2 — 现有 `QuickstartDock` 反而诱导「无材料空问」**：
     现有 3 个药丸按钮（`新市场扩张评估` / `新品定价与毛利测算` / `渠道转型与现金流压力测试`）点击后直接往输入框塞一句泛泛的提示词，不校验也不引导先放 BP 文件，用户直接回车就会触发无材料推演。
   - **痛点 3 — `preset.patch.yml:18` 首轮即触发 `create_goal`**：
     若用户只输入「你好」或「帮我看看开咖啡店」，严格执行首轮 `create_goal` 会让非立项闲聊直接进入长时 Goal 循环。
   - **痛点 4 — 工作区 / 预设错位无前置拦截**：
     工作区落在通用 `default-workspace`（无法保存推演设置）或 `runs/` 目录，或预设被误切到内部角色（`analyst`/`critic`/`panelist`/`validator`）时，空白页没有任何一键修复提示。

---

## 3. 六类典型用户犯错场景（防呆清单）

| 编号 | 用户犯错 / 困惑场景 | 当前后果 | 目标防呆设计（Poka-Yoke） |
|---|---|---|---|
| **E1** | **无材料空聊**：直接输入「你好」或「帮我看看开个咖啡店」回车 | 触发 `create_goal` 空转，或立项出空壳案例卡死在 `basis` | 启动区明示「材料 + 问题」双要素；检测到有文字无材料时即时提示「补材料 / 3 问速写 BP / 跑示例」；Lead 首轮也同步增加轻分流 |
| **E2** | **Web 拖入本地文件夹**：浏览器把整个 BP 子目录拖进窗口 | DSH 弹出 `只有桌面端支持添加文件夹` 报错，用户以为不支持目录 | 显式提供「关联本地资料目录」按钮（基于目录浏览/路径粘贴），明示单文件可拖拽、多文件目录走目录选择或路径引用 |
| **E3** | **PDF / Word / PPT / 扫描件盲区**：上传扫描版 PDF 或复杂 Office 文档 | 静默上传成功，进推演后提取失败或文字缺失 | 上传/选定后立即做前端+Host 轻量预检，展示明确徽章：`原生纯文本（推荐）` / `自动提取文本` / `疑似扫描件（建议补纯文本或关键页截图）` / `不支持格式` |
| **E4** | **找不到上传入口**：以为点 `+` 能选文件，结果弹出 `/` 指令菜单 | 用户困惑、直接把几千字乱贴进单行框或放弃上传 | 在启动区直接暴露一等「上传文件 / 关联子目录 / 粘贴方案」动作按钮，不再依赖用户发现 `+ → /file` |
| **E5** | **只丢文档不写问题**：直接拖入 40 页 BP 回车 | 系统不知道要推演扩张、定价、融资还是风控 | 明确把「决策问题」列为第二要素；有文件无问题时提供 3 个典型商业拍板问题芯片一键补全 |
| **E6** | **环境错位 / 历史只读会话残留**：在 `case-rich` 只读空会话、`default-workspace` 或 `analyst` 预设下试图新开推演 | 引导消失、设置写不进、角色不对 | 顶部紧凑「环境预检条」，识别异常状态并提供**一键修复**（如「新建干净推演会话」「切回 `default-bsim-workspace`」「切回 `lead`」） |

---

## 4. 行业 UX 模式借鉴（Document-First AI + Poka-Yoke）

结合 Nielsen Norman Group（NN/g）AI 空态引导与防呆设计原则，以及 NotebookLM、Claude Projects、Harvey/CoCounsel、Linear/Stripe 等高专业度工作台经验：

1. **终结「裸聊天框焦虑（Horror Vacui）」**：专业工具空态绝不能只给一个「说点什么」的光标，必须用结构化脚手架把「能收什么、怎么给、产出什么」在 3 秒内讲清。
2. **输入契约前置（Contract-First）而非事后报错**：把支持格式（`PDF / DOCX / MD / TXT / XLSX / 本地子目录`）和最低输入（`商业材料 + 决策问题`）写成可见的视觉结构，而不是埋在帮助文档或报错弹窗里。
3. **三档防呆强度的权衡（需通过原型实测定夺）**：
   - **Control Poka-Yoke（强约束向导）**：缺必要项时灰显启动按钮，防错最强，但会给高频老手增加点击步数（需配「自由对话」逃生门）。
   - **Staging Dock（双槽位准备台）**：材料槽 + 问题槽并列在原生输入框上方，结构清晰且不夺走原生聊天框，折中均衡。
   - **Document-First Canvas（投递优先画布）**：空态先突出大投递区，装入材料后立刻收折为紧凑 Source Pack 条并聚焦问题输入，从心理模型上彻底扭转「普通聊天工具」错觉。
   - **Coach Rail（轻量护栏条）**：只占 1～2 行极简空间，靠实时状态感知在用户走偏时给出上下文纠偏，最贴合 DSH 极简美学。
4. **提供「无文档逃生门」与「零成本试跑」**：商业推演的真实用户分两类——带现成 BP/资料包来的（主流），以及脑子里只有初步想法还没写文档的（次高频）。给前者「拖文件/选子目录」，给后者「3 问速写结构化摘要」+「加载示例 BP 试跑」，才能既不拒人门外，又不放任乱聊。

---

## 5. 五套结构差异化 HTML 原型方案（含面向管理者的打磨版 Variant E）

为了在真实 DSH 壳层（左侧栏 + 中央 Hero + 原生 Composer + 右侧 Cockpit 密度）中直观对比取舍，配套构建了可交互 HTML 原型工作台：

- 原型入口：`ux/index.html`（含共享 DSH 暗/亮色设计 Token 表 `ux/dsh-shell.css`，默认打开打磨版 `Variant E`）
- 切换方式：底部悬浮切换条、键盘 `←` / `→` 方向键，或 URL 参数 `?variant=A|B|C|D|E`
- 内置 **8 种状态/踩坑模拟器**（原型实验条，非正式 UI）：可一键在 5 套方案间横向对比「正常空白」「只有 BP 没写问题」「无材料只说想法」「`case-rich` 残留」「工作区/预设错位」「扫描版 PDF」「Web 拖入文件夹」「多文件资料包就绪」的表现。

| 方案 | 名称与核心结构 | 交互哲学 / 防呆强度 | 优势 | 潜在代价 / 权衡 | DSH 零改动落地度 |
|---|---|---|---|---|---|
| **Variant A** | **双槽位准备台**（Two-Slot Staging Dock） | 结构化双槽 + 就绪度指示（0/2 → 2/2） | 一目了然「左材料 / 右问题」，PDF/Word/MD/目录/粘贴切换直观，不遮挡原生输入框 | **存在双输入框分裂隐患**（Dock 输入框 + 原生聊天框并存），偏工单表单 | **极高**（`conversation.input.dock` + `/bizsim/intake/*`） |
| **Variant B** | **文件优先投递画布**（Document-First Dropzone） | 视觉层级反转（先投料 → 折成资料包 → 再提问） | 最强心智纠偏，一眼看懂这是「丢商业材料进来推演」的专业台，支持主 BP 与补充材料清单 | 4 张入口卡按技术格式划分，未放材料前提示偏生硬 | **高**（`conversation.input.dock` 展开/收折态） |
| **Variant C** | **3 步防呆向导**（Guided Intake Wizard） | Control Poka-Yoke（分步校验 + 缺项禁用启动 + 老手逃生门） | 防错率最高；清晰处理「多文件子目录选主 BP」「无文档 3 问速写」「启动前总览确认」 | 偏审批填表感，锁按钮会打断习惯先丢资料或先聊想法的管理者 | **中～高**（Dock 折叠/展开或 `main` 新建面板） |
| **Variant D** | **极简契约护栏 + 实时教练**（Minimal Contract Rail） | Coach Poka-Yoke（单行契约条 + 实时上下文纠偏） | 最克制、最像 DSH 原生设计，老手 3 秒开跑，窄屏零压力 | 压不住原生「描述你想要构建的内容」开发心智；对首次使用的管理者引导偏轻 | **极高**（最小侵入 `conversation.input.dock`） |
| **Variant E ★（Final）** | **DSH 原生幕僚接待台**（Executive Concierge · 零自造轮子） | **承接优先 + 100% 吃透 DSH 原生构件** | 专为非 AI 专家的管理者打磨，且严格遵守 `CHARTER §1`：**完全保留 DSH 原生 `InputBar` / `ComposerAttachments` / `@引用` / 模型切换**，仅在 `hero.brand.mark` + `input.dock` + `input.left` 做零黑话轻增强；选文件夹直调原生 `uiWorkspace.pickDirectory()`；三条绿灯路径全交由 Lead 调 **DSH 原生 `ask_user_question` 交互卡**接住；成品简报复用原生右栏 Decision Studio | 两项极小宿主诉求（`InputActions.pickFiles()` 与 `hero.placeholder` 定制）诚实记为上游缺口，不为此另造平行输入框或上传微服务 | **极高**（零改 `vendor/dsh`，2 个精简 OpenSpec 变更） |

---

## 6. 收敛定论（2026-12-04 Final · 已定性）

经五方案对比、原生架构瘦身与底层文件边界推敲，本研究收敛定型如下，并转入正式 Feature 卡 [2026-12-04-executive-concierge-guided-intake.md](../../issues/2026-12-04-executive-concierge-guided-intake.md) 推进：

1. **格式边界与单文件/多文件目录双路径清晰表达**：独立 BP 文件限定为 **Word (`.docx`) / PDF (`.pdf`) / PPT (`.pptx`) / MD (`.md`) / TXT (`.txt`)**（不将 Excel 作为独立 BP）；多份文件共同组成商业内容时走「导入资料文件夹」。
2. **外部文件安全 Copy 进工作区 + 确定性转换（防越界）**：通过单一共享内核 `ingest` 共享内核（CLI `bsim ingest` + 薄认证路由 `POST /bizsim/intake/import` 共用），对 Word/PPT 用纯 Node OOXML 提取、对 PDF 用纯 JS 文本提取与纯图扫描件检测，把外部文件/目录安全 Copy 并转换落盘至 `<workspace>/runs/_inbox-<id>/`（不改原件、拒符号链接逃逸与敏感目录），H0 确认时由 `bsim init --inbox` 原子冻结进 `runs/case-<slug>/input/`，确保 Lead 与所有子代理全程零越界。
3. **100% 保留 DSH 原生底座，只做 2 个精简 OpenSpec 变更（零改 `vendor/dsh`）**：
   - **`intake-ingest-and-convert`**（`run/lifecycle` + `cockpit/projection`）：共享入库转换内核、`bsim ingest`、`bsim init --inbox` 二进制守卫与薄路由 `/bizsim/intake/import`；
   - **`concierge-intake-ui-and-lead-triage`**（`cockpit/ui` + `agent/orchestration`）：原生 `InputBar` / `pickDirectory()` / `ui-user-questions` 轻增强、`case-rich` 修复、环境一键恢复、成品复用原生右栏与 Lead 首轮三路原生卡片承接。
4. **诚实记录的 2 个上游 DSH 宿主小缺口**：`InputActions.pickFiles()` 与 `hero.placeholder` 定制槽位，不以 hack 绕过，随后续 `vendor/dsh` 升级自然接入。
